import { prisma } from "../config/prisma.js";
import { logger } from "../utils/logger.js";
import { notificationWorker } from "./notificationWorker.js";
import { isUndeliverableEmail } from "../utils/roles.js";

export class NotificationOutboxService {
  /**
   * Idempotently enqueues a transactional notification event in the outbox.
   *
   * @param {Object} tx - Prisma client or transaction instance
   * @param {Object} params
   * @param {string} params.eventType - NotificationEventType ("BOOKING_CONFIRMED", "BOOKING_CANCELLED", "REFUND_INITIATED", "REFUND_COMPLETED", "REFUND_FAILED", "ARRIVAL_REMINDER")
   * @param {string} params.aggregateType - "BOOKING" | "REFUND"
   * @param {string} params.aggregateId - Booking ID or Refund ID
   * @param {string} params.recipientEmail - Recipient email address
   * @param {string} [params.recipientName] - Recipient name
   * @param {Object} params.payload - Structured event payload
   * @param {string} params.deduplicationKey - Unique key (e.g. "BOOKING_CONFIRMED:<bookingId>")
   * @param {Date} [params.nextAttemptAt] - Scheduled delivery time
   */
  async enqueueEvent(params, tx = null) {
    const db = tx || prisma;
    const {
      eventType,
      aggregateType,
      aggregateId,
      recipientEmail,
      recipientName,
      payload,
      deduplicationKey,
      nextAttemptAt = new Date(),
    } = params;

    // Front-desk guests may have no email address: there is nobody to notify, so nothing is queued
    if (isUndeliverableEmail(recipientEmail)) {
      logger.info(
        { event: "notification.skipped_no_recipient", eventType, deduplicationKey },
        `Notification ${eventType} skipped: guest has no deliverable email address`
      );
      return null;
    }

    try {
      // Atomic insert-or-ignore (INSERT ... ON CONFLICT DO NOTHING). upsert() is a read-then-write in Prisma, so two
      // concurrent enqueues of the same key (e.g. a refund completed by two requests at once) could hit the unique
      // constraint and fail a request whose real work had already succeeded.
      const inserted = await db.notificationOutbox.createMany({
        data: [
          {
            eventType,
            aggregateType,
            aggregateId,
            recipientEmail,
            recipientName,
            payload,
            deduplicationKey,
            nextAttemptAt,
            status: "PENDING",
          },
        ],
        skipDuplicates: true,
      });
      const record = await db.notificationOutbox.findUnique({ where: { deduplicationKey } });

      if (inserted.count === 0) {
        // Already enqueued earlier (webhook replay, retry): never send the same notification twice
        logger.info(
          { event: "notification.duplicate_skipped", eventType, deduplicationKey },
          `Notification ${eventType} already enqueued; duplicate ignored`
        );
        return record;
      }

      logger.info(
        {
          event: "notification.enqueued",
          notificationId: record.id,
          eventType,
          deduplicationKey,
          recipientEmail,
        },
        `Notification outbox event ${eventType} enqueued for ${recipientEmail}`
      );

      // If the background polling worker is disabled, send directly in the background
      if (!notificationWorker.isRunning) {
        this.scheduleDirectDispatch(record, { inTransaction: Boolean(tx) });
      }

      return record;
    } catch (error) {
      // Duplicates are ignored above; this only catches unexpected errors
      logger.error(
        {
          event: "notification.enqueue_failed",
          eventType,
          deduplicationKey,
          errorMessage: error.message,
        },
        `Failed to enqueue notification event ${eventType}`
      );
      throw error;
    }
  }

  /**
   * Direct (worker-less) delivery of one outbox record.
   *
   * - Only records that are due now. A scheduled one (ARRIVAL_REMINDER, nextAttemptAt in the future) used to be sent
   *   at once; it is now left PENDING for the polling worker, which must be enabled for reminders to go out.
   * - When enqueued inside a transaction the row is not visible to other connections until the caller commits.
   *   Reading it straight away found nothing, so the e-mail was silently dropped. The record is now re-read with a
   *   short backoff until the commit is visible; if it never appears the transaction rolled back and nothing is sent.
   *
   * @param {Object} record - the enqueued outbox row (as seen by the enqueuing connection)
   * @param {{ inTransaction?: boolean }} [options]
   */
  scheduleDirectDispatch(record, { inTransaction = false } = {}) {
    const dueAt = record.nextAttemptAt ? new Date(record.nextAttemptAt) : new Date();
    if (dueAt.getTime() > Date.now()) {
      logger.info(
        { event: "notification.direct_dispatch_deferred", notificationId: record.id, eventType: record.eventType, nextAttemptAt: dueAt.toISOString() },
        `Notification ${record.eventType} is scheduled for later; it stays queued for the notification worker`
      );
      return;
    }

    const visibilityDelaysMs = inTransaction ? [50, 200, 500, 1000, 2000, 4000, 8000] : [0];

    const attemptDispatch = async (attempt) => {
      let claimedHere = false;
      try {
        const committed = await prisma.notificationOutbox.findUnique({ where: { id: record.id } });
        if (!committed) {
          if (attempt + 1 < visibilityDelaysMs.length) {
            setTimeout(() => attemptDispatch(attempt + 1), visibilityDelaysMs[attempt + 1]).unref?.();
            return;
          }
          logger.info(
            { event: "notification.direct_dispatch_not_committed", notificationId: record.id, eventType: record.eventType },
            `Notification ${record.eventType} was never committed (transaction rolled back); nothing sent`
          );
          return;
        }
        if (committed.status !== "PENDING") return; // already handled elsewhere

        // Claim it so a worker started meanwhile (or a duplicate dispatch) cannot send it a second time
        const claimed = await prisma.notificationOutbox.updateMany({
          where: { id: committed.id, status: "PENDING" },
          data: { status: "PROCESSING", lockedUntil: new Date(Date.now() + 60000) },
        });
        if (claimed.count === 0) return;
        claimedHere = true;

        await notificationWorker.processSingleRecord(committed);
      } catch (dispatchErr) {
        if (claimedHere) {
          await prisma.notificationOutbox
            .updateMany({
              where: { id: record.id, status: "PROCESSING" },
              data: {
                status: "FAILED",
                lockedUntil: null,
                lastError: dispatchErr.message || "Direct dispatch error",
              },
            })
            .catch(() => {});
        }
        logger.error(
          {
            event: "notification.direct_dispatch_failed",
            notificationId: record.id,
            errorMessage: dispatchErr.message,
          },
          `Direct notification dispatch failed: ${dispatchErr.message}`
        );
      }
    };

    setTimeout(() => attemptDispatch(0), visibilityDelaysMs[0]).unref?.();
  }

  /**
   * One-shot startup recovery for worker-less mode: dispatches any due PENDING/FAILED
   * or expired-lease PROCESSING notifications that were interrupted by a restart.
   */
  async recoverStaleDirectDispatches(limit = 10) {
    if (notificationWorker.isRunning) return { recovered: 0 };

    const now = new Date();
    const maxAttempts = Number(process.env.NOTIFICATION_MAX_ATTEMPTS) || 5;

    try {
      const stale = await prisma.notificationOutbox.findMany({
        where: {
          status: { in: ["PENDING", "FAILED", "PROCESSING"] },
          nextAttemptAt: { lte: now },
          attemptCount: { lt: maxAttempts },
          OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
          NOT: { status: "FAILED", lastError: { startsWith: "Skipped:" } },
        },
        take: limit,
        orderBy: { nextAttemptAt: "asc" },
      });

      if (stale.length === 0) return { recovered: 0 };

      logger.info(
        { event: "notification.startup_recovery_started", count: stale.length },
        `Recovering ${stale.length} pending/interrupted notification(s) on startup.`
      );

      for (const rec of stale) {
        const claimed = await prisma.notificationOutbox.updateMany({
          where: {
            id: rec.id,
            status: { in: ["PENDING", "FAILED", "PROCESSING"] },
            OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
          },
          data: { status: "PROCESSING", lockedUntil: new Date(Date.now() + 60000) },
        });
        if (claimed.count > 0) {
          await notificationWorker.processSingleRecord(rec, maxAttempts);
        }
      }

      return { recovered: stale.length };
    } catch (err) {
      logger.warn(
        { event: "notification.startup_recovery_failed", errorMessage: err.message },
        `Startup notification recovery failed: ${err.message}`
      );
      return { recovered: 0, error: err.message };
    }
  }

  /**
   * Diagnostic summary of outbox health for admin inspection.
   */
  async getHealthStats() {
    const [pendingCount, processingCount, sentCount, failedCount, oldestPending, lastSent] =
      await Promise.all([
        prisma.notificationOutbox.count({ where: { status: "PENDING" } }),
        prisma.notificationOutbox.count({ where: { status: "PROCESSING" } }),
        prisma.notificationOutbox.count({ where: { status: "SENT" } }),
        prisma.notificationOutbox.count({ where: { status: "FAILED" } }),
        prisma.notificationOutbox.findFirst({
          where: { status: "PENDING" },
          orderBy: { createdAt: "asc" },
          select: { id: true, eventType: true, createdAt: true, attemptCount: true },
        }),
        prisma.notificationOutbox.findFirst({
          where: { status: "SENT" },
          orderBy: { sentAt: "desc" },
          select: { id: true, eventType: true, sentAt: true },
        }),
      ]);

    return {
      pendingCount,
      processingCount,
      sentCount,
      failedCount,
      oldestPending,
      lastSent,
    };
  }
}

export const notificationOutboxService = new NotificationOutboxService();

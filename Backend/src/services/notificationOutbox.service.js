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

      // If background polling worker is disabled, dispatch immediately in background without polling
      if (!notificationWorker.isRunning) {
        setImmediate(async () => {
          try {
            await notificationWorker.processSingleRecord(record);
          } catch (dispatchErr) {
            logger.error(
              {
                event: "notification.direct_dispatch_failed",
                notificationId: record.id,
                errorMessage: dispatchErr.message,
              },
              `Direct notification dispatch failed: ${dispatchErr.message}`
            );
          }
        });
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

import { prisma } from "../config/prisma.js";
import { logger } from "../utils/logger.js";
import { notificationWorker } from "./notificationWorker.js";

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

    try {
      const record = await db.notificationOutbox.upsert({
        where: { deduplicationKey },
        update: {}, // Ignore duplicate insertion safely
        create: {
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
      });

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
      // Unique constraint violation handled by upsert, catch unexpected errors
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

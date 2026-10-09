import { prisma } from "../config/prisma.js";
import { config } from "../config/index.js";
import { emailService } from "./email.service.js";
import { emailTemplates } from "../templates/emailTemplates.js";
import { logger } from "../utils/logger.js";

const BACKOFF_DELAYS_MS = [
  60 * 1000,        // 1 minute
  5 * 60 * 1000,    // 5 minutes
  15 * 60 * 1000,   // 15 minutes
  60 * 60 * 1000,   // 1 hour
  4 * 60 * 60 * 1000, // 4 hours
];

function getBackoffDelayMs(attemptNumber) {
  const index = Math.min(Math.max(0, attemptNumber - 1), BACKOFF_DELAYS_MS.length - 1);
  return BACKOFF_DELAYS_MS[index];
}

function eventTypeToTemplateMethod(eventType) {
  switch (eventType) {
    case "BOOKING_CONFIRMED":
      return "bookingConfirmed";
    case "BOOKING_CANCELLED":
      return "bookingCancelled";
    case "REFUND_INITIATED":
      return "refundInitiated";
    case "REFUND_COMPLETED":
      return "refundCompleted";
    case "REFUND_FAILED":
      return "refundFailed";
    case "ARRIVAL_REMINDER":
      return "arrivalReminder";
    default:
      return null;
  }
}

export class NotificationWorker {
  constructor() {
    this.timerId = null;
    this.isRunning = false;
    this.isProcessing = false;
  }

  /**
   * Starts the background outbox processing worker loop.
   */
  start() {
    const enabled = config.notification?.workerEnabled ?? true;
    if (!enabled) {
      logger.info({ event: "notification_worker.disabled" }, "Notification worker is disabled by configuration.");
      return;
    }

    if (this.isRunning) return;

    this.isRunning = true;
    const pollInterval = config.notification?.pollIntervalMs || 5000;

    logger.info(
      {
        event: "notification_worker.started",
        pollIntervalMs: pollInterval,
        batchSize: config.notification?.batchSize || 10,
      },
      "Notification outbox worker started."
    );

    // Initial immediate tick
    setImmediate(() => this.processBatch());

    this.timerId = setInterval(() => {
      this.processBatch();
    }, pollInterval);
  }

  /**
   * Stops the worker loop gracefully.
   */
  stop() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.isRunning = false;
    logger.info({ event: "notification_worker.stopped" }, "Notification outbox worker stopped.");
  }

  /**
   * Processes a single batch of eligible notification outbox records.
   */
  async processBatch() {
    if (this.isProcessing) return { processed: 0, isProcessing: true };
    this.isProcessing = true;

    try {
      const batchSize = config.notification?.batchSize || 10;
      const maxAttempts = config.notification?.maxAttempts || 5;
      const now = new Date();
      const leaseExpiry = new Date(now.getTime() + 60000); // 1-minute lease lock

      // Step 1: Claim batch atomically
      const claimedRecords = await prisma.$transaction(async (tx) => {
        const eligible = await tx.notificationOutbox.findMany({
          where: {
            status: { in: ["PENDING", "FAILED", "PROCESSING"] },
            nextAttemptAt: { lte: now },
            attemptCount: { lt: maxAttempts },
            OR: [
              { lockedUntil: null },
              { lockedUntil: { lt: now } }, // Recover stale leases from crashed workers
            ],
          },
          take: batchSize,
          orderBy: { nextAttemptAt: "asc" },
        });

        if (eligible.length === 0) return [];

        const ids = eligible.map((r) => r.id);
        await tx.notificationOutbox.updateMany({
          where: { id: { in: ids } },
          data: {
            status: "PROCESSING",
            lockedUntil: leaseExpiry,
          },
        });

        return eligible;
      });

      if (claimedRecords.length === 0) {
        this.isProcessing = false;
        return { processed: 0, records: [] };
      }

      logger.info(
        {
          event: "notification_worker.claimed",
          count: claimedRecords.length,
          recordIds: claimedRecords.map((r) => r.id),
        },
        `Claimed ${claimedRecords.length} notification outbox records for processing.`
      );

      // Step 2: Process claimed records outside transaction
      for (const record of claimedRecords) {
        await this.processSingleRecord(record, maxAttempts);
      }

      return {
        processed: claimedRecords.length,
        records: claimedRecords,
      };
    } catch (error) {
      logger.error(
        {
          event: "notification_worker.error",
          errorMessage: error.message,
        },
        "Error in notification worker batch execution."
      );
      return { processed: 0, error: error.message };
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Processes an individual outbox record.
   */
  async processSingleRecord(record, maxAttempts) {
    const now = new Date();

    try {
      // Re-validate eligibility before sending email
      const isEligible = await this.validateEligibility(record);

      if (!isEligible.eligible) {
        logger.info(
          {
            event: "notification_worker.skipped",
            notificationId: record.id,
            eventType: record.eventType,
            reason: isEligible.reason,
          },
          `Skipped notification ${record.id}: ${isEligible.reason}`
        );

        await prisma.notificationOutbox.update({
          where: { id: record.id },
          data: {
            status: "FAILED",
            sentAt: null,
            lockedUntil: null,
            lastError: `Skipped: ${isEligible.reason}`,
          },
        });
        return;
      }

      const templateMethodName = eventTypeToTemplateMethod(record.eventType);
      const templateGenerator = emailTemplates[templateMethodName];

      if (!templateGenerator) {
        throw new Error(`Unsupported event type template: ${record.eventType}`);
      }

      const rendered = templateGenerator(record.payload);

      // Send email via Nodemailer transport
      await emailService.sendMailInternal({
        to: record.recipientEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        purpose: record.eventType,
      });

      // Mark SENT on success
      await prisma.notificationOutbox.update({
        where: { id: record.id },
        data: {
          status: "SENT",
          sentAt: now,
          lockedUntil: null,
          lastError: null,
        },
      });

      logger.info(
        {
          event: "notification.sent",
          notificationId: record.id,
          eventType: record.eventType,
          recipientEmail: record.recipientEmail,
        },
        `Successfully delivered email notification for event ${record.eventType}`
      );
    } catch (error) {
      const nextAttemptCount = record.attemptCount + 1;
      const isPermanentFailure =
        nextAttemptCount >= maxAttempts ||
        (error.message && error.message.includes("invalid recipient"));

      const delayMs = getBackoffDelayMs(nextAttemptCount);
      const nextAttemptAt = new Date(now.getTime() + delayMs);

      await prisma.notificationOutbox.update({
        where: { id: record.id },
        data: {
          status: "FAILED",
          attemptCount: nextAttemptCount,
          nextAttemptAt: isPermanentFailure ? now : nextAttemptAt,
          lockedUntil: null,
          lastError: error.message || "Email send failure",
        },
      });

      logger.error(
        {
          event: "notification.failed",
          notificationId: record.id,
          eventType: record.eventType,
          attemptCount: nextAttemptCount,
          maxAttempts,
          nextAttemptAt: isPermanentFailure ? null : nextAttemptAt.toISOString(),
          errorMessage: error.message,
        },
        `Failed email delivery attempt ${nextAttemptCount}/${maxAttempts} for ${record.eventType}`
      );
    }
  }

  /**
   * Re-evaluates eligibility of notification immediately before sending.
   */
  async validateEligibility(record) {
    if (record.eventType === "ARRIVAL_REMINDER") {
      const booking = await prisma.booking.findUnique({
        where: { id: record.aggregateId },
        select: { status: true, stayStatus: true },
      });

      if (!booking) {
        return { eligible: false, reason: "Booking record deleted" };
      }
      if (booking.status !== "CONFIRMED") {
        return { eligible: false, reason: `Booking status is ${booking.status} (must be CONFIRMED)` };
      }
      if (booking.stayStatus !== "NOT_CHECKED_IN") {
        return { eligible: false, reason: `Booking stay status is ${booking.stayStatus} (must be NOT_CHECKED_IN)` };
      }
    }

    if (record.eventType === "BOOKING_CONFIRMED") {
      const booking = await prisma.booking.findUnique({
        where: { id: record.aggregateId },
        select: { status: true },
      });

      if (booking && booking.status === "CANCELLED") {
        return { eligible: false, reason: "Booking was cancelled before confirmation email sent" };
      }
    }

    return { eligible: true };
  }
}

export const notificationWorker = new NotificationWorker();

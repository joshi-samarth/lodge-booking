import { prisma } from "../config/prisma.js";
import { config } from "../config/index.js";
import { emailService, maskEmail } from "./email.service.js";
import { emailTemplates } from "../templates/emailTemplates.js";
import { logger } from "../utils/logger.js";
import { bookingService } from "../modules/booking/booking.service.js";
import { generateBookingConfirmationPdfBuffer } from "../modules/booking/booking.pdf.js";

const BACKOFF_DELAYS_MS = [
  60 * 1000,        // 1 minute
  5 * 60 * 1000,    // 5 minutes
  15 * 60 * 1000,   // 15 minutes
  60 * 60 * 1000,   // 1 hour
  4 * 60 * 60 * 1000, // 4 hours
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Short sentence describing the cancellation rules frozen on the booking, e.g. "100% refund 72+ hours before check-in; ..." */
function describePolicy(snapshot) {
  const rules = Array.isArray(snapshot?.rules) ? [...snapshot.rules] : [];
  if (rules.length === 0) return "";
  return rules
    .sort((a, b) => Number(b.minHoursBeforeCheckIn) - Number(a.minHoursBeforeCheckIn))
    .map((r) => {
      const hours = Number(r.minHoursBeforeCheckIn);
      const pct = Number(r.refundPercentage);
      if (pct > 0) return hours > 0 ? `${pct}% refund if cancelled ${hours}+ hours before check-in` : `${pct}% refund before check-in`;
      return hours > 0 ? `no refund within ${hours} hours of check-in` : "no refund for later cancellations";
    })
    .join("; ");
}

/**
 * Builds the data an e-mail template needs from the live booking.
 * The outbox payload only stores a few fields (number, raw dates, amount); without this the e-mail showed
 * "Our Lodge", an empty room list and ISO timestamps. Payload values stay as fallbacks, and event-specific
 * fields (refund amount, reason, ...) are kept as they were.
 */
export async function buildTemplatePayload(record) {
  let payload = record.payload;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      payload = {};
    }
  }
  payload = payload && typeof payload === "object" ? payload : {};

  const bookingId = record.aggregateType === "BOOKING" ? record.aggregateId : payload.bookingId;
  if (!bookingId || !UUID_REGEX.test(String(bookingId))) return payload;

  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        bookingRooms: { include: { room: { include: { roomType: { select: { name: true } } } } } },
        payments: { where: { status: "SUCCESS" }, orderBy: { createdAt: "asc" }, take: 1 },
      },
    });
    if (!booking) return payload;

    const lodgeId = booking.bookingRooms[0]?.room?.lodgeId;
    const lodge = lodgeId ? await prisma.lodge.findUnique({ where: { id: lodgeId } }) : null;
    const ymd = (d) => new Date(d).toISOString().slice(0, 10);
    const nights = Math.max(1, Math.round((new Date(booking.checkOutDate) - new Date(booking.checkInDate)) / 86400000));
    const payment = booking.payments[0] || null;

    return {
      ...payload,
      bookingId: booking.id,
      bookingNumber: payload.bookingNumber || booking.bookingNumber,
      customerName: payload.customerName || booking.contactName,
      checkInDate: ymd(booking.checkInDate),
      checkOutDate: ymd(booking.checkOutDate),
      nights,
      guestCount: booking.bookingRooms.reduce((sum, br) => sum + (br.adults || 0) + (br.children || 0), 0) || undefined,
      rooms: booking.bookingRooms.map((br) => ({
        roomNumber: br.room.roomNumber,
        name: br.room.name,
        roomType: br.room.roomType?.name || null,
        pricePerNight: Number(br.pricePerNight),
      })),
      totalAmount: Number(booking.totalAmount),
      paymentState: payment ? "PAID" : booking.source === "WALK_IN" ? "PAY_AT_DESK" : "PAID",
      paymentMethod: payment?.method || null,
      source: booking.source,
      lodgeName: lodge?.name || payload.lodgeName,
      lodgePhone: lodge?.phone || payload.lodgePhone || "",
      lodgeEmail: lodge?.email || payload.lodgeEmail || "",
      lodgeAddress:
        (lodge && [lodge.addressLine, lodge.city, lodge.state, lodge.pincode].filter(Boolean).join(", ")) ||
        payload.lodgeAddress ||
        "",
      checkInTime: lodge?.checkInTime || payload.checkInTime,
      checkOutTime: lodge?.checkOutTime || payload.checkOutTime,
      googleMapsUrl: lodge?.googleMapsUrl || payload.googleMapsUrl || "",
      cancellationPolicy: payload.cancellationPolicy || describePolicy(booking.cancellationPolicySnapshot),
      cancellationReason: payload.cancellationReason || booking.cancellationReason || undefined,
      bookingDetailsUrl: payload.bookingDetailsUrl || `${config.frontendUrl}/my-bookings/${booking.id}`,
    };
  } catch (err) {
    logger.warn(
      { event: "notification.payload_enrichment_failed", notificationId: record.id, error: err.message },
      "Could not load booking details for the e-mail; sending with the stored payload"
    );
    return payload;
  }
}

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
    const enabled = config.workers?.notificationEnabled || config.workers?.enabled || config.notification?.workerEnabled || false;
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
            // A skipped (ineligible) notification is final. Rows skipped by older builds kept attemptCount 0 and
            // an old nextAttemptAt, so they were re-claimed on every tick and starved the queue.
            NOT: { status: "FAILED", lastError: { startsWith: "Skipped:" } },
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
  async processSingleRecord(record, maxAttempts = config.notification?.maxAttempts || 5) {
    const now = new Date();

    try {
      // Never send the same notification twice: the caller's copy may be stale (e.g. a duplicate enqueue), so re-read it
      const current = await prisma.notificationOutbox.findUnique({ where: { id: record.id }, select: { status: true } });
      if (!current || current.status === "SENT") {
        logger.info(
          { event: "notification_worker.already_sent", notificationId: record.id, eventType: record.eventType },
          `Skipped notification ${record.id}: already sent`
        );
        return;
      }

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

        // Final: attempts are exhausted so the record is never claimed again (it used to be re-claimed forever)
        await prisma.notificationOutbox.update({
          where: { id: record.id },
          data: {
            status: "FAILED",
            sentAt: null,
            lockedUntil: null,
            attemptCount: Math.max(record.attemptCount || 0, maxAttempts, record.maxAttempts || 0),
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

      const rendered = templateGenerator(await buildTemplatePayload(record));

      // Generate confirmation PDF attachment for confirmed booking notifications
      const attachments = [];
      if (record.eventType === "BOOKING_CONFIRMED" && record.aggregateId && UUID_REGEX.test(record.aggregateId)) {
        try {
          const pdfData = await bookingService.getBookingConfirmationPdfData(
            null, // System worker context
            record.aggregateId
          );
          const pdfBuffer = await generateBookingConfirmationPdfBuffer(pdfData);
          const safeBookingNum = String(pdfData.bookingNumber || record.aggregateId).replace(
            /[^a-zA-Z0-9_-]/g,
            ""
          );
          attachments.push({
            filename: `Booking-${safeBookingNum}.pdf`,
            content: pdfBuffer,
            contentType: "application/pdf",
          });
        } catch (pdfError) {
          logger.warn(
            {
              event: "notification.pdf_attachment_failed",
              notificationId: record.id,
              bookingId: record.aggregateId,
              errorMessage: pdfError.message,
            },
            `Failed to attach confirmation PDF for booking ${record.aggregateId}: ${pdfError.message}`
          );
        }
      }

      // Test recipient restriction (Task 10):
      // When testRecipient is configured, route sending to approved test recipient
      const testRecipient = config.email.testRecipient ? config.email.testRecipient.trim().toLowerCase() : null;
      let targetRecipient = record.recipientEmail;

      if (testRecipient && record.recipientEmail.toLowerCase() !== testRecipient) {
        logger.info(
          {
            event: "notification.test_recipient_redirect",
            notificationId: record.id,
            originalRecipient: maskEmail(record.recipientEmail),
            redirectedTo: maskEmail(testRecipient),
          },
          `[TEST RECIPIENT MODE] Routing notification for ${maskEmail(record.recipientEmail)} to approved test inbox: ${maskEmail(testRecipient)}`
        );
        targetRecipient = testRecipient;
      }

      // Send email via emailService (supports Resend, Console, and SMTP)
      const sendResult = await emailService.sendMailInternal({
        to: targetRecipient,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        purpose: record.eventType,
        attachments,
      });

      // Safely parse existing payload
      let currentPayload = record.payload;
      if (typeof currentPayload === "string") {
        try {
          currentPayload = JSON.parse(currentPayload);
        } catch {
          currentPayload = {};
        }
      } else if (!currentPayload || typeof currentPayload !== "object") {
        currentPayload = {};
      }

      // Accurately track provider acceptance and message ID without claiming final mailbox delivery
      const updatedPayload = {
        ...currentPayload,
        provider: sendResult?.provider || config.email.provider,
        providerMessageId: sendResult?.messageId || null,
        deliveryState: sendResult?.simulated ? "SIMULATED" : "ACCEPTED_BY_PROVIDER",
        acceptedAt: now.toISOString(),
        deliveredToMailbox: false, // Provider acceptance is not proof of inbox delivery
        sentToRecipient: targetRecipient,
        originalRecipient: record.recipientEmail,
      };

      // Mark SENT on success
      await prisma.notificationOutbox.update({
        where: { id: record.id },
        data: {
          status: "SENT",
          sentAt: now,
          lockedUntil: null,
          lastError: null,
          payload: updatedPayload,
        },
      });

      logger.info(
        {
          event: "notification.sent",
          notificationId: record.id,
          eventType: record.eventType,
          recipientEmail: targetRecipient,
          provider: sendResult?.provider || config.email.provider,
          providerMessageId: sendResult?.messageId,
          deliveryState: updatedPayload.deliveryState,
        },
        `Notification outbox event ${record.eventType} processed by ${sendResult?.provider || config.email.provider}`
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
          // A permanent failure (e.g. invalid recipient) exhausts the attempts so it is not retried on the next tick
          attemptCount: isPermanentFailure ? Math.max(nextAttemptCount, maxAttempts) : nextAttemptCount,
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
    if (!record.aggregateId || !UUID_REGEX.test(record.aggregateId)) {
      return { eligible: true };
    }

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

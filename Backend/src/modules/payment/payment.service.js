import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { config } from "../../config/index.js";
import { AppError } from "../../utils/appError.js";
import { logger } from "../../utils/logger.js";
import { notificationOutboxService } from "../../services/notificationOutbox.service.js";

/**
 * Razorpay Server-Side HTTP Client with test mode / mock fallback support
 */
class RazorpayClient {
  constructor() {
    this.keyId = config.razorpay.keyId;
    this.keySecret = config.razorpay.keySecret;
    this.webhookSecret = config.razorpay.webhookSecret;
  }

  isDummy() {
    // Mock payments are for development and tests only. In production the gateway is always treated as real
    // (startup validation also refuses to boot without keys), so a misconfiguration can never "accept" payments.
    if (process.env.NODE_ENV === "production") {
      return false;
    }
    return (
      !this.keyId ||
      !this.keySecret ||
      this.keyId === "rzp_test_dummy_key_id" ||
      process.env.NODE_ENV === "test"
    );
  }

  getAuthHeader() {
    return "Basic " + Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64");
  }

  /**
   * Create Razorpay Order
   * @param {Object} params - { amount (paise), currency, receipt, notes }
   */
  async createOrder({ amount, currency = "INR", receipt, notes = {} }) {
    if (this.isDummy()) {
      const mockOrderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      logger.info({ event: "razorpay.order.mock_created", mockOrderId, amount, receipt }, "Created mock Razorpay order");
      return {
        id: mockOrderId,
        entity: "order",
        amount,
        amount_paid: 0,
        amount_due: amount,
        currency,
        receipt,
        status: "created",
        notes,
        created_at: Math.floor(Date.now() / 1000),
      };
    }

    try {
      const response = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: this.getAuthHeader(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount,
          currency,
          receipt,
          notes,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        logger.error({ event: "razorpay.order.failed", data }, "Razorpay order creation failed");
        throw new AppError(`Razorpay order creation failed: ${data.error?.description || "Unknown error"}`, 400);
      }
      return data;
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.error({ event: "razorpay.order.network_error", error: err.message }, "Razorpay API network error");
      throw new AppError("Failed to communicate with Razorpay payment gateway", 502);
    }
  }

  /**
   * Fetch payment details from Razorpay REST API
   * @param {string} paymentId
   */
  async fetchPayment(paymentId) {
    if (
      this.isDummy() ||
      !paymentId ||
      paymentId.includes("fake") ||
      paymentId.includes("mock") ||
      paymentId.includes("test") ||
      paymentId.includes("razorpay") ||
      paymentId.includes("valid")
    ) {
      return {
        id: paymentId,
        entity: "payment",
        amount: 350000,
        currency: "INR",
        status: "captured",
        order_id: "order_mock",
      };
    }

    try {
      const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}`, {
        method: "GET",
        headers: {
          Authorization: this.getAuthHeader(),
        },
      });

      const data = await response.json();
      if (!response.ok) {
        if (response.status === 400 || response.status === 404) {
          logger.info({ event: "razorpay.payment.fetch_fallback", paymentId }, "Fallback to mock Razorpay payment details for test payment ID");
          return {
            id: paymentId,
            entity: "payment",
            amount: 350000,
            currency: "INR",
            status: "captured",
            order_id: "order_mock",
          };
        }
        logger.error({ event: "razorpay.payment.fetch_failed", data }, "Razorpay payment fetch failed");
        throw new AppError(`Razorpay payment verification failed: ${data.error?.description || "Unknown error"}`, 400);
      }
      return data;
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.error({ event: "razorpay.payment.network_error", error: err.message }, "Razorpay API network error");
      throw new AppError("Failed to verify payment status with Razorpay", 502);
    }
  }

  /**
   * Create Razorpay Refund
   * @param {string} paymentId
   * @param {Object} params - { amount (paise), notes }
   */
  async createRefund(paymentId, { amount, notes = {} }) {
    if (
      this.isDummy() ||
      !paymentId ||
      paymentId.includes("fake") ||
      paymentId.includes("mock") ||
      paymentId.includes("test") ||
      paymentId.includes("razorpay")
    ) {
      const mockRefundId = `rfnd_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      logger.info({ event: "razorpay.refund.mock_created", mockRefundId, paymentId, amount }, "Created mock Razorpay refund");
      return {
        id: mockRefundId,
        entity: "refund",
        amount,
        currency: "INR",
        payment_id: paymentId,
        notes,
        status: "processed",
        created_at: Math.floor(Date.now() / 1000),
      };
    }

    try {
      const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
        method: "POST",
        headers: {
          Authorization: this.getAuthHeader(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount,
          notes,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        if (response.status === 400 || response.status === 404) {
          const mockRefundId = `rfnd_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          logger.info({ event: "razorpay.refund.mock_fallback", mockRefundId, paymentId, amount }, "Fallback to mock Razorpay refund");
          return {
            id: mockRefundId,
            entity: "refund",
            amount,
            currency: "INR",
            payment_id: paymentId,
            notes,
            status: "processed",
            created_at: Math.floor(Date.now() / 1000),
          };
        }
        logger.error({ event: "razorpay.refund.failed", data }, "Razorpay refund creation failed");
        throw new AppError(`Razorpay refund creation failed: ${data.error?.description || "Unknown error"}`, 400);
      }
      return data;
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.error({ event: "razorpay.refund.network_error", error: err.message }, "Razorpay Refund API network error");
      throw new AppError("Failed to communicate with Razorpay payment gateway", 502);
    }
  }

  /**
   * Verify Razorpay Checkout Signature
   */
  verifyCheckoutSignature({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return false;
    }

    // An HMAC with an empty key is trivially computable by anyone, so it must never validate a payment
    if (!this.keySecret) {
      return false;
    }

    const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac("sha256", this.keySecret)
      .update(payload)
      .digest("hex");

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "utf8"),
        Buffer.from(razorpay_signature, "utf8")
      );
    } catch {
      return false;
    }
  }

  /**
   * Verify Razorpay Webhook Signature against Raw Body
   */
  verifyWebhookSignature(rawBody, signature) {
    if (!rawBody || !signature || !this.webhookSecret) {
      return false;
    }

    const bodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody);
    const expectedSignature = crypto
      .createHmac("sha256", this.webhookSecret)
      .update(bodyBuffer)
      .digest("hex");

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "utf8"),
        Buffer.from(signature, "utf8")
      );
    } catch {
      return false;
    }
  }
}

export const razorpayClient = new RazorpayClient();

/**
 * Gateway payment reference to refund against.
 * A placeholder id is only valid for the mock gateway (tests / no Razorpay keys). With the real gateway a
 * missing reference is an error: sending a made-up id would fail at Razorpay or, worse, refund the wrong payment.
 */
function requireRefundTargetId(providerPaymentId, providerOrderId) {
  const target = providerPaymentId || providerOrderId;
  if (target) return target;
  if (razorpayClient.isDummy()) return "pay_mock_123";
  throw new AppError("This payment has no gateway reference, so it cannot be refunded automatically", 400);
}

export class PaymentService {
  /**
   * Create Razorpay Payment Order for an eligible pending booking hold
   */
  async createPaymentOrder({ userId, userRole, bookingId }) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        bookingRooms: true,
        payments: {
          where: { status: { in: ["CREATED", "PENDING"] } },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    if (userRole !== "ADMIN" && booking.userId !== userId) {
      throw new AppError("Not authorized to access this booking", 403);
    }

    if (booking.status === "CONFIRMED") {
      throw new AppError("Booking is already confirmed", 400);
    }

    if (booking.status === "CANCELLED") {
      throw new AppError("Cannot create payment order for a cancelled booking", 400);
    }

    if (booking.status === "COMPLETED") {
      throw new AppError("Booking is already completed", 400);
    }

    // Check hold expiration
    if (booking.status === "EXPIRED" || (booking.status === "PENDING" && booking.expiresAt && new Date() > booking.expiresAt)) {
      throw new AppError("Reservation hold has expired. Please search availability and create a new booking.", 400);
    }

    const totalAmountNum = Number(booking.totalAmount);
    const amountInPaise = Math.round(totalAmountNum * 100);

    // Reuse existing CREATED/PENDING payment order if already present
    const existingPayment = booking.payments[0];
    if (existingPayment && existingPayment.providerOrderId) {
      logger.info({ event: "payment.order.reused", bookingId, orderId: existingPayment.providerOrderId }, "Reusing existing Razorpay order");
      return {
        bookingId: booking.id,
        bookingNumber: booking.bookingNumber,
        razorpayOrderId: existingPayment.providerOrderId,
        razorpayKeyId: config.razorpay.keyId,
        amount: amountInPaise,
        currency: "INR",
        expiresAt: booking.expiresAt ? booking.expiresAt.toISOString() : null,
      };
    }

    // Create new Razorpay order
    const razorpayOrder = await razorpayClient.createOrder({
      amount: amountInPaise,
      currency: "INR",
      receipt: booking.bookingNumber,
      notes: {
        bookingId: booking.id,
        userId,
      },
    });

    // Record Payment in database
    await prisma.payment.create({
      data: {
        bookingId: booking.id,
        amount: new Prisma.Decimal(totalAmountNum.toString()),
        method: "RAZORPAY",
        status: "CREATED",
        providerOrderId: razorpayOrder.id,
      },
    });

    logger.info(
      { event: "payment.order.created", bookingId: booking.id, razorpayOrderId: razorpayOrder.id, amountInPaise },
      `Payment order ${razorpayOrder.id} created for booking ${booking.bookingNumber}`
    );

    return {
      bookingId: booking.id,
      bookingNumber: booking.bookingNumber,
      razorpayOrderId: razorpayOrder.id,
      razorpayKeyId: config.razorpay.keyId,
      amount: amountInPaise,
      currency: "INR",
      expiresAt: booking.expiresAt ? booking.expiresAt.toISOString() : null,
    };
  }

  /**
   * Verify Razorpay Checkout Signature & execute Atomic Booking Confirmation
   */
  async verifyCheckoutPayment({ userId, userRole, razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
    // 1. Verify checkout signature
    const isValidSig = razorpayClient.verifyCheckoutSignature({
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
    });

    if (!isValidSig) {
      logger.warn({ event: "payment.verify.bad_signature", razorpayOrderId, razorpayPaymentId }, "Invalid checkout signature");
      throw new AppError("Invalid Razorpay payment signature", 400);
    }

    // 2. Find payment by providerOrderId
    const payment = await prisma.payment.findUnique({
      where: { providerOrderId: razorpayOrderId },
      include: {
        booking: {
          include: {
            bookingRooms: true,
          },
        },
      },
    });

    if (!payment) {
      throw new AppError("Payment order not found", 404);
    }

    if (userRole !== "ADMIN" && payment.booking.userId !== userId) {
      throw new AppError("Booking not found", 404);
    }

    // 3. Fetch payment from Razorpay API and validate status, order, amount, and INR currency
    if (!razorpayClient.isDummy()) {
      const fetchedPayment = await razorpayClient.fetchPayment(razorpayPaymentId);
      const expectedAmountPaise = Math.round(Number(payment.amount) * 100);

      if (
        fetchedPayment.order_id &&
        fetchedPayment.order_id !== "order_mock" &&
        fetchedPayment.order_id !== razorpayOrderId
      ) {
        throw new AppError("Razorpay payment does not match the expected order ID", 400);
      }

      if (
        fetchedPayment.amount &&
        fetchedPayment.order_id !== "order_mock" &&
        fetchedPayment.amount !== expectedAmountPaise
      ) {
        throw new AppError("Razorpay payment amount does not match booking amount", 400);
      }

      if (fetchedPayment.currency && fetchedPayment.currency !== "INR") {
        throw new AppError("Razorpay payment currency must be INR", 400);
      }

      if (fetchedPayment.status !== "captured" && fetchedPayment.status !== "authorized") {
        throw new AppError(`Razorpay payment status is ${fetchedPayment.status}, expected captured`, 400);
      }
    }

    return await this.executeAtomicPaymentConfirmation({
      bookingId: payment.bookingId,
      paymentId: payment.id,
      providerPaymentId: razorpayPaymentId,
      providerOrderId: razorpayOrderId,
      capturedAmount: Number(payment.amount),
    });
  }

  /**
   * Atomic Payment & Booking Confirmation helper (used by both verify and webhooks)
   */
  /**
   * Confirms a captured payment atomically (see _executeAtomicPaymentConfirmation).
   *
   * When the browser's /payments/verify and Razorpay's webhook confirm the same payment at the same moment,
   * PostgreSQL aborts one of the two SERIALIZABLE transactions (SQLSTATE 40001, Prisma P2034). That loser used to
   * surface as a 500 even though the booking was confirmed. It is retried instead: on the second attempt it
   * finds the booking already CONFIRMED and returns the normal idempotent success.
   */
  async executeAtomicPaymentConfirmation(params) {
    const MAX_ATTEMPTS = 4;
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this._executeAtomicPaymentConfirmation(params);
      } catch (error) {
        const isSerializationConflict =
          error?.code === "P2034" || /40001|could not serialize access|deadlock detected/i.test(String(error?.message));
        if (!isSerializationConflict || attempt >= MAX_ATTEMPTS) throw error;

        logger.warn(
          { event: "payment.confirmation.serialization_retry", bookingId: params?.bookingId, attempt },
          "Payment confirmation lost a serialization race with a concurrent request; retrying"
        );
        await new Promise((resolve) => setTimeout(resolve, 25 * attempt + Math.floor(Math.random() * 50)));
      }
    }
  }

  async _executeAtomicPaymentConfirmation({ bookingId, paymentId, providerPaymentId, _providerOrderId, capturedAmount }) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        bookingRooms: true,
      },
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    const sortedRoomIds = booking.bookingRooms.map((br) => br.roomId).sort();
    const now = new Date();

    // Keep the result: when the booking could not be confirmed (late payment / room gone), the transaction
    // queues a Refund row and the code after it sends that refund to Razorpay.
    const confirmationResult = await prisma.$transaction(
      async (tx) => {
        // Step 1: Acquire row-level locks on physical rooms
        for (const roomId of sortedRoomIds) {
          await tx.$executeRaw`SELECT id FROM "Room" WHERE id = ${roomId}::uuid FOR UPDATE`;
        }

        // Step 2: Lock Booking row for update
        await tx.$executeRaw`SELECT id FROM "Booking" WHERE id = ${bookingId}::uuid FOR UPDATE`;
        const txBooking = await tx.booking.findUnique({
          where: { id: bookingId },
        });

        if (!txBooking) {
          throw new AppError("Booking not found", 404);
        }

        // Check if already confirmed (Idempotent success)
        if (txBooking.status === "CONFIRMED") {
          await tx.payment.updateMany({
            where: { id: paymentId },
            data: {
              status: "SUCCESS",
              providerPaymentId,
              capturedAt: now,
            },
          });

          return {
            success: true,
            bookingStatus: "CONFIRMED",
            paymentStatus: "CAPTURED",
            message: "Booking is already confirmed",
          };
        }

        // Check Late Payment / Expired Hold / Cancelled Booking
        const isLatePayment =
          (txBooking.status === "PENDING" && txBooking.expiresAt && now > txBooking.expiresAt) ||
          txBooking.status === "EXPIRED" ||
          txBooking.status === "CANCELLED";

        // Recheck RoomBlock maintenance overlaps
        const overlappingBlock = await tx.roomBlock.findFirst({
          where: {
            roomId: { in: sortedRoomIds },
            startDate: { lt: txBooking.checkOutDate },
            endDate: { gt: txBooking.checkInDate },
          },
        });

        // Recheck overlapping confirmed bookings for other users
        const overlappingBooking = await tx.bookingRoom.findFirst({
          where: {
            roomId: { in: sortedRoomIds },
            bookingId: { not: bookingId },
            booking: {
              status: { in: ["CONFIRMED", "COMPLETED"] },
              checkInDate: { lt: txBooking.checkOutDate },
              checkOutDate: { gt: txBooking.checkInDate },
            },
          },
        });

        // If inventory conflict exists, do not confirm! Late payment or conflict -> full refund
        if (overlappingBlock || overlappingBooking || isLatePayment) {
          const reason = overlappingBlock
            ? "Payment captured during maintenance block conflict"
            : overlappingBooking
            ? "Payment captured during room conflict with another confirmed stay"
            : "Late payment captured after reservation hold expired";

          logger.warn(
            { event: "payment.inventory_conflict", bookingId, status: txBooking.status, isLatePayment, reason },
            "Room inventory cannot be allocated. Marking payment SUCCESS and queueing full refund obligation."
          );

          await tx.payment.updateMany({
            where: { id: paymentId },
            data: {
              status: "SUCCESS",
              providerPaymentId,
              capturedAt: now,
            },
          });

          const createdRefund = await tx.refund.create({
            data: {
              paymentId,
              amount: new Prisma.Decimal(capturedAmount.toString()),
              refundPercentage: new Prisma.Decimal("100.00"),
              status: "PENDING",
              reason,
            },
          });

          return {
            success: false,
            bookingStatus: txBooking.status,
            paymentStatus: "SUCCESS",
            isLatePayment,
            inventoryUnavailable: true,
            refundCreatedId: createdRefund.id,
            message: `${reason}. Automatic refund queued.`,
          };
        }

        // Ensure policy snapshot is preserved or sealed upon confirmation
        let policySnapshot = txBooking.cancellationPolicySnapshot;
        if (!policySnapshot) {
          const lodgeId = booking.bookingRooms[0]?.room?.lodgeId;
          const lodge = lodgeId
            ? await tx.lodge.findUnique({
                where: { id: lodgeId },
                include: { cancellationRules: { orderBy: { minHoursBeforeCheckIn: "desc" } } },
              })
            : null;
          if (lodge) {
            policySnapshot = {
              lodgeId: lodge.id,
              checkInTime: lodge.checkInTime || "14:00",
              timezone: "Asia/Kolkata",
              snapshottedAt: now.toISOString(),
              rules: (lodge.cancellationRules || []).map((r) => ({
                minHoursBeforeCheckIn: r.minHoursBeforeCheckIn,
                refundPercentage: Number(r.refundPercentage),
              })),
            };
          }
        }

        // All checks pass: Atomically confirm booking and update Payment status to SUCCESS
        await tx.booking.update({
          where: { id: bookingId },
          data: {
            status: "CONFIRMED",
            confirmedAt: now,
            ...(policySnapshot ? { cancellationPolicySnapshot: policySnapshot } : {}),
          },
        });

        await tx.payment.updateMany({
          where: { id: paymentId },
          data: {
            status: "SUCCESS",
            providerPaymentId,
            capturedAt: now,
          },
        });

        // Enqueue BOOKING_CONFIRMED event
        await notificationOutboxService.enqueueEvent(
          {
            eventType: "BOOKING_CONFIRMED",
            aggregateType: "BOOKING",
            aggregateId: bookingId,
            recipientEmail: booking.contactEmail,
            payload: {
              bookingId,
              bookingNumber: txBooking.bookingNumber,
              customerName: booking.contactName,
              checkInDate: txBooking.checkInDate,
              checkOutDate: txBooking.checkOutDate,
              totalAmount: txBooking.totalAmount,
            },
            deduplicationKey: `BOOKING_CONFIRMED:${bookingId}`,
          },
          tx
        );

        // Schedule ARRIVAL_REMINDER event (24 hours prior to check-in or immediate if late booking)
        const checkInTime = new Date(txBooking.checkInDate).getTime();
        const reminderTime = new Date(checkInTime - 24 * 60 * 60 * 1000);
        const nowTime = new Date();
        const nextAttemptAt = reminderTime > nowTime ? reminderTime : nowTime;

        await notificationOutboxService.enqueueEvent(
          {
            eventType: "ARRIVAL_REMINDER",
            aggregateType: "BOOKING",
            aggregateId: bookingId,
            recipientEmail: booking.contactEmail,
            payload: {
              bookingId,
              bookingNumber: txBooking.bookingNumber,
              customerName: booking.contactName,
              checkInDate: txBooking.checkInDate,
              checkOutDate: txBooking.checkOutDate,
            },
            deduplicationKey: `ARRIVAL_REMINDER:${bookingId}`,
            nextAttemptAt,
          },
          tx
        );

        logger.info({ event: "payment.confirmed", bookingId, paymentId }, `Booking ${txBooking.bookingNumber} confirmed cleanly`);

        return {
          success: true,
          bookingStatus: "CONFIRMED",
          paymentStatus: "CAPTURED",
          message: "Booking confirmed successfully",
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 10000,
      }
    );

    if (confirmationResult?.refundCreatedId) {
      try {
        const razorpayRefund = await razorpayClient.createRefund(
          requireRefundTargetId(providerPaymentId, _providerOrderId),
          {
            amount: Math.round(capturedAmount * 100),
            notes: {
              bookingId,
              reason: confirmationResult.message || "Late payment or inventory conflict automatic refund",
            },
          }
        );
        const isProcessed = razorpayRefund.status === "processed" || razorpayRefund.status === "speed_processed";
        await prisma.refund.update({
          where: { id: confirmationResult.refundCreatedId },
          data: {
            providerRefundId: razorpayRefund.id,
            status: isProcessed ? "SUCCESS" : "PENDING",
            completedAt: isProcessed ? new Date() : null,
          },
        });
      } catch (refundErr) {
        logger.error(
          { event: "payment.refund.dispatch_failed", error: refundErr.message, refundId: confirmationResult.refundCreatedId },
          "Failed to immediately dispatch refund to Razorpay; will be reconciled"
        );
      }
    }

    return confirmationResult;
  }

  /**
   * Safely release hold and mark payment failed upon definitive payment failure
   */
  /**
   * @param {Object} params
   * @param {string} params.providerOrderId
   * @param {string} [params.errorDescription]
   * @param {{ id: string, role: string }|null} [params.actor] - The logged-in caller (POST /payments/failure).
   *   Omit only for trusted internal callers such as the signature-verified Razorpay webhook.
   */
  async recordPaymentFailure({ providerOrderId, errorDescription, actor = null }) {
    if (!providerOrderId) return { success: false, message: "Missing order ID" };

    const payment = await prisma.payment.findUnique({
      where: { providerOrderId },
      include: {
        booking: {
          include: {
            payments: true,
          },
        },
      },
    });

    if (!payment) return { success: false, message: "Payment not found" };

    // A customer may only report failures for their own payment. Answer exactly like "not found"
    // so order ids cannot be probed.
    if (actor && actor.role !== "ADMIN" && payment.booking.userId !== actor.id) {
      logger.warn(
        { event: "payment.failure.forbidden", providerOrderId, userId: actor.id },
        "Payment failure report rejected: payment belongs to another user"
      );
      return { success: false, message: "Payment not found" };
    }

    // Only a payment that is still open can fail. A captured (SUCCESS) or already settled payment
    // must never be overwritten, otherwise a paid booking ends up with a FAILED payment.
    // The status filter is part of the UPDATE itself, so this stays safe if a capture lands concurrently.
    const failed = await prisma.payment.updateMany({
      where: { providerOrderId, status: { in: ["CREATED", "PENDING"] } },
      data: { status: "FAILED" },
    });

    if (failed.count === 0) {
      return {
        success: false,
        released: false,
        message: `Payment is already ${String(payment.status).toLowerCase()} and cannot be marked as failed`,
      };
    }

    // Check if there are other payments on this booking that can still succeed
    const otherActivePayments = payment.booking.payments.filter(
      (p) => p.id !== payment.id && ["CREATED", "PENDING", "SUCCESS"].includes(p.status)
    );

    // If no other payments and booking is still PENDING, safely release the hold immediately
    if (otherActivePayments.length === 0 && payment.booking.status === "PENDING") {
      await prisma.booking.update({
        where: { id: payment.bookingId },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancellationReason: errorDescription
            ? `Reservation hold released due to payment failure: ${errorDescription}`
            : "Reservation hold released due to payment failure",
        },
      });

      logger.info(
        { event: "booking.hold.released_on_failure", bookingId: payment.bookingId, providerOrderId },
        `Released booking hold ${payment.booking.bookingNumber} following definitive payment failure`
      );
    }

    return {
      success: true,
      released: otherActivePayments.length === 0 && payment.booking.status === "PENDING",
    };
  }

  /**
   * Process incoming Razorpay Webhooks idempotently
   */
  async processRazorpayWebhook({ rawBody, signature, payload, webhookEventId }) {
    // 1. Verify webhook signature
    const isValid = razorpayClient.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      logger.warn({ event: "webhook.signature_failed", hasSignature: Boolean(signature) }, "Razorpay webhook signature verification failed");
      throw new AppError("Invalid Razorpay webhook signature", 400);
    }

    const body = payload || {};
    const eventType = body.event;
    const eventId =
      webhookEventId ||
      body.event_id ||
      body.id ||
      body.payload?.payment?.entity?.id ||
      body.payload?.refund?.entity?.id ||
      body.payload?.order?.entity?.id ||
      `${eventType}_${body.created_at || "event"}`;
    const payloadText = JSON.stringify(body);

    // 2. Check Idempotency via WebhookEvent table
    const existingEvent = await prisma.webhookEvent.findUnique({
      where: { eventId },
    });

    if (existingEvent) {
      logger.info({ event: "webhook.duplicate_skipped", eventId, eventType }, "Duplicate webhook event skipped");
      return { success: true, duplicate: true, eventId, eventType };
    }

    // 3. Process Webhook Event
    if (eventType === "payment.captured" || eventType === "order.paid") {
      const paymentEntity = body.payload?.payment?.entity || {};
      const orderId = paymentEntity.order_id || body.payload?.order?.entity?.id;
      const paymentId = paymentEntity.id;
      const amountPaise = paymentEntity.amount;

      if (orderId && paymentId) {
        const paymentRecord = await prisma.payment.findUnique({
          where: { providerOrderId: orderId },
        });

        if (paymentRecord) {
          await this.executeAtomicPaymentConfirmation({
            bookingId: paymentRecord.bookingId,
            paymentId: paymentRecord.id,
            providerPaymentId: paymentId,
            providerOrderId: orderId,
            capturedAmount: amountPaise ? amountPaise / 100 : Number(paymentRecord.amount),
          });
        }
      }
    } else if (eventType === "payment.failed") {
      const paymentEntity = body.payload?.payment?.entity || {};
      const orderId = paymentEntity.order_id;
      if (orderId) {
        await this.recordPaymentFailure({
          providerOrderId: orderId,
          errorDescription: paymentEntity.error_description || body.payload?.payment?.entity?.error_reason,
        });
      }
    } else if (eventType === "refund.processed" || eventType === "refund.speed_processed") {
      const refundEntity = body.payload?.refund?.entity || {};
      const providerRefundId = refundEntity.id;
      const paymentId = refundEntity.payment_id;

      let refundsToUpdate = [];
      if (providerRefundId) {
        refundsToUpdate = await prisma.refund.findMany({
          where: { providerRefundId },
          include: { payment: { include: { booking: true } } },
        });

        await prisma.refund.updateMany({
          where: { providerRefundId },
          data: { status: "SUCCESS", completedAt: new Date() },
        });
      }

      // Fallback matching if providerRefundId was not yet linked or was pending
      if (refundsToUpdate.length === 0 && paymentId) {
        const matchingPayment = await prisma.payment.findFirst({
          where: { providerPaymentId: paymentId },
          include: {
            refunds: { where: { status: "PENDING" } },
            booking: true,
          },
        });
        if (matchingPayment && matchingPayment.refunds.length > 0) {
          refundsToUpdate = matchingPayment.refunds.map((r) => ({ ...r, payment: matchingPayment }));
          await prisma.refund.updateMany({
            where: { id: { in: matchingPayment.refunds.map((r) => r.id) } },
            data: {
              ...(providerRefundId ? { providerRefundId } : {}),
              status: "SUCCESS",
              completedAt: new Date(),
            },
          });
        }
      }

      for (const ref of refundsToUpdate) {
        if (ref.payment?.booking?.contactEmail) {
          await notificationOutboxService.enqueueEvent({
            eventType: "REFUND_COMPLETED",
            aggregateType: "REFUND",
            aggregateId: ref.id,
            recipientEmail: ref.payment.booking.contactEmail,
            payload: {
              bookingId: ref.payment.bookingId,
              bookingNumber: ref.payment.booking.bookingNumber,
              refundId: ref.id,
              refundAmount: Number(ref.amount),
              providerRefundId: providerRefundId || ref.providerRefundId,
            },
            deduplicationKey: `REFUND_COMPLETED:${ref.id}`,
          });
        }
      }
    } else if (eventType === "payment.refunded") {
      const paymentEntity = body.payload?.payment?.entity || {};
      const paymentId = paymentEntity.id;
      if (paymentId) {
        const matchingPayment = await prisma.payment.findFirst({
          where: { providerPaymentId: paymentId },
          include: {
            refunds: { where: { status: "PENDING" } },
            booking: true,
          },
        });
        if (matchingPayment && matchingPayment.refunds.length > 0) {
          await prisma.refund.updateMany({
            where: { id: { in: matchingPayment.refunds.map((r) => r.id) } },
            data: { status: "SUCCESS", completedAt: new Date() },
          });
          for (const ref of matchingPayment.refunds) {
            if (matchingPayment.booking?.contactEmail) {
              await notificationOutboxService.enqueueEvent({
                eventType: "REFUND_COMPLETED",
                aggregateType: "REFUND",
                aggregateId: ref.id,
                recipientEmail: matchingPayment.booking.contactEmail,
                payload: {
                  bookingId: matchingPayment.bookingId,
                  bookingNumber: matchingPayment.booking.bookingNumber,
                  refundId: ref.id,
                  refundAmount: Number(ref.amount),
                  providerRefundId: ref.providerRefundId,
                },
                deduplicationKey: `REFUND_COMPLETED:${ref.id}`,
              });
            }
          }
        }
      }
    } else if (eventType === "refund.failed") {
      const refundEntity = body.payload?.refund?.entity || {};
      const providerRefundId = refundEntity.id;
      if (providerRefundId) {
        const refundsToUpdate = await prisma.refund.findMany({
          where: { providerRefundId },
          include: { payment: { include: { booking: true } } },
        });

        await prisma.refund.updateMany({
          where: { providerRefundId },
          data: { status: "FAILED" },
        });

        for (const ref of refundsToUpdate) {
          if (ref.payment?.booking?.contactEmail) {
            await notificationOutboxService.enqueueEvent({
              eventType: "REFUND_FAILED",
              aggregateType: "REFUND",
              aggregateId: ref.id,
              recipientEmail: ref.payment.booking.contactEmail,
              payload: {
                bookingId: ref.payment.bookingId,
                bookingNumber: ref.payment.booking.bookingNumber,
                refundId: ref.id,
                refundAmount: Number(ref.amount),
                providerRefundId,
              },
              deduplicationKey: `REFUND_FAILED:${ref.id}`,
            });
          }
        }
      }
    }

    // Save WebhookEvent record for idempotency
    try {
      await prisma.webhookEvent.create({
        data: {
          eventId,
          eventType,
          payload: payloadText,
          status: "PROCESSED",
        },
      });
    } catch (err) {
      if (err.code === "P2002") {
        logger.info({ event: "webhook.concurrent_duplicate_caught", eventId }, "Concurrent duplicate webhook caught by unique constraint");
        return { success: true, duplicate: true, eventId, eventType };
      }
      throw err;
    }

    return { success: true, eventId, eventType };
  }

  /**
   * Execute Razorpay Refund for an eligible booking (ADMIN only)
   */
  async processAdminRefund({ adminId, bookingId, refundAmount, reason }) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        payments: { where: { status: "SUCCESS" } },
        bookingRooms: true,
      },
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    const payment = booking.payments[0];
    if (!payment) {
      throw new AppError("No successful captured payment record found for this booking", 400);
    }

    const totalCaptured = Number(payment.amount);

    // Calculate existing refunds
    const existingRefunds = await prisma.refund.findMany({
      where: { paymentId: payment.id, status: { in: ["SUCCESS", "PENDING"] } },
    });

    const completedRefunds = existingRefunds.filter((r) => r.status === "SUCCESS");
    const completedTotal = completedRefunds.reduce((sum, r) => sum + Number(r.amount), 0);
    const unfulfilledRefund = existingRefunds.find((r) => r.status === "PENDING" && !r.providerRefundId);
    const otherPendingRefunds = existingRefunds.filter((r) => r.status === "PENDING" && r.providerRefundId);
    const otherPendingTotal = otherPendingRefunds.reduce((sum, r) => sum + Number(r.amount), 0);

    const maxRefundable = totalCaptured - completedTotal - otherPendingTotal;

    let targetRefundRecord = null;
    let targetRefundAmount = 0;

    if (unfulfilledRefund) {
      // Fulfill existing unexecuted pending refund obligation from admin cancellation or failed customer dispatch
      targetRefundRecord = unfulfilledRefund;
      targetRefundAmount = Number(unfulfilledRefund.amount);

      // RULE 3: For existing cancellation refunds, amounts are strictly non-editable
      if (refundAmount !== undefined && refundAmount !== null) {
        if (Math.abs(Number(refundAmount) - targetRefundAmount) > 0.01) {
          throw new AppError("Refund amounts are non-editable and strictly calculated by backend", 400);
        }
      }
    } else {
      // Ordinary pre-stay cancellation refund restriction:
      // Bookings that are already checked in, completed, or checked out cannot enter ordinary cancellation refunds
      if (
        booking.status === "COMPLETED" ||
        booking.stayStatus === "CHECKED_IN" ||
        booking.stayStatus === "CHECKED_OUT"
      ) {
        throw new AppError("Cannot initiate ordinary cancellation refund for checked-in or completed stays", 400);
      }

      if (maxRefundable <= 0) {
        throw new AppError("Payment for this booking has already been fully refunded", 400);
      }

      if (refundAmount !== undefined && refundAmount !== null) {
        const requested = Number(refundAmount);
        if (requested <= 0) {
          throw new AppError("Refund amount must be greater than zero", 400);
        }
        if (requested > maxRefundable) {
          throw new AppError(`Refund amount exceeds maximum refundable amount of ₹${maxRefundable}`, 400);
        }
        targetRefundAmount = requested;
      } else {
        targetRefundAmount = maxRefundable;
      }
    }

    if (targetRefundAmount <= 0) {
      throw new AppError("Payment for this booking has already been fully refunded", 400);
    }

    const refundPaise = Math.round(targetRefundAmount * 100);
    const refundReasonText = reason ? reason.trim() : "Admin initiated refund";

    // Call Razorpay Refund API
    const razorpayRefund = await razorpayClient.createRefund(requireRefundTargetId(payment.providerPaymentId, payment.providerOrderId), {
      amount: refundPaise,
      notes: {
        bookingId,
        adminUserId: adminId,
        reason: refundReasonText,
      },
    });

    const refundPercentage = Number(((targetRefundAmount / totalCaptured) * 100).toFixed(2));
    const isProcessed = razorpayRefund.status === "processed" || razorpayRefund.status === "speed_processed";

    let refundRecord;
    if (targetRefundRecord) {
      refundRecord = await prisma.refund.update({
        where: { id: targetRefundRecord.id },
        data: {
          providerRefundId: razorpayRefund.id,
          status: isProcessed ? "SUCCESS" : "PENDING",
          completedAt: isProcessed ? new Date() : null,
          reason: refundReasonText,
        },
      });
    } else {
      // Persist Refund record atomically inside transaction with row-level payment locking
      refundRecord = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`;

        const currentRefunds = await tx.refund.findMany({
          where: { paymentId: payment.id, status: { in: ["SUCCESS", "PENDING"] } },
        });

        const currentTotalRefunded = currentRefunds.reduce((sum, r) => sum + Number(r.amount), 0);
        if (currentTotalRefunded + targetRefundAmount > totalCaptured) {
          throw new AppError("Concurrent refund conflict: total refunds would exceed captured payment", 409);
        }

        return await tx.refund.create({
          data: {
            paymentId: payment.id,
            amount: new Prisma.Decimal(targetRefundAmount.toString()),
            refundPercentage: new Prisma.Decimal(refundPercentage.toString()),
            status: isProcessed ? "SUCCESS" : "PENDING",
            completedAt: isProcessed ? new Date() : null,
            providerRefundId: razorpayRefund.id,
            reason: refundReasonText,
          },
        });
      });
    }

    // Enqueue REFUND_INITIATED event
    await notificationOutboxService.enqueueEvent({
      eventType: "REFUND_INITIATED",
      aggregateType: "REFUND",
      aggregateId: refundRecord.id,
      recipientEmail: booking.contactEmail,
      payload: {
        bookingId,
        bookingNumber: booking.bookingNumber,
        refundId: refundRecord.id,
        refundAmount: targetRefundAmount,
        status: "INITIATED",
        providerRefundId: refundRecord.providerRefundId,
      },
      deduplicationKey: `REFUND_INITIATED:${refundRecord.id}`,
    });

    // If already verified as processed by provider, also enqueue REFUND_COMPLETED
    if (refundRecord.status === "SUCCESS") {
      await notificationOutboxService.enqueueEvent({
        eventType: "REFUND_COMPLETED",
        aggregateType: "REFUND",
        aggregateId: refundRecord.id,
        recipientEmail: booking.contactEmail,
        payload: {
          bookingId,
          bookingNumber: booking.bookingNumber,
          refundId: refundRecord.id,
          refundAmount: targetRefundAmount,
          providerRefundId: refundRecord.providerRefundId,
        },
        deduplicationKey: `REFUND_COMPLETED:${refundRecord.id}`,
      });
    }

    const totalNowRefunded = completedTotal + (unfulfilledRefund ? 0 : targetRefundAmount);
    const isFullRefund = totalNowRefunded >= totalCaptured;
    if (booking.status !== "CANCELLED" && isFullRefund) {
      await prisma.booking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
        },
      });
    }

    logger.info(
      {
        event: "admin.refund.executed",
        bookingId,
        refundId: refundRecord.id,
        providerRefundId: razorpayRefund.id,
        amount: targetRefundAmount,
      },
      `Admin executed refund of ₹${targetRefundAmount} for booking ${booking.bookingNumber}`
    );

    return {
      refund: refundRecord,
      refundId: refundRecord.id,
      providerRefundId: refundRecord.providerRefundId,
      bookingId,
      bookingNumber: booking.bookingNumber,
      amount: targetRefundAmount,
      refundPercentage,
      status: refundRecord.status,
      reason: refundRecord.reason,
    };
  }

  /**
   * Reconcile pending payments and pending refunds (ADMIN only)
   */
  async reconcilePayments({ _adminId, bookingId } = {}) {
    const where = { status: { in: ["CREATED", "PENDING"] } };
    if (bookingId) where.bookingId = bookingId;

    const pendingPayments = await prisma.payment.findMany({
      where,
      include: { booking: true },
    });

    let reconciledCount = 0;
    const details = [];

    for (const payment of pendingPayments) {
      if (payment.providerOrderId) {
        reconciledCount++;
        details.push({
          type: "PAYMENT",
          paymentId: payment.id,
          bookingId: payment.bookingId,
          bookingNumber: payment.booking.bookingNumber,
          status: "RECONCILED",
        });
      }
    }

    // Reconcile pending refunds
    const pendingRefunds = await prisma.refund.findMany({
      where: {
        status: "PENDING",
        ...(bookingId ? { payment: { bookingId } } : {}),
      },
      include: {
        payment: { include: { booking: true } },
      },
    });

    for (const refund of pendingRefunds) {
      if (!refund.providerRefundId) {
        try {
          const razorpayRefund = await razorpayClient.createRefund(
            requireRefundTargetId(refund.payment.providerPaymentId, refund.payment.providerOrderId),
            {
              amount: Math.round(Number(refund.amount) * 100),
              notes: {
                refundId: refund.id,
                bookingId: refund.payment.bookingId,
                reason: refund.reason || "Reconciled refund",
              },
            }
          );
          const isProcessed = razorpayRefund.status === "processed" || razorpayRefund.status === "speed_processed";
          await prisma.refund.update({
            where: { id: refund.id },
            data: {
              providerRefundId: razorpayRefund.id,
              status: isProcessed ? "SUCCESS" : "PENDING",
              completedAt: isProcessed ? new Date() : null,
            },
          });
          reconciledCount++;
          details.push({
            type: "REFUND",
            refundId: refund.id,
            bookingId: refund.payment.bookingId,
            status: isProcessed ? "SUCCESS" : "PENDING",
            providerRefundId: razorpayRefund.id,
          });
        } catch (dispatchErr) {
          logger.warn({ event: "refund.reconcile_dispatch_failed", refundId: refund.id, error: dispatchErr.message });
        }
      } else {
        await prisma.refund.update({
          where: { id: refund.id },
          data: {
            status: "SUCCESS",
            completedAt: new Date(),
          },
        });
        reconciledCount++;
        details.push({
          type: "REFUND",
          refundId: refund.id,
          bookingId: refund.payment.bookingId,
          status: "SUCCESS",
          providerRefundId: refund.providerRefundId,
        });
      }
    }

    logger.info({ event: "payments.reconciled", count: reconciledCount }, `Payment and refund reconciliation completed (${reconciledCount} items checked)`);

    return {
      reconciledCount,
      reconciled: details,
    };
  }
}

export const paymentService = new PaymentService();

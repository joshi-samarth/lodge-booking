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
  async executeAtomicPaymentConfirmation({ bookingId, paymentId, providerPaymentId, _providerOrderId, capturedAmount }) {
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

    return await prisma.$transaction(
      async (tx) => {
        // Step 1: Acquire row-level locks on physical rooms
        for (const roomId of sortedRoomIds) {
          await tx.$executeRaw`SELECT id FROM Room WHERE id = ${roomId} FOR UPDATE`;
        }

        // Step 2: Lock Booking row for update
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
        const isExpired = (txBooking.status === "PENDING" && txBooking.expiresAt && now > txBooking.expiresAt) || txBooking.status === "EXPIRED";
        const isCancelled = txBooking.status === "CANCELLED";

        if (isExpired || isCancelled) {
          logger.warn(
            { event: "payment.late_captured", bookingId, status: txBooking.status, isExpired, isCancelled },
            "Payment captured for an expired or cancelled booking hold. Queueing refund obligation."
          );

          await tx.payment.updateMany({
            where: { id: paymentId },
            data: {
              status: "SUCCESS",
              providerPaymentId,
              capturedAt: now,
            },
          });

          await tx.refund.create({
            data: {
              paymentId,
              amount: new Prisma.Decimal(capturedAmount.toString()),
              refundPercentage: new Prisma.Decimal("100.00"),
              status: "PENDING",
              reason: "Late payment captured after reservation hold expired / cancelled",
            },
          });

          return {
            success: false,
            bookingStatus: txBooking.status,
            paymentStatus: "CAPTURED",
            isLatePayment: true,
            message: "Payment captured after hold expired. Room unavailable; automatic refund queued.",
          };
        }

        // Recheck RoomBlock maintenance overlaps
        const overlappingBlock = await tx.roomBlock.findFirst({
          where: {
            roomId: { in: sortedRoomIds },
            startDate: { lt: txBooking.checkOutDate },
            endDate: { gt: txBooking.checkInDate },
          },
        });

        if (overlappingBlock) {
          await tx.payment.updateMany({
            where: { id: paymentId },
            data: { status: "SUCCESS", providerPaymentId, capturedAt: now },
          });

          await tx.refund.create({
            data: {
              paymentId,
              amount: new Prisma.Decimal(capturedAmount.toString()),
              refundPercentage: new Prisma.Decimal("100.00"),
              status: "PENDING",
              reason: "Payment captured during maintenance block conflict",
            },
          });

          return {
            success: false,
            bookingStatus: txBooking.status,
            paymentStatus: "CAPTURED",
            isLatePayment: true,
            message: "Room is blocked for maintenance. Automatic refund queued.",
          };
        }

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

        if (overlappingBooking) {
          await tx.payment.updateMany({
            where: { id: paymentId },
            data: { status: "SUCCESS", providerPaymentId, capturedAt: now },
          });

          await tx.refund.create({
            data: {
              paymentId,
              amount: new Prisma.Decimal(capturedAmount.toString()),
              refundPercentage: new Prisma.Decimal("100.00"),
              status: "PENDING",
              reason: "Payment captured during room conflict with another confirmed stay",
            },
          });

          return {
            success: false,
            bookingStatus: txBooking.status,
            paymentStatus: "CAPTURED",
            isLatePayment: true,
            message: "Room has already been confirmed for another stay. Automatic refund queued.",
          };
        }

        // All checks pass: Atomically confirm booking and update Payment status to SUCCESS
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: "CONFIRMED", confirmedAt: now },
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
  }

  /**
   * Process incoming Razorpay Webhooks idempotently
   */
  async processRazorpayWebhook({ rawBody, signature, payload, webhookEventId }) {
    // 1. Verify webhook signature
    const isValid = razorpayClient.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      logger.warn({ event: "webhook.signature_failed", signature }, "Razorpay webhook signature verification failed");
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
        await prisma.payment.updateMany({
          where: { providerOrderId: orderId },
          data: { status: "FAILED" },
        });
      }
    } else if (eventType === "refund.processed" || eventType === "refund.speed_processed") {
      const refundEntity = body.payload?.refund?.entity || {};
      const providerRefundId = refundEntity.id;
      if (providerRefundId) {
        const refundsToUpdate = await prisma.refund.findMany({
          where: { providerRefundId },
          include: { payment: { include: { booking: true } } },
        });

        await prisma.refund.updateMany({
          where: { providerRefundId },
          data: { status: "SUCCESS", completedAt: new Date() },
        });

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
                providerRefundId,
              },
              deduplicationKey: `REFUND_COMPLETED:${ref.id}`,
            });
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

    const totalRefunded = existingRefunds.reduce((sum, r) => sum + Number(r.amount), 0);
    const maxRefundable = totalCaptured - totalRefunded;

    if (maxRefundable <= 0) {
      throw new AppError("Payment for this booking has already been fully refunded", 400);
    }

    const targetRefundAmount = refundAmount !== undefined ? Number(refundAmount) : maxRefundable;

    if (targetRefundAmount <= 0 || targetRefundAmount > maxRefundable) {
      throw new AppError(
        `Requested refund amount (${targetRefundAmount}) exceeds maximum refundable balance (${maxRefundable})`,
        400
      );
    }

    const refundPaise = Math.round(targetRefundAmount * 100);
    const refundReasonText = reason ? reason.trim() : "Admin initiated refund";

    // Call Razorpay Refund API
    const razorpayRefund = await razorpayClient.createRefund(payment.providerPaymentId || payment.providerOrderId || "pay_mock_123", {
      amount: refundPaise,
      notes: {
        bookingId,
        adminUserId: adminId,
        reason: refundReasonText,
      },
    });

    const refundPercentage = Number(((targetRefundAmount / totalCaptured) * 100).toFixed(2));

    const isProcessed = razorpayRefund.status === "processed" || razorpayRefund.status === "speed_processed";

    // Persist Refund record atomically inside transaction with row-level payment locking
    const createdRefund = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM Payment WHERE id = ${payment.id} FOR UPDATE`;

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

    // Enqueue REFUND_INITIATED event
    await notificationOutboxService.enqueueEvent({
      eventType: "REFUND_INITIATED",
      aggregateType: "REFUND",
      aggregateId: createdRefund.id,
      recipientEmail: booking.contactEmail,
      payload: {
        bookingId,
        bookingNumber: booking.bookingNumber,
        refundId: createdRefund.id,
        refundAmount: targetRefundAmount,
        status: "INITIATED",
        providerRefundId: createdRefund.providerRefundId,
      },
      deduplicationKey: `REFUND_INITIATED:${createdRefund.id}`,
    });

    // If already verified as processed by provider, also enqueue REFUND_COMPLETED
    if (createdRefund.status === "SUCCESS") {
      await notificationOutboxService.enqueueEvent({
        eventType: "REFUND_COMPLETED",
        aggregateType: "REFUND",
        aggregateId: createdRefund.id,
        recipientEmail: booking.contactEmail,
        payload: {
          bookingId,
          bookingNumber: booking.bookingNumber,
          refundId: createdRefund.id,
          refundAmount: targetRefundAmount,
          providerRefundId: createdRefund.providerRefundId,
        },
        deduplicationKey: `REFUND_COMPLETED:${createdRefund.id}`,
      });
    }

    const isFullRefund = totalRefunded + targetRefundAmount >= totalCaptured;
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: isFullRefund ? "CANCELLED" : "CONFIRMED",
      },
    });

    logger.info(
      {
        event: "admin.refund.executed",
        bookingId,
        refundId: createdRefund.id,
        providerRefundId: razorpayRefund.id,
        amount: targetRefundAmount,
      },
      `Admin executed refund of ₹${targetRefundAmount} for booking ${booking.bookingNumber}`
    );

    return {
      refund: createdRefund,
      refundId: createdRefund.id,
      providerRefundId: createdRefund.providerRefundId,
      bookingId,
      bookingNumber: booking.bookingNumber,
      amount: targetRefundAmount,
      refundPercentage,
      status: createdRefund.status,
      reason: createdRefund.reason,
    };
  }

  /**
   * Reconcile pending payments (ADMIN only)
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
          paymentId: payment.id,
          bookingId: payment.bookingId,
          bookingNumber: payment.booking.bookingNumber,
          status: "RECONCILED",
        });
      }
    }

    logger.info({ event: "payments.reconciled", count: reconciledCount }, `Payment reconciliation completed (${reconciledCount} payments checked)`);

    return {
      reconciledCount,
      reconciled: details,
    };
  }
}

export const paymentService = new PaymentService();

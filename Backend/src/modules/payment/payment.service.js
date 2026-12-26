import { refundLimits } from "./refundSummary.js";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { config } from "../../config/index.js";
import { AppError } from "../../utils/appError.js";
import { isUuid } from "../../utils/validators.js";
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
   * Mock response used ONLY in mock mode (isDummy(): tests, or development without keys). Never in real mode.
   */
  mockPayment(paymentId) {
    return {
      id: paymentId,
      entity: "payment",
      amount: 350000,
      currency: "INR",
      status: "captured",
      order_id: "order_mock",
    };
  }

  mockRefund(paymentId, amount, notes = {}) {
    return {
      id: `rfnd_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      entity: "refund",
      amount,
      currency: "INR",
      payment_id: paymentId,
      notes,
      status: "processed",
      created_at: Math.floor(Date.now() / 1000),
    };
  }

  /**
   * Calls the Razorpay REST API. Any non-2xx answer is an error: with the real gateway a rejected request must
   * never be turned into a made-up success (it used to be for HTTP 400/404, which recorded rejected refunds as paid).
   */
  async request(method, path, body, failureMessage, networkMessage, extraHeaders = {}) {
    let response;
    try {
      response = await fetch(`https://api.razorpay.com/v1${path}`, {
        method,
        headers: {
          Authorization: this.getAuthHeader(),
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...extraHeaders,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch (err) {
      logger.error({ event: "razorpay.network_error", path, error: err.message }, "Razorpay API network error");
      // No answer: the request may or may not have been carried out (ambiguous)
      const networkError = new AppError(networkMessage, 502);
      networkError.gatewayStatus = null;
      throw networkError;
    }

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      logger.error(
        { event: "razorpay.request_failed", path, status: response.status, code: data?.error?.code },
        failureMessage
      );
      const status = response.status >= 500 ? 502 : 400;
      const gatewayError = new AppError(`${failureMessage}: ${data?.error?.description || "Unknown error"}`, status);
      gatewayError.gatewayStatus = response.status; // lets callers tell a definitive rejection from a retryable one
      throw gatewayError;
    }
    return data;
  }

  /**
   * Fetch payment details from Razorpay REST API
   * @param {string} paymentId
   */
  async fetchPayment(paymentId) {
    if (this.isDummy()) {
      return this.mockPayment(paymentId);
    }
    if (!paymentId) {
      throw new AppError("Razorpay payment verification failed: missing payment id", 400);
    }
    return this.request(
      "GET",
      `/payments/${encodeURIComponent(paymentId)}`,
      null,
      "Razorpay payment verification failed",
      "Failed to verify payment status with Razorpay"
    );
  }

  /**
   * Create Razorpay Refund
   * @param {string} paymentId - Razorpay PAYMENT id (pay_...). An order id is not a valid refund target.
   * @param {Object} params - { amount (paise), notes, idempotencyKey }
   *   idempotencyKey is sent as X-Refund-Idempotency: Razorpay then never creates a second refund for a retried
   *   request with the same key (the request body must be identical on every retry).
   */
  async createRefund(paymentId, { amount, notes = {}, idempotencyKey } = {}) {
    if (this.isDummy()) {
      const mock = this.mockRefund(paymentId, amount, notes);
      logger.info({ event: "razorpay.refund.mock_created", mockRefundId: mock.id, paymentId, amount }, "Created mock Razorpay refund");
      return mock;
    }
    if (!paymentId || !paymentId.startsWith("pay_")) {
      throw new AppError("Razorpay refund creation failed: a captured payment id (pay_...) is required", 400);
    }
    return this.request(
      "POST",
      `/payments/${encodeURIComponent(paymentId)}/refund`,
      { amount, notes },
      "Razorpay refund creation failed",
      "Failed to communicate with Razorpay payment gateway",
      idempotencyKey ? { "X-Refund-Idempotency": idempotencyKey } : {}
    );
  }

  /**
   * Finds a refund already created on Razorpay for one of OUR refund records (matched by notes.refundId).
   * Second safety net for late retries: Razorpay does not document how long an idempotency key stays valid.
   * @param {string} paymentId - Razorpay payment id (pay_...)
   * @param {string} internalRefundId - our Refund.id
   * @returns {Promise<Object|null>}
   */
  async findRefundByNote(paymentId, internalRefundId) {
    if (this.isDummy()) {
      return null; // the mock gateway keeps no history
    }
    if (!paymentId || !paymentId.startsWith("pay_")) {
      return null;
    }
    const list = await this.request(
      "GET",
      `/payments/${encodeURIComponent(paymentId)}/refunds?count=100`,
      null,
      "Razorpay refund lookup failed",
      "Failed to communicate with Razorpay payment gateway"
    );
    return (list?.items || []).find((r) => r?.notes?.refundId === internalRefundId) || null;
  }

  /**
   * Capture an authorized payment (real gateway only; a capture is idempotent on Razorpay's side for the same amount).
   * @param {string} paymentId
   * @param {number} amountPaise
   */
  async capturePayment(paymentId, amountPaise) {
    if (this.isDummy()) {
      return { ...this.mockPayment(paymentId), amount: amountPaise, status: "captured" };
    }
    return this.request(
      "POST",
      `/payments/${encodeURIComponent(paymentId)}/capture`,
      { amount: amountPaise, currency: "INR" },
      "Razorpay payment capture failed",
      "Failed to communicate with Razorpay payment gateway"
    );
  }

  /**
   * Fetch a refund's current status from Razorpay (used by reconciliation).
   * @param {string} refundId - Razorpay refund id (rfnd_...)
   * @returns {Promise<{ id: string, status: "pending"|"processed"|"failed"|string }>}
   */
  async fetchRefund(refundId) {
    if (this.isDummy()) {
      return { id: refundId, entity: "refund", status: "processed" };
    }
    if (!refundId) {
      throw new AppError("Razorpay refund lookup failed: missing refund id", 400);
    }
    return this.request(
      "GET",
      `/refunds/${encodeURIComponent(refundId)}`,
      null,
      "Razorpay refund lookup failed",
      "Failed to communicate with Razorpay payment gateway"
    );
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
export function requireRefundTargetId(providerPaymentId, providerOrderId) {
  // Razorpay refunds a PAYMENT (pay_...). An order id (order_...) is never a valid refund target, so it is only
  // tolerated by the mock gateway used in tests.
  if (providerPaymentId) return providerPaymentId;
  if (razorpayClient.isDummy()) return providerOrderId || "pay_mock_123";
  throw new AppError("This payment has no captured payment reference, so it cannot be refunded automatically", 400);
}

/**
 * Refund statuses that hold part of the captured amount. RefundStatus has no PROCESSING value: PENDING covers both
 * "reserved, not yet sent" and "sent, waiting for Razorpay". Only a confirmed failure (FAILED) frees the amount.
 */
export const RESERVING_REFUND_STATUSES = ["PENDING", "SUCCESS"];

/**
 * True when Razorpay definitively refused the refund (so nothing was refunded and the reservation can be released).
 * Network errors, timeouts, 5xx, 409 ("same idempotency key still in progress") and 429 are AMBIGUOUS: the refund
 * may exist, so the record stays PENDING and is retried with the same idempotency key.
 */
export function isDefinitiveRefundRejection(err) {
  if (err?.refundDefinitive === true) return true;
  const status = err?.gatewayStatus;
  return typeof status === "number" && status >= 400 && status < 500 && status !== 409 && status !== 429;
}

function toPaise(amount) {
  return Math.round(Number(amount) * 100);
}

export class PaymentService {
  /**
   * Reserves a refund amount against a captured payment. MUST be called inside a transaction (tx): it locks the
   * Payment row, re-reads every reserving refund and inserts the PENDING refund in the same transaction, so two
   * concurrent requests can never both pass the balance check. Invariant: sum(PENDING + SUCCESS refunds) <= captured.
   *
   * @param {import("@prisma/client").Prisma.TransactionClient} tx
   * @param {{ paymentId: string, amount: number, reason: string, refundPercentage?: number, capToAvailable?: boolean }} params
   *   capToAvailable: true reserves min(amount, available) (policy refunds); false rejects anything above available.
   * @returns {Promise<{ refund: Object|null, available: number, capturedAmount: number }>}
   */
  async reserveRefund(tx, { paymentId, amount, reason, refundPercentage, requiresApproval = false, capToAvailable = false }) {
    await tx.$executeRaw`SELECT id FROM "Payment" WHERE id = ${paymentId}::uuid FOR UPDATE`;
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: { refunds: { where: { status: { in: RESERVING_REFUND_STATUSES } }, select: { amount: true } } },
    });
    if (!payment) {
      throw new AppError("Payment not found", 404);
    }
    if (payment.status !== "SUCCESS") {
      throw new AppError("Only a captured payment can be refunded", 400);
    }

    const capturedPaise = toPaise(payment.amount);
    const reservedPaise = payment.refunds.reduce((sum, r) => sum + toPaise(r.amount), 0);
    const availablePaise = Math.max(0, capturedPaise - reservedPaise);
    const requestedPaise = toPaise(amount);

    let reservePaise = requestedPaise;
    if (capToAvailable) {
      reservePaise = Math.min(requestedPaise, availablePaise);
    } else if (requestedPaise > availablePaise) {
      throw new AppError(
        availablePaise === 0
          ? "Payment for this booking has already been fully refunded"
          : `Refund amount exceeds maximum refundable amount of ₹${availablePaise / 100}`,
        400
      );
    }

    if (reservePaise <= 0) {
      return { refund: null, available: availablePaise / 100, capturedAmount: capturedPaise / 100 };
    }

    const percentage =
      refundPercentage !== undefined ? refundPercentage : Number(((reservePaise / capturedPaise) * 100).toFixed(2));
    const refund = await tx.refund.create({
      data: {
        paymentId,
        amount: new Prisma.Decimal((reservePaise / 100).toFixed(2)),
        refundPercentage: new Prisma.Decimal(Number(percentage).toFixed(2)),
        status: "PENDING",
        requiresApproval,
        reason,
      },
    });
    return { refund, available: (availablePaise - reservePaise) / 100, capturedAmount: capturedPaise / 100 };
  }

  /**
   * Sends a reserved (PENDING) refund to Razorpay. Call it only AFTER the reservation transaction has committed.
   *
   * Idempotent and safe to retry (reconcile, admin retry, concurrent callers):
   *  - X-Refund-Idempotency = our Refund.id, with an identical body on every attempt -> Razorpay creates at most one
   *    refund per record;
   *  - before sending, Razorpay is asked whether a refund with notes.refundId = our id already exists (covers a
   *    "refunded at Razorpay but our database write failed" crash, and keys that may have expired);
   *  - the database write is guarded (still PENDING, no providerRefundId), so concurrent callers converge.
   * Outcomes: a definitive rejection marks the record FAILED (releases the reservation) and rethrows; an ambiguous
   * failure (timeout, 5xx, 409, 429) leaves it PENDING and rethrows, to be retried later with the same key.
   *
   * @param {string} refundId - our Refund.id
   * @returns {Promise<{ refund: Object, outcome: "SENT"|"LINKED_EXISTING"|"ALREADY_DISPATCHED", gatewayRefund?: Object }>}
   */
  async dispatchRefund(refundId) {
    const refund = await prisma.refund.findUnique({
      where: { id: refundId },
      include: {
        payment: { select: { id: true, bookingId: true, providerPaymentId: true, providerOrderId: true, method: true } },
      },
    });
    if (!refund) {
      throw new AppError("Refund not found", 404);
    }
    if (refund.status !== "PENDING" || refund.providerRefundId) {
      return { refund, outcome: "ALREADY_DISPATCHED" };
    }
    if (refund.requiresApproval && !refund.approvedAt) {
      return { refund, outcome: "AWAITING_APPROVAL" };
    }
    // Cash / UPI / card / bank payments taken at the front desk never went through Razorpay, so there is nothing to
    // send. The refund stays PENDING until an admin settles it by hand (processAdminRefund).
    if (refund.payment.method !== "RAZORPAY") {
      return { refund, outcome: "MANUAL_SETTLEMENT_REQUIRED" };
    }

    let gatewayRefund;
    let outcome = "SENT";
    try {
      let target;
      try {
        target = requireRefundTargetId(refund.payment.providerPaymentId, refund.payment.providerOrderId);
      } catch (targetErr) {
        targetErr.refundDefinitive = true; // nothing to refund against: a permanent problem
        throw targetErr;
      }

      gatewayRefund = await razorpayClient.findRefundByNote(target, refund.id);
      if (gatewayRefund) {
        outcome = "LINKED_EXISTING";
      } else {
        gatewayRefund = await razorpayClient.createRefund(target, {
          amount: toPaise(refund.amount),
          // Fixed content: a retry must send exactly the same body for the idempotency key to apply
          notes: { refundId: refund.id, bookingId: refund.payment.bookingId },
          idempotencyKey: refund.id,
        });
      }
    } catch (err) {
      if (isDefinitiveRefundRejection(err)) {
        await prisma.refund.updateMany({
          where: { id: refund.id, status: "PENDING", providerRefundId: null },
          data: { status: "FAILED" },
        });
        logger.error(
          { event: "refund.dispatch_rejected", refundId: refund.id, gatewayStatus: err.gatewayStatus ?? null, error: err.message },
          "Razorpay rejected the refund; reservation released (status FAILED)"
        );
      } else {
        logger.warn(
          { event: "refund.dispatch_ambiguous", refundId: refund.id, gatewayStatus: err.gatewayStatus ?? null, error: err.message },
          "Refund outcome unknown; kept PENDING and will be retried with the same idempotency key"
        );
      }
      throw err;
    }

    const gatewayStatus = String(gatewayRefund?.status || "").toLowerCase();
    const status =
      gatewayStatus === "processed" || gatewayStatus === "speed_processed"
        ? "SUCCESS"
        : gatewayStatus === "failed"
        ? "FAILED"
        : "PENDING";

    await prisma.refund.updateMany({
      where: { id: refund.id, status: "PENDING", providerRefundId: null },
      data: {
        providerRefundId: gatewayRefund.id,
        status,
        completedAt: status === "SUCCESS" ? new Date() : null,
      },
    });

    const saved = await prisma.refund.findUnique({ where: { id: refund.id } });
    logger.info(
      { event: "refund.dispatched", refundId: refund.id, providerRefundId: saved?.providerRefundId, status: saved?.status, outcome },
      "Refund dispatched to Razorpay"
    );
    return { refund: saved, outcome, gatewayRefund };
  }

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
      let fetchedPayment = await razorpayClient.fetchPayment(razorpayPaymentId);
      const expectedAmountPaise = Math.round(Number(payment.amount) * 100);

      // Real gateway: every field must match exactly (no placeholder values are accepted any more)
      if (fetchedPayment.order_id !== razorpayOrderId) {
        throw new AppError("Razorpay payment does not match the expected order ID", 400);
      }

      if (Number(fetchedPayment.amount) !== expectedAmountPaise) {
        throw new AppError("Razorpay payment amount does not match booking amount", 400);
      }

      if (fetchedPayment.currency !== "INR") {
        throw new AppError("Razorpay payment currency must be INR", 400);
      }

      // An "authorized" payment is not money received yet (Razorpay refunds uncaptured payments automatically).
      // Capture it explicitly, and only confirm the booking once Razorpay reports it captured.
      if (fetchedPayment.status === "authorized") {
        fetchedPayment = await razorpayClient.capturePayment(razorpayPaymentId, expectedAmountPaise);
      }

      if (fetchedPayment.status !== "captured") {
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

        // Step 3: Lock this Payment row. /payments/verify and the Razorpay webhook can process the same payment at
        // the same moment; the second one waits here and then sees what the first one recorded.
        await tx.$executeRaw`SELECT id FROM "Payment" WHERE id = ${paymentId}::uuid FOR UPDATE`;
        const txPayment = await tx.payment.findUnique({
          where: { id: paymentId },
          include: { refunds: true },
        });
        if (!txPayment || txPayment.bookingId !== bookingId) {
          throw new AppError("Payment not found for this booking", 404);
        }
        // A refund obligation already exists for this payment (anything not FAILED): never create a second one
        const existingRefund = txPayment.refunds.find((r) => r.status !== "FAILED") || null;

        // Booking already paid (confirmed or stayed)
        if (txBooking.status === "CONFIRMED" || txBooking.status === "COMPLETED") {
          // Was it paid by a DIFFERENT captured payment? Then this one is a duplicate charge (e.g. a second order
          // paid from an old tab) and must be refunded, not silently kept.
          const otherCaptured = await tx.payment.findFirst({
            where: { bookingId, id: { not: paymentId }, status: "SUCCESS" },
            select: { id: true },
          });

          await tx.payment.updateMany({
            where: { id: paymentId },
            data: {
              status: "SUCCESS",
              providerPaymentId,
              capturedAt: txPayment.capturedAt || now,
            },
          });

          if (otherCaptured) {
            let refundCreatedId = null;
            if (!existingRefund) {
              const { refund: duplicateRefund } = await this.reserveRefund(tx, {
                paymentId,
                amount: capturedAmount,
                refundPercentage: 100,
                reason: "Duplicate payment for an already confirmed booking",
                capToAvailable: true,
              });
              refundCreatedId = duplicateRefund ? duplicateRefund.id : null;
              logger.warn(
                { event: "payment.duplicate_capture", bookingId, paymentId, otherPaymentId: otherCaptured.id },
                "Second captured payment on a confirmed booking; full refund queued"
              );
            }
            return {
              success: true,
              bookingStatus: txBooking.status,
              paymentStatus: "SUCCESS",
              duplicatePayment: true,
              refundCreatedId,
              existingRefundId: existingRefund ? existingRefund.id : null,
              message: "Booking was already paid. This duplicate payment will be refunded in full.",
            };
          }

          return {
            success: true,
            bookingStatus: txBooking.status,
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
              capturedAt: txPayment.capturedAt || now,
            },
          });

          // Idempotent: a repeat (verify + webhook, or a retry) reuses the refund obligation created the first
          // time, so the guest is refunded once, and the gateway refund is requested once.
          if (existingRefund) {
            return {
              success: false,
              bookingStatus: txBooking.status,
              paymentStatus: "SUCCESS",
              isLatePayment,
              inventoryUnavailable: true,
              refundCreatedId: null,
              existingRefundId: existingRefund.id,
              message: `${existingRefund.reason || reason}. Refund already queued.`,
            };
          }

          const { refund: createdRefund } = await this.reserveRefund(tx, {
            paymentId,
            amount: capturedAmount,
            refundPercentage: 100,
            reason,
            capToAvailable: true,
          });

          return {
            success: false,
            bookingStatus: txBooking.status,
            paymentStatus: "SUCCESS",
            isLatePayment,
            inventoryUnavailable: true,
            refundCreatedId: createdRefund ? createdRefund.id : null,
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

    // The refund was reserved inside the committed transaction; send it now (idempotent, see dispatchRefund)
    if (confirmationResult?.refundCreatedId) {
      try {
        await this.dispatchRefund(confirmationResult.refundCreatedId);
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
   * Record a failed payment attempt. The hold and the open order are kept so the guest can retry.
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

    // A captured (SUCCESS) or settled payment is never touched.
    if (!["CREATED", "PENDING"].includes(payment.status)) {
      return {
        success: false,
        released: false,
        message: `Payment is already ${String(payment.status).toLowerCase()} and cannot be marked as failed`,
      };
    }

    // A failed ATTEMPT is not a failed booking. Razorpay keeps the order open after a declined card or a wrong
    // OTP and lets the guest retry on the same order (the checkout says "your rooms are still held"), and the
    // payment.failed webhook fires once per attempt. Cancelling the hold here meant the retry was charged and
    // then refunded as a "late payment". So the hold and the open payment are left as they are: the hold is
    // released by its own expiry (expiresAt + hold expiration worker), and an expired hold still can never be
    // confirmed (see _executeAtomicPaymentConfirmation).
    logger.info(
      {
        event: "payment.attempt_failed",
        bookingId: payment.bookingId,
        providerOrderId,
        errorDescription: errorDescription || null,
        source: actor ? "client" : "webhook",
      },
      `Payment attempt failed for booking ${payment.booking.bookingNumber}; hold kept until it expires so the guest can retry`
    );

    const holdActive =
      payment.booking.status === "PENDING" &&
      (!payment.booking.expiresAt || payment.booking.expiresAt > new Date());

    return {
      success: true,
      released: false,
      retryable: holdActive,
      expiresAt: payment.booking.expiresAt ? payment.booking.expiresAt.toISOString() : null,
    };
  }

  /**
   * Links a Razorpay refund event to our PENDING refund record that has no Razorpay id yet, and sets its status.
   * Match order: notes.refundId (exact, set on every refund we send); otherwise, only if exactly ONE unlinked PENDING
   * refund of that payment has the same amount. Ambiguous events change nothing (reconcile settles them).
   * The update is guarded (still PENDING, still unlinked), so webhook replays are harmless.
   * @returns {Promise<Object|null>} the refund (with payment.booking) that was updated, or null
   */
  async linkUnmatchedRefund(refundEntity, newStatus) {
    const providerRefundId = refundEntity?.id || null;
    let candidate = null;

    const noteRefundId = refundEntity?.notes?.refundId;
    if (noteRefundId && isUuid(noteRefundId)) {
      candidate = await prisma.refund.findFirst({
        where: { id: noteRefundId, status: "PENDING", providerRefundId: null, OR: [{ requiresApproval: false }, { approvedAt: { not: null } }] },
        include: { payment: { include: { booking: true } } },
      });
    }

    if (!candidate && refundEntity?.payment_id && Number.isFinite(Number(refundEntity.amount))) {
      const unlinked = await prisma.refund.findMany({
        where: { status: "PENDING", providerRefundId: null, OR: [{ requiresApproval: false }, { approvedAt: { not: null } }], payment: { providerPaymentId: refundEntity.payment_id } },
        include: { payment: { include: { booking: true } } },
      });
      const sameAmount = unlinked.filter((r) => toPaise(r.amount) === Number(refundEntity.amount));
      if (sameAmount.length === 1) candidate = sameAmount[0];
      else if (unlinked.length > 0) {
        logger.warn(
          { event: "webhook.refund.unmatched", providerRefundId, candidates: unlinked.length },
          "Refund webhook could not be matched to exactly one record; left for reconcile"
        );
      }
    }

    if (!candidate) return null;

    const updated = await prisma.refund.updateMany({
      where: { id: candidate.id, status: "PENDING", providerRefundId: null },
      data: {
        ...(providerRefundId ? { providerRefundId } : {}),
        status: newStatus,
        completedAt: newStatus === "SUCCESS" ? new Date() : null,
      },
    });
    return updated.count > 0 ? candidate : null;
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

      // Not linked yet (e.g. Razorpay refunded but our database write after the call failed): match the refund to
      // OUR record. notes.refundId is set on every refund we send, so it is the exact match.
      if (refundsToUpdate.length === 0) {
        const linked = await this.linkUnmatchedRefund(refundEntity, "SUCCESS");
        if (linked) refundsToUpdate = [linked];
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
            // Only refunds Razorpay knows about (sent, with a Razorpay id). A reservation that was never sent must
            // not be reported as paid out; it is settled by dispatch/reconcile instead.
            refunds: { where: { status: "PENDING", providerRefundId: { not: null } } },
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
        let refundsToUpdate = await prisma.refund.findMany({
          where: { providerRefundId },
          include: { payment: { include: { booking: true } } },
        });

        // A confirmed failure releases the reservation (FAILED is not counted as reserved)
        await prisma.refund.updateMany({
          where: { providerRefundId, status: "PENDING" },
          data: { status: "FAILED" },
        });

        if (refundsToUpdate.length === 0) {
          const linked = await this.linkUnmatchedRefund(refundEntity, "FAILED");
          if (linked) refundsToUpdate = [linked];
        }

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
   *
   * Reserve -> commit -> send:
   *  1. One transaction holding the Payment row lock picks the target: an existing reserved-but-unsent refund
   *     (amount fixed by the backend), or a new PENDING reservation after the balance check. The check and the
   *     reservation happen under the same lock, so concurrent requests cannot over-refund.
   *  2. After commit, dispatchRefund sends it with X-Refund-Idempotency = refund id. A retry of this endpoint reuses
   *     the same record and key, so Razorpay never refunds twice.
   *  3. A definitive rejection marks the reservation FAILED (amount released) and returns the error; an ambiguous
   *     failure (timeout/5xx) keeps it PENDING for a retry or reconcile and returns 502.
   */
  async processAdminRefund({ adminId, bookingId, refundAmount, reason, discretionary = false, payoutReference }) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        payments: { where: { status: "SUCCESS" }, orderBy: { capturedAt: "asc" } },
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

    if (refundAmount !== undefined && refundAmount !== null && Number(refundAmount) <= 0) {
      throw new AppError("Refund amount must be greater than zero", 400);
    }

    if (discretionary && (!reason?.trim() || !refundAmount)) {
      throw new AppError("An additional refund needs an explicit amount and reason", 400);
    }
    if (payment.method !== "RAZORPAY" && !payoutReference?.trim()) {
      throw new AppError("Record a payout reference or receipt before settling", 400);
    }
    const refundReasonText = reason ? reason.trim() : "Admin initiated refund";
    const totalCaptured = Number(payment.amount);

    // Step 1: choose or reserve the refund under the Payment row lock (single transaction)
    const reservation = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM "Payment" WHERE id = ${payment.id}::uuid FOR UPDATE`;

      const current = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
      if (current.status !== booking.status) {
        throw new AppError("Booking status changed. Refresh before issuing a refund.", 409);
      }
      const refunds = await tx.refund.findMany({
        where: { paymentId: payment.id }, orderBy: { createdAt: "asc" },
      });
      const limits = refundLimits(current, { ...payment, refunds });
      if (discretionary && (!limits.additionalRefundLimit || toPaise(refundAmount) > toPaise(limits.additionalRefundLimit))) {
        throw new AppError("Additional refund exceeds the available balance", 400);
      }
      const unsent = refunds.find(r => r.status === "PENDING" && !r.providerRefundId);

      if (unsent) {
        // Fulfil an existing obligation (admin cancellation, or a send that failed ambiguously). Not editable.
        if (refundAmount !== undefined && refundAmount !== null && toPaise(refundAmount) !== toPaise(unsent.amount)) {
          throw new AppError("Refund amounts are non-editable and strictly calculated by backend", 400);
        }
        await tx.refund.update({
          where: { id: unsent.id },
          data: { approvedAt: unsent.approvedAt || new Date(), processedById: adminId,
            ...(reason ? { reason: refundReasonText } : {}) },
        });
        return { refundId: unsent.id, amount: Number(unsent.amount), reusedExisting: true };
      }

      // Ordinary pre-stay refund restriction
      if (
        current.status === "COMPLETED" ||
        current.stayStatus === "CHECKED_IN" ||
        current.stayStatus === "CHECKED_OUT"
      ) {
        throw new AppError("Cannot initiate ordinary cancellation refund for checked-in or completed stays", 400);
      }

      const amount = refundAmount ?? limits.refundableAmount;
      if (current.status === "CANCELLED" && !discretionary && toPaise(amount) !== toPaise(limits.refundableAmount)) {
        throw new AppError("Refund must match the outstanding cancellation entitlement", 400);
      }
      if (amount <= 0) throw new AppError("Payment for this booking has already been fully refunded", 400);

      const { refund } = await this.reserveRefund(tx, {
        paymentId: payment.id,
        amount: Number(amount),
        reason: refundReasonText,
      });
      await tx.refund.update({ where: { id: refund.id }, data: { approvedAt: new Date(), processedById: adminId } });
      return { refundId: refund.id, amount: Number(refund.amount), reusedExisting: false };
    });

    // Step 2: send to Razorpay only after the reservation is committed. An offline (front-desk) payment is refunded
    // by hand: the admin confirms the money was handed back, which settles the reservation directly.
    let refundRecord;
    if (payment.method === "RAZORPAY") {
      ({ refund: refundRecord } = await this.dispatchRefund(reservation.refundId));
    } else {
      const settled = await prisma.refund.updateMany({
        where: { id: reservation.refundId, status: "PENDING" },
        data: { status: "SUCCESS", completedAt: new Date(), processedById: adminId || null, payoutReference: payoutReference.trim() },
      });
      if (!settled.count) throw new AppError("This payout has already been recorded. Refresh the booking.", 409);
      refundRecord = await prisma.refund.findUnique({ where: { id: reservation.refundId } });
      logger.info(
        { event: "refund.offline_settled", refundId: refundRecord.id, method: payment.method, adminId },
        `Offline ${payment.method} refund settled manually by admin`
      );
    }

    const targetRefundAmount = reservation.amount;
    const refundPercentage = Number(((targetRefundAmount / totalCaptured) * 100).toFixed(2));

    if (payment.method === "RAZORPAY") {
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
    }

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
          manualPayout: payment.method !== "RAZORPAY",
          providerRefundId: refundRecord.providerRefundId,
        },
        deduplicationKey: `REFUND_COMPLETED:${refundRecord.id}`,
      });
    }

    // A booking whose payment is now fully committed to refunds is cancelled (unchanged behaviour)
    const committed = await prisma.refund.aggregate({
      where: { paymentId: payment.id, status: { in: RESERVING_REFUND_STATUSES } },
      _sum: { amount: true },
    });
    if (booking.status !== "CANCELLED" && toPaise(committed._sum.amount || 0) >= toPaise(totalCaptured)) {
      await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "CANCELLED" },
      });
    }

    logger.info(
      {
        event: "admin.refund.executed",
        adminId,
        bookingId,
        refundId: refundRecord.id,
        providerRefundId: refundRecord.providerRefundId,
        amount: targetRefundAmount,
        reusedExisting: reservation.reusedExisting,
      },
      `Admin executed refund of ₹${targetRefundAmount} for booking ${booking.bookingNumber}`
    );

    return {
      refund: refundRecord,
      refundId: refundRecord.id,
      settlement: payment.method === "RAZORPAY" ? "GATEWAY" : "MANUAL",
      paymentMethod: payment.method,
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
  async reconcilePayments({ _adminId, bookingId, lookupOnly = false } = {}) {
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
    // Offline (front-desk) refunds are settled by hand and are never reconciled with Razorpay
    const pendingRefunds = await prisma.refund.findMany({
      where: {
        status: "PENDING",
        OR: [{ requiresApproval: false }, { approvedAt: { not: null } }],
        ...(lookupOnly ? { providerRefundId: { not: null } } : {}),
        payment: { method: "RAZORPAY", ...(bookingId ? { bookingId } : {}) },
      },
      include: {
        payment: { include: { booking: true } },
      },
    });

    for (const refund of pendingRefunds) {
      if (!refund.providerRefundId) {
        // Reserved but never confirmed as sent: dispatchRefund first asks Razorpay whether a refund for this record
        // already exists (by notes.refundId) and otherwise sends it with the same idempotency key, so a refund that
        // went through before a crash is linked, never sent twice.
        try {
          const { refund: sent, outcome } = await this.dispatchRefund(refund.id);
          reconciledCount++;
          details.push({
            type: "REFUND",
            refundId: refund.id,
            bookingId: refund.payment.bookingId,
            status: sent.status,
            providerRefundId: sent.providerRefundId,
            outcome,
          });
        } catch (dispatchErr) {
          logger.warn({ event: "refund.reconcile_dispatch_failed", refundId: refund.id, error: dispatchErr.message });
          details.push({
            type: "REFUND",
            refundId: refund.id,
            bookingId: refund.payment.bookingId,
            status: isDefinitiveRefundRejection(dispatchErr) ? "FAILED" : "PENDING",
            error: dispatchErr.message,
          });
        }
      } else {
        // Ask Razorpay. Only a refund the gateway reports as processed becomes SUCCESS; "failed" becomes FAILED;
        // "pending" or any unknown status leaves it PENDING. A lookup error changes nothing.
        let gatewayStatus;
        try {
          const gatewayRefund = await razorpayClient.fetchRefund(refund.providerRefundId);
          gatewayStatus = String(gatewayRefund?.status || "").toLowerCase();
        } catch (lookupErr) {
          logger.warn(
            { event: "refund.reconcile_lookup_failed", refundId: refund.id, error: lookupErr.message },
            "Could not read refund status from Razorpay; left unchanged"
          );
          details.push({
            type: "REFUND",
            refundId: refund.id,
            bookingId: refund.payment.bookingId,
            status: "PENDING",
            gatewayStatus: "UNKNOWN",
            providerRefundId: refund.providerRefundId,
          });
          continue;
        }

        let newStatus = "PENDING";
        if (gatewayStatus === "processed" || gatewayStatus === "speed_processed") newStatus = "SUCCESS";
        else if (gatewayStatus === "failed") newStatus = "FAILED";

        if (newStatus !== "PENDING") {
          // Status guard in the WHERE: a webhook that already settled this refund is not overwritten
          const updated = await prisma.refund.updateMany({
            where: { id: refund.id, status: "PENDING" },
            data: {
              status: newStatus,
              completedAt: newStatus === "SUCCESS" ? new Date() : null,
            },
          });
          if (updated.count > 0) {
            reconciledCount++;
            const contactEmail = refund.payment.booking?.contactEmail;
            if (contactEmail) {
              const eventType = newStatus === "SUCCESS" ? "REFUND_COMPLETED" : "REFUND_FAILED";
              await notificationOutboxService.enqueueEvent({
                eventType,
                aggregateType: "REFUND",
                aggregateId: refund.id,
                recipientEmail: contactEmail,
                payload: {
                  bookingId: refund.payment.bookingId,
                  bookingNumber: refund.payment.booking.bookingNumber,
                  refundId: refund.id,
                  refundAmount: Number(refund.amount),
                  providerRefundId: refund.providerRefundId,
                },
                deduplicationKey: `${eventType}:${refund.id}`,
              });
            }
          }
        }
        details.push({
          type: "REFUND",
          refundId: refund.id,
          bookingId: refund.payment.bookingId,
          status: newStatus,
          gatewayStatus: gatewayStatus || "unknown",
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

import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";

// Mock gateway/email: run with NODE_ENV=test. These checks are read at call time, so setting them here is enough.
process.env.NODE_ENV = "test";

const { default: app } = await import("../src/app.js");
const { prisma } = await import("../src/config/prisma.js");
const { generateAccessToken } = await import("../src/utils/token.js");
const { paymentService, razorpayClient } = await import("../src/modules/payment/payment.service.js");
const { logger } = await import("../src/utils/logger.js");
const { emailService } = await import("../src/services/email.service.js");

const request = supertest(app);
const TAG = `h1h3m1-${Date.now()}`;
const day = 24 * 60 * 60 * 1000;

describe("H1 payment-failure ownership/status, H3 late-payment refund dispatch, M1 forgot-password", () => {
  let owner;
  let stranger;
  let ownerToken;
  let strangerToken;
  let lodge;
  let roomType;
  let room;
  const bookingIds = [];
  const paymentIds = [];
  let seq = 0;

  // Creates a booking with one payment; returns { booking, payment }
  async function makeBookingWithPayment({ bookingStatus = "PENDING", expiresAt, paymentStatus = "CREATED" }) {
    seq += 1;
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: `${TAG}-${seq}`,
        userId: owner.id,
        contactName: "Test Owner",
        contactPhone: "+910000000000",
        contactEmail: owner.email,
        // Distinct stay dates per booking so tests never conflict with each other's confirmed stays
        checkInDate: new Date(Date.now() + (30 + seq * 5) * day),
        checkOutDate: new Date(Date.now() + (31 + seq * 5) * day),
        status: bookingStatus,
        subtotal: 1000,
        totalAmount: 1000,
        expiresAt,
        bookingRooms: {
          create: [{ roomId: room.id, pricePerNight: 1000, adults: 2, children: 0 }],
        },
      },
    });
    bookingIds.push(booking.id);
    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        amount: 1000,
        method: "RAZORPAY",
        status: paymentStatus,
        providerOrderId: `order_${TAG}_${seq}`,
      },
    });
    paymentIds.push(payment.id);
    return { booking, payment };
  }

  before(async () => {
    owner = await prisma.user.create({
      data: { name: "Owner", email: `${TAG}-owner@example.com`, passwordHash: "x", role: "CUSTOMER", emailVerified: true },
    });
    stranger = await prisma.user.create({
      data: { name: "Stranger", email: `${TAG}-stranger@example.com`, passwordHash: "x", role: "CUSTOMER", emailVerified: true },
    });
    ownerToken = generateAccessToken({ sub: owner.id, role: "CUSTOMER" });
    strangerToken = generateAccessToken({ sub: stranger.id, role: "CUSTOMER" });

    lodge = await prisma.lodge.create({
      data: {
        name: TAG, description: "t", phone: "+910000000000", email: `${TAG}@example.com`,
        addressLine: "1 Test Rd", city: "T", state: "TS", country: "India", pincode: "000000",
        checkInTime: "14:00", checkOutTime: "11:00",
      },
    });
    roomType = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: `${TAG}-t`, slug: `${TAG}-t` } });
    room = await prisma.room.create({
      data: {
        lodgeId: lodge.id, roomTypeId: roomType.id, roomNumber: "T1", name: "Test room",
        pricePerNight: 1000, maxAdults: 2, maxChildren: 0, maxOccupancy: 2,
      },
    });
  });

  after(async () => {
    await prisma.refund.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await prisma.payment.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await prisma.bookingRoom.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await prisma.otpVerification.deleteMany({ where: { userId: { in: [owner.id, stranger.id] } } });
    await prisma.room.deleteMany({ where: { id: room.id } });
    await prisma.roomType.deleteMany({ where: { id: roomType.id } });
    await prisma.lodge.deleteMany({ where: { id: lodge.id } });
    await prisma.user.deleteMany({ where: { id: { in: [owner.id, stranger.id] } } });
    await prisma.$disconnect();
  });

  // ---------------- H1 ----------------
  test("H1a. Another user cannot report failure on someone else's payment", async () => {
    const { booking, payment } = await makeBookingWithPayment({ expiresAt: new Date(Date.now() + 6 * 60 * 1000) });

    const res = await request
      .post("/payments/failure")
      .set("Authorization", `Bearer ${strangerToken}`)
      .send({ razorpay_order_id: payment.providerOrderId, error_description: "attack" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.success, false);
    assert.match(res.body.data.message, /not found/i, "must look exactly like an unknown order");
    assert.equal((await prisma.payment.findUnique({ where: { id: payment.id } })).status, "CREATED", "payment untouched");
    assert.equal((await prisma.booking.findUnique({ where: { id: booking.id } })).status, "PENDING", "hold NOT released");
  });

  test("H1b. A captured (SUCCESS) payment can never be flipped to FAILED, even by its owner", async () => {
    const { booking, payment } = await makeBookingWithPayment({
      bookingStatus: "CONFIRMED", paymentStatus: "SUCCESS", expiresAt: null,
    });

    const res = await request
      .post("/payments/failure")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ razorpay_order_id: payment.providerOrderId, error_description: "too late" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.success, false);
    assert.equal((await prisma.payment.findUnique({ where: { id: payment.id } })).status, "SUCCESS");
    assert.equal((await prisma.booking.findUnique({ where: { id: booking.id } })).status, "CONFIRMED");
  });

  // Changed 2026-11-13 (audit C1): a failed attempt no longer closes the payment or releases the hold, because
  // Razorpay lets the guest retry on the same order. The hold is released by its own expiry.
  test("H1c. The owner can report a failed attempt: hold and payment stay open for a retry", async () => {
    const { booking, payment } = await makeBookingWithPayment({ expiresAt: new Date(Date.now() + 6 * 60 * 1000) });

    const res = await request
      .post("/payments/failure")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ razorpay_order_id: payment.providerOrderId, error_description: "Insufficient funds" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.success, true);
    assert.equal(res.body.data.released, false);
    assert.equal(res.body.data.retryable, true);
    assert.equal((await prisma.payment.findUnique({ where: { id: payment.id } })).status, "CREATED");
    assert.equal((await prisma.booking.findUnique({ where: { id: booking.id } })).status, "PENDING");
  });

  test("H1d. Internal/webhook callers (no actor) behave the same way", async () => {
    const { booking, payment } = await makeBookingWithPayment({ expiresAt: new Date(Date.now() + 6 * 60 * 1000) });
    const result = await paymentService.recordPaymentFailure({
      providerOrderId: payment.providerOrderId,
      errorDescription: "webhook",
    });
    assert.equal(result.success, true);
    assert.equal(result.released, false);
    assert.equal((await prisma.payment.findUnique({ where: { id: payment.id } })).status, "CREATED");
    assert.equal((await prisma.booking.findUnique({ where: { id: booking.id } })).status, "PENDING");
  });

  test("H1e. A failed attempt on an already-expired hold reports it is no longer retryable", async () => {
    const { booking, payment } = await makeBookingWithPayment({ expiresAt: new Date(Date.now() - 60 * 1000) });
    const result = await paymentService.recordPaymentFailure({
      providerOrderId: payment.providerOrderId,
      errorDescription: "late",
      actor: { id: owner.id, role: "CUSTOMER" },
    });
    assert.equal(result.success, true);
    assert.equal(result.retryable, false);
    assert.equal((await prisma.booking.findUnique({ where: { id: booking.id } })).status, "PENDING");
  });

  // ---------------- H3 ----------------
  test("H3. A late payment is refunded through the gateway (refund no longer stuck PENDING)", async () => {
    // Hold expired 5 minutes ago, but the money was captured
    const { booking, payment } = await makeBookingWithPayment({ expiresAt: new Date(Date.now() - 5 * 60 * 1000) });

    const result = await paymentService.executeAtomicPaymentConfirmation({
      bookingId: booking.id,
      paymentId: payment.id,
      providerPaymentId: `pay_${TAG}_late`,
      _providerOrderId: payment.providerOrderId,
      capturedAmount: 1000,
    });

    assert.equal(result.success, false, "booking must NOT be confirmed");
    assert.equal(result.isLatePayment, true);
    assert.ok(result.refundCreatedId, "a refund row was queued");

    const refund = await prisma.refund.findUnique({ where: { id: result.refundCreatedId } });
    assert.ok(refund.providerRefundId, "refund was actually sent to the gateway (has a provider refund id)");
    assert.equal(refund.status, "SUCCESS", "mock gateway reports it processed");
    assert.ok(refund.completedAt, "completion time recorded");
    assert.equal(Number(refund.amount), 1000);

    const b = await prisma.booking.findUnique({ where: { id: booking.id } });
    assert.notEqual(b.status, "CONFIRMED");
  });

  test("H3b. A normal on-time payment still confirms the booking and creates no refund", async () => {
    const { booking, payment } = await makeBookingWithPayment({ expiresAt: new Date(Date.now() + 5 * 60 * 1000) });

    const result = await paymentService.executeAtomicPaymentConfirmation({
      bookingId: booking.id,
      paymentId: payment.id,
      providerPaymentId: `pay_${TAG}_ok`,
      _providerOrderId: payment.providerOrderId,
      capturedAmount: 1000,
    });

    assert.equal(result.success, true);
    assert.equal(result.bookingStatus, "CONFIRMED");
    assert.equal(await prisma.refund.count({ where: { paymentId: payment.id } }), 0);
  });

  // ---------------- L5 ----------------
  test("L5a. Mock gateway: a payment without a gateway id still refunds (placeholder only in mock mode)", async () => {
    const { booking, payment } = await makeBookingWithPayment({ expiresAt: new Date(Date.now() - 5 * 60 * 1000) });

    const result = await paymentService.executeAtomicPaymentConfirmation({
      bookingId: booking.id,
      paymentId: payment.id,
      providerPaymentId: undefined,
      _providerOrderId: undefined,
      capturedAmount: 1000,
    });

    const refund = await prisma.refund.findUnique({ where: { id: result.refundCreatedId } });
    assert.ok(refund.providerRefundId, "mock gateway accepted the placeholder");
    assert.equal(refund.status, "SUCCESS");
  });

  test("L5b. Real gateway: a payment without a gateway id is NEVER refunded against a made-up id", async () => {
    const { booking, payment } = await makeBookingWithPayment({ expiresAt: new Date(Date.now() - 5 * 60 * 1000) });

    const originalIsDummy = razorpayClient.isDummy;
    const originalCreateRefund = razorpayClient.createRefund;
    let gatewayCalls = 0;
    razorpayClient.isDummy = () => false; // behave like production
    razorpayClient.createRefund = async () => {
      gatewayCalls += 1;
      return { id: "rfnd_should_not_exist", status: "processed" };
    };
    try {
      const result = await paymentService.executeAtomicPaymentConfirmation({
        bookingId: booking.id,
        paymentId: payment.id,
        providerPaymentId: undefined,
        _providerOrderId: undefined,
        capturedAmount: 1000,
      });

      assert.equal(gatewayCalls, 0, "the gateway must not be called with a fake payment id");
      const refund = await prisma.refund.findUnique({ where: { id: result.refundCreatedId } });
      assert.equal(refund.status, "PENDING", "refund stays queued for an admin to handle");
      assert.equal(refund.providerRefundId, null);
    } finally {
      razorpayClient.isDummy = originalIsDummy;
      razorpayClient.createRefund = originalCreateRefund;
    }
  });

  // ---------------- L6 ----------------
  test("L6. A bad webhook signature is rejected without writing the raw signature to the logs", async () => {
    const secretLooking = "SIGNATURE-VALUE-THAT-MUST-NOT-BE-LOGGED";
    const logged = [];
    const originalWarn = logger.warn;
    logger.warn = (...args) => {
      logged.push(JSON.stringify(args));
      return originalWarn.apply(logger, args);
    };
    try {
      const res = await request
        .post("/webhooks/razorpay")
        .set("x-razorpay-signature", secretLooking)
        .send({ event: "payment.failed", payload: {} });

      assert.equal(res.status, 400);
      assert.ok(logged.some((l) => l.includes("webhook.signature_failed")), "the failure itself is still logged");
      assert.ok(!logged.some((l) => l.includes(secretLooking)), "the raw signature is not logged");
    } finally {
      logger.warn = originalWarn;
    }
  });

  // ---------------- cookie clearing (token.js rewrite) ----------------
  test("Logout still clears the refresh cookie on both the current and the legacy /auth path", async () => {
    const res = await request.post("/auth/logout");
    assert.equal(res.status, 200);
    const cookies = (res.headers["set-cookie"] || []).filter((c) => c.startsWith("refreshToken="));
    const paths = cookies.map((c) => /Path=([^;]+)/i.exec(c)?.[1]);
    assert.ok(paths.includes("/"), `clears Path=/ (got ${paths})`);
    assert.ok(paths.includes("/auth"), `clears legacy Path=/auth (got ${paths})`);
    assert.ok(cookies.every((c) => /Expires=Thu, 01 Jan 1970/i.test(c)), "all are expiry cookies");
    assert.ok(cookies.every((c) => !/Max-Age=\d{3,}/i.test(c)), "no stray long Max-Age on a clear");
  });

  // ---------------- M1 ----------------
  test("M1. Forgot-password gives the normal generic answer even when the email provider fails", async () => {
    const original = emailService.sendPasswordResetOtp;
    emailService.sendPasswordResetOtp = async () => {
      throw new Error("smtp is down");
    };
    try {
      const existing = await request.post("/auth/forgot-password").send({ email: owner.email });
      const unknown = await request.post("/auth/forgot-password").send({ email: `${TAG}-nobody@example.com` });

      assert.equal(existing.status, 200, JSON.stringify(existing.body));
      assert.equal(unknown.status, 200);
      assert.deepEqual(existing.body.data, unknown.body.data, "same answer for existing and unknown emails");
    } finally {
      emailService.sendPasswordResetOtp = original;
    }
  });
});

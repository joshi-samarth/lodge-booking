/**
 * Regression tests for the 2026-11-13 audit (see Docs/AUDIT_2026-11-13.md).
 *
 * Runs against the local TEST database only (helpers/safeTestDb.js refuses anything else) and never talks to
 * Razorpay, Brevo or Cloudinary: the "real gateway" tests replace global fetch with a stub.
 */
import "./helpers/safeTestDb.js";
import { test, describe, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import supertest from "supertest";

process.env.NODE_ENV = "test";

const { default: app } = await import("../src/app.js");
const { prisma } = await import("../src/config/prisma.js");
const { generateAccessToken } = await import("../src/utils/token.js");
const { paymentService, razorpayClient } = await import("../src/modules/payment/payment.service.js");
const { bookingService, allocateGuestsToRooms, sumBookingGuests } = await import("../src/modules/booking/booking.service.js");

const request = supertest(app);
const TAG = `audit1113-${Date.now()}`;
const DAY = 24 * 60 * 60 * 1000;

function ymd(offsetDays) {
  return new Date(Date.now() + offsetDays * DAY).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function checkoutSignature(orderId, paymentId) {
  return crypto.createHmac("sha256", razorpayClient.keySecret).update(`${orderId}|${paymentId}`).digest("hex");
}

/** Runs fn with the gateway treated as REAL (not mock) and fetch replaced by `fakeFetch`. */
async function withRealGateway(fakeFetch, fn) {
  const savedEnv = process.env.NODE_ENV;
  const savedFetch = globalThis.fetch;
  const saved = { keyId: razorpayClient.keyId, keySecret: razorpayClient.keySecret };
  process.env.NODE_ENV = "development";
  razorpayClient.keyId = "rzp_test_audit_real";
  razorpayClient.keySecret = saved.keySecret || "audit_secret";
  globalThis.fetch = fakeFetch;
  try {
    return await fn();
  } finally {
    process.env.NODE_ENV = savedEnv;
    globalThis.fetch = savedFetch;
    razorpayClient.keyId = saved.keyId;
    razorpayClient.keySecret = saved.keySecret;
  }
}

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe("Audit 2026-11-13 regressions", () => {
  let owner;
  let ownerToken;
  let lodge;
  let roomType;
  const rooms = [];
  const bookingIds = [];
  let offset = 40;

  async function holdViaApi(roomIds, guestCount) {
    offset += 3;
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ checkIn: ymd(offset), checkOut: ymd(offset + 2), roomIds, guestCount });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    bookingIds.push(res.body.data.id);
    return res.body.data;
  }

  async function orderFor(bookingId) {
    const res = await request
      .post(`/bookings/${bookingId}/payment-order`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({});
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.data;
  }

  before(async () => {
    owner = await prisma.user.create({
      data: { name: "Audit Owner", email: `${TAG}@example.com`, passwordHash: "x", role: "CUSTOMER", emailVerified: true },
    });
    ownerToken = generateAccessToken({ sub: owner.id, role: "CUSTOMER" });
    lodge = await prisma.lodge.create({
      data: {
        name: TAG, description: "t", phone: "+910000000000", email: `${TAG}-lodge@example.com`,
        addressLine: "1 Test Rd", city: "T", state: "TS", country: "India", pincode: "000000",
        checkInTime: "14:00", checkOutTime: "11:00",
      },
    });
    roomType = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: `${TAG}-t`, slug: `${TAG}-t` } });
    for (const n of [1, 2]) {
      rooms.push(
        await prisma.room.create({
          data: {
            lodgeId: lodge.id, roomTypeId: roomType.id, roomNumber: `A${n}`, name: `Audit room ${n}`,
            pricePerNight: 1500, maxAdults: 2, maxChildren: 0, maxOccupancy: 2,
          },
        })
      );
    }
  });

  after(async () => {
    const payments = await prisma.payment.findMany({ where: { bookingId: { in: bookingIds } }, select: { id: true } });
    const paymentIds = payments.map((p) => p.id);
    const refundIds = (await prisma.refund.findMany({ where: { paymentId: { in: paymentIds } }, select: { id: true } })).map((r) => r.id);
    await prisma.notificationOutbox.deleteMany({ where: { aggregateId: { in: refundIds } } });
    await prisma.refund.deleteMany({ where: { id: { in: refundIds } } });
    await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
    await prisma.notificationOutbox.deleteMany({ where: { aggregateId: { in: bookingIds } } });
    await prisma.bookingRoom.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await prisma.idempotencyKey.deleteMany({ where: { userId: owner.id } });
    await prisma.room.deleteMany({ where: { id: { in: rooms.map((r) => r.id) } } });
    await prisma.roomType.deleteMany({ where: { id: roomType.id } });
    await prisma.lodge.deleteMany({ where: { id: lodge.id } });
    await prisma.user.deleteMany({ where: { id: owner.id } });
    await prisma.$disconnect();
  });

  afterEach(() => {
    process.env.NODE_ENV = "test";
  });

  // ---------------------------------------------------------------------------------------------
  // C1: a failed attempt (declined card, wrong OTP) must not kill the booking. Razorpay lets the guest
  // retry on the same order, and the checkout tells them "your rooms are still held".
  // ---------------------------------------------------------------------------------------------
  test("C1. Failed attempt then successful retry on the same order confirms the booking", async () => {
    const hold = await holdViaApi([rooms[0].id], 2);
    const order = await orderFor(hold.id);

    const failRes = await request
      .post("/payments/failure")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ razorpay_order_id: order.razorpayOrderId, error_description: "Card declined" });
    assert.equal(failRes.status, 200);

    const afterFailure = await prisma.booking.findUnique({ where: { id: hold.id } });
    assert.equal(afterFailure.status, "PENDING", "the hold must survive a failed attempt");

    const paymentId = `pay_${TAG}_retry`;
    const verifyRes = await request
      .post("/payments/verify")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        razorpay_order_id: order.razorpayOrderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: checkoutSignature(order.razorpayOrderId, paymentId),
      });
    assert.equal(verifyRes.status, 200, JSON.stringify(verifyRes.body));
    assert.equal(verifyRes.body.data.bookingStatus, "CONFIRMED");

    const refunds = await prisma.refund.count({ where: { payment: { bookingId: hold.id } } });
    assert.equal(refunds, 0, "a retried payment must not be refunded");
  });

  test("C1b. The Razorpay payment.failed webhook does not release the hold either", async () => {
    const hold = await holdViaApi([rooms[1].id], 1);
    const order = await orderFor(hold.id);
    await paymentService.recordPaymentFailure({ providerOrderId: order.razorpayOrderId, errorDescription: "OTP" });
    assert.equal((await prisma.booking.findUnique({ where: { id: hold.id } })).status, "PENDING");
  });

  // ---------------------------------------------------------------------------------------------
  // H2: late payment confirmed by both /payments/verify and the webhook must create ONE refund.
  // ---------------------------------------------------------------------------------------------
  test("H2. Late payment processed twice (verify + webhook) creates exactly one refund", async () => {
    const hold = await holdViaApi([rooms[0].id], 1);
    const order = await orderFor(hold.id);
    await prisma.booking.update({ where: { id: hold.id }, data: { expiresAt: new Date(Date.now() - 60 * 1000) } });
    const payment = await prisma.payment.findUnique({ where: { providerOrderId: order.razorpayOrderId } });

    const params = {
      bookingId: hold.id,
      paymentId: payment.id,
      providerPaymentId: `pay_${TAG}_late`,
      providerOrderId: order.razorpayOrderId,
      capturedAmount: Number(payment.amount),
    };
    const results = await Promise.all([
      paymentService.executeAtomicPaymentConfirmation(params),
      paymentService.executeAtomicPaymentConfirmation(params),
    ]);
    await paymentService.executeAtomicPaymentConfirmation(params); // a third, later duplicate

    for (const r of results) assert.equal(r.inventoryUnavailable, true);
    const refunds = await prisma.refund.findMany({ where: { paymentId: payment.id } });
    assert.equal(refunds.length, 1, `expected one refund, found ${refunds.length}`);
    assert.equal(Number(refunds[0].amount), Number(payment.amount));
  });

  test("H2b. A second captured payment on an already-confirmed booking is refunded, not silently kept", async () => {
    const hold = await holdViaApi([rooms[1].id], 1);
    const order = await orderFor(hold.id);
    const first = await prisma.payment.findUnique({ where: { providerOrderId: order.razorpayOrderId } });
    await paymentService.executeAtomicPaymentConfirmation({
      bookingId: hold.id, paymentId: first.id, providerPaymentId: `pay_${TAG}_first`,
      providerOrderId: order.razorpayOrderId, capturedAmount: Number(first.amount),
    });

    // A second order for the same booking (e.g. an old tab) that also gets captured
    const second = await prisma.payment.create({
      data: { bookingId: hold.id, amount: first.amount, method: "RAZORPAY", status: "CREATED", providerOrderId: `order_${TAG}_dup` },
    });
    const res = await paymentService.executeAtomicPaymentConfirmation({
      bookingId: hold.id, paymentId: second.id, providerPaymentId: `pay_${TAG}_second`,
      providerOrderId: second.providerOrderId, capturedAmount: Number(second.amount),
    });

    assert.equal(res.bookingStatus, "CONFIRMED");
    const refunds = await prisma.refund.findMany({ where: { paymentId: second.id } });
    assert.equal(refunds.length, 1, "the duplicate charge must get a refund");
    assert.equal((await prisma.refund.count({ where: { paymentId: first.id } })), 0, "the real payment is untouched");
  });

  // ---------------------------------------------------------------------------------------------
  // H1: with the REAL gateway, a Razorpay error must never be recorded as a successful refund/payment.
  // ---------------------------------------------------------------------------------------------
  test("H1a. Real gateway: a rejected refund (HTTP 400) throws instead of returning a fake 'processed' refund", async () => {
    await withRealGateway(
      async () => jsonResponse(400, { error: { description: "The refund amount provided is greater than amount captured" } }),
      async () => {
        await assert.rejects(
          () => razorpayClient.createRefund("pay_RealLooking123", { amount: 100 }),
          /refund/i
        );
      }
    );
  });

  test("H1b. Real gateway: ids containing 'test' are not short-circuited to mock responses", async () => {
    let called = 0;
    await withRealGateway(
      async () => {
        called += 1;
        return jsonResponse(404, { error: { description: "The id provided does not exist" } });
      },
      async () => {
        await assert.rejects(() => razorpayClient.fetchPayment("pay_latestabc"), /payment/i);
        assert.equal(called, 1, "the real API must be asked");
      }
    );
  });

  // ---------------------------------------------------------------------------------------------
  // H3: reconcile must not mark a pending refund as SUCCESS without asking Razorpay.
  // ---------------------------------------------------------------------------------------------
  test("H3. Reconcile keeps a refund PENDING while Razorpay still reports it pending", async () => {
    const hold = await holdViaApi([rooms[0].id], 1);
    const order = await orderFor(hold.id);
    const payment = await prisma.payment.update({
      where: { providerOrderId: order.razorpayOrderId },
      data: { status: "SUCCESS", providerPaymentId: `pay_${TAG}_rec`, capturedAt: new Date() },
    });
    const refund = await prisma.refund.create({
      data: {
        paymentId: payment.id, amount: 100, refundPercentage: 10, status: "PENDING",
        providerRefundId: `rfnd_${TAG}_pending`, reason: "audit",
      },
    });

    await withRealGateway(
      async () => jsonResponse(200, { id: refund.providerRefundId, entity: "refund", status: "pending", amount: 10000 }),
      () => paymentService.reconcilePayments({ bookingId: hold.id })
    );
    assert.equal((await prisma.refund.findUnique({ where: { id: refund.id } })).status, "PENDING");

    await withRealGateway(
      async () => jsonResponse(200, { id: refund.providerRefundId, entity: "refund", status: "processed", amount: 10000 }),
      () => paymentService.reconcilePayments({ bookingId: hold.id })
    );
    assert.equal((await prisma.refund.findUnique({ where: { id: refund.id } })).status, "SUCCESS");
  });

  // ---------------------------------------------------------------------------------------------
  // H4: forged mock Google tokens must be rejected everywhere except the test environment.
  // ---------------------------------------------------------------------------------------------
  test("H4. A forged mock Google token is rejected outside NODE_ENV=test (no account takeover)", async () => {
    const forged =
      "mock_google_token_" +
      Buffer.from(JSON.stringify({ sub: `forged-${TAG}`, email: owner.email, email_verified: true, name: "Attacker" })).toString("base64");

    for (const env of ["development", "production", ""]) {
      process.env.NODE_ENV = env;
      const res = await request.post("/auth/google").send({ credential: forged });
      process.env.NODE_ENV = "test";
      assert.equal(res.status, 401, `NODE_ENV="${env}" must reject: ${JSON.stringify(res.body)}`);
      assert.equal(res.headers["set-cookie"], undefined, "no session cookie may be issued");
    }

    const linked = await prisma.user.findUnique({ where: { id: owner.id } });
    assert.equal(linked.googleId, null, "the existing account must not be linked to the forged identity");
  });

  // ---------------------------------------------------------------------------------------------
  // M1: the party size must survive the booking (PDF, My bookings, admin).
  // ---------------------------------------------------------------------------------------------
  test("M1. Guest count of a multi-room booking is stored and returned accurately", async () => {
    const hold = await holdViaApi([rooms[0].id, rooms[1].id], 3);
    assert.equal(hold.guestCount, 3);

    const brs = await prisma.bookingRoom.findMany({ where: { bookingId: hold.id } });
    assert.equal(brs.reduce((s, br) => s + br.adults + br.children, 0), 3, "per-room guests must add up to the party");

    const details = await request.get(`/bookings/${hold.id}`).set("Authorization", `Bearer ${ownerToken}`);
    assert.equal(details.body.data.guestCount, 3);

    const list = await request.get("/bookings/me").set("Authorization", `Bearer ${ownerToken}`);
    const listed = list.body.data.find((b) => b.id === hold.id);
    assert.equal(listed.guestCount, 3);

    await prisma.booking.update({ where: { id: hold.id }, data: { status: "CONFIRMED" } });
    const pdfData = await bookingService.getBookingConfirmationPdfData(null, hold.id);
    assert.equal(pdfData.guestCount, 3, "confirmation PDF must not say 1 guest");

    const admin = await prisma.user.create({
      data: { name: "Audit Admin", email: `${TAG}-admin@example.com`, passwordHash: "x", role: "ADMIN", emailVerified: true },
    });
    try {
      const adminToken = generateAccessToken({ sub: admin.id, role: "ADMIN" });
      const adminList = await request.get("/admin/bookings").query({ limit: 50 }).set("Authorization", `Bearer ${adminToken}`);
      assert.equal(adminList.status, 200, JSON.stringify(adminList.body));
      const rows = adminList.body.data;
      assert.equal(rows.find((b) => b.id === hold.id)?.guestCount, 3, "admin list shows the party size");
    } finally {
      await prisma.user.delete({ where: { id: admin.id } });
    }
  });

  test("M1b. One-room booking keeps its exact party size", async () => {
    const hold = await holdViaApi([rooms[1].id], 2);
    assert.equal(hold.guestCount, 2);
    const [br] = await prisma.bookingRoom.findMany({ where: { bookingId: hold.id } });
    assert.deepEqual({ adults: br.adults, children: br.children }, { adults: 2, children: 0 });
  });

  test("M1c. allocateGuestsToRooms never inflates and respects each room's limits", () => {
    const two = [
      { id: "a", maxAdults: 2, maxOccupancy: 2 },
      { id: "b", maxAdults: 2, maxOccupancy: 2 },
    ];
    const sum = (m) => [...m.values()].reduce((s, v) => s + v.adults + v.children, 0);

    assert.equal(sum(allocateGuestsToRooms(two, 1)), 1, "1 guest in 2 rooms is 1, not 2");
    assert.equal(sum(allocateGuestsToRooms(two, 3)), 3);
    assert.equal(sum(allocateGuestsToRooms(two, 4)), 4);

    // A family room: 2 adults + 2 children max; 3 guests -> 2 adults + 1 child, never 3 adults
    const family = allocateGuestsToRooms([{ id: "f", maxAdults: 2, maxOccupancy: 4 }], 3);
    assert.deepEqual(family.get("f"), { adults: 2, children: 1 });

    for (const [, v] of allocateGuestsToRooms(two, 4)) assert.ok(v.adults <= 2);
    assert.equal(sumBookingGuests([{ adults: 2, children: 1 }, { adults: 1, children: 0 }]), 4);
  });
});

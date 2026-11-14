/**
 * Refund reliability (audit 2026-11-13, follow-up): reserve -> commit -> send, idempotent dispatch, webhook linking,
 * and malformed ids in request bodies.
 *
 * Invariant under test: sum(PENDING + SUCCESS refunds) of a payment never exceeds its captured amount, and Razorpay
 * never creates two refunds for one of our refund records.
 *
 * Runs against the local TEST database only. Razorpay is replaced by an in-memory fake that implements the documented
 * behaviour of X-Refund-Idempotency (https://razorpay.com/docs/api/refunds/normal-refunds-idempotent): same key + same
 * body -> the same refund; same key + different body -> 409. No real gateway, email or payment is involved.
 */
import "./helpers/safeTestDb.js";
import { test, describe, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import supertest from "supertest";

process.env.NODE_ENV = "test";

const { default: app } = await import("../src/app.js");
const { prisma } = await import("../src/config/prisma.js");
const { generateAccessToken } = await import("../src/utils/token.js");
const { paymentService, razorpayClient } = await import("../src/modules/payment/payment.service.js");

const request = supertest(app);
const TAG = `rr1113-${Date.now()}`;
const DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------------------------------------------
// In-memory fake Razorpay
// ---------------------------------------------------------------------------------------------------------------
function createFakeRazorpay() {
  const refunds = []; // { id, payment_id, amount, notes, status }
  const keys = new Map(); // idempotency key -> { bodyHash, refund }
  const gw = {
    mode: "ok", // ok | reject400 | timeoutAfterCreate | error500
    refundStatus: "processed",
    posts: 0,
    keysSeen: [],
    refunds,
    reset() {
      refunds.length = 0;
      keys.clear();
      gw.mode = "ok";
      gw.refundStatus = "processed";
      gw.posts = 0;
      gw.keysSeen = [];
    },
    /** Pretend a refund already exists at Razorpay (e.g. it went through before our process crashed). */
    seedRefund(paymentId, amountPaise, internalRefundId, status = "processed") {
      const r = { id: `rfnd_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`, entity: "refund", payment_id: paymentId, amount: amountPaise, notes: { refundId: internalRefundId }, status };
      refunds.push(r);
      return r;
    },
    async fetch(url, init = {}) {
      const u = new URL(url);
      const path = u.pathname.replace(/^\/v1/, "");
      const method = (init.method || "GET").toUpperCase();
      const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

      let m = path.match(/^\/payments\/([^/]+)\/refund$/);
      if (m && method === "POST") {
        gw.posts += 1;
        const key = init.headers?.["X-Refund-Idempotency"];
        gw.keysSeen.push(key);
        const body = JSON.parse(init.body || "{}");
        const bodyHash = crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex");
        if (gw.mode === "reject400") return json(400, { error: { code: "BAD_REQUEST_ERROR", description: "The refund amount provided is greater than amount captured" } });
        if (gw.mode === "error500") return json(500, { error: { description: "Internal error" } });
        if (key && keys.has(key)) {
          const prior = keys.get(key);
          if (prior.bodyHash !== bodyHash) return json(409, { error: { description: "Different request with the same idempotency key has already been processed" } });
          return json(200, prior.refund);
        }
        const refund = { id: `rfnd_${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`, entity: "refund", payment_id: m[1], amount: body.amount, notes: body.notes || {}, status: gw.refundStatus };
        refunds.push(refund);
        if (key) keys.set(key, { bodyHash, refund });
        if (gw.mode === "timeoutAfterCreate") throw new Error("socket hang up (refund created, response lost)");
        return json(200, refund);
      }
      m = path.match(/^\/payments\/([^/]+)\/refunds$/);
      if (m && method === "GET") {
        return json(200, { entity: "collection", items: refunds.filter((r) => r.payment_id === m[1]) });
      }
      m = path.match(/^\/refunds\/([^/]+)$/);
      if (m && method === "GET") {
        const r = refunds.find((x) => x.id === m[1]);
        return r ? json(200, r) : json(404, { error: { description: "not found" } });
      }
      return json(404, { error: { description: `fake razorpay: no route ${method} ${path}` } });
    },
  };
  return gw;
}

const gateway = createFakeRazorpay();
let savedFetch;
let savedKeys;

function useRealGatewayMode() {
  savedFetch = globalThis.fetch;
  savedKeys = { keyId: razorpayClient.keyId, keySecret: razorpayClient.keySecret };
  razorpayClient.keyId = "rzp_test_refund_reliability";
  razorpayClient.keySecret = savedKeys.keySecret || "rr_secret";
  globalThis.fetch = (url, init) => gateway.fetch(url, init);
  process.env.NODE_ENV = "development"; // isDummy() === false -> the real-gateway code path runs (against the fake)
}

function restoreMode() {
  process.env.NODE_ENV = "test";
  if (savedFetch) globalThis.fetch = savedFetch;
  if (savedKeys) Object.assign(razorpayClient, savedKeys);
}

function webhookSignature(raw) {
  return crypto.createHmac("sha256", razorpayClient.webhookSecret).update(raw).digest("hex");
}

async function sendWebhook(payload, eventId) {
  const raw = JSON.stringify(payload);
  return request
    .post("/webhooks/razorpay")
    .set("Content-Type", "application/json")
    .set("X-Razorpay-Signature", webhookSignature(raw))
    .set("X-Razorpay-Event-Id", eventId)
    .send(raw);
}

describe("Refund reliability: reserve -> commit -> send, idempotency, webhooks, malformed ids", () => {
  let admin;
  let adminToken;
  let customer;
  let customerToken;
  let lodge;
  let roomType;
  let room;
  const bookingIds = [];
  let seq = 0;

  /** A confirmed booking with a captured payment of `amount`. */
  async function paidBooking(amount, { checkInInDays = 60, rules = [{ minHoursBeforeCheckIn: 0, refundPercentage: 100 }] } = {}) {
    seq += 1;
    const checkIn = new Date(Date.now() + (checkInInDays + seq * 3) * DAY);
    checkIn.setUTCHours(0, 0, 0, 0);
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: `${TAG}-${seq}`,
        userId: customer.id,
        contactName: "RR Customer",
        contactPhone: "+910000000000",
        contactEmail: customer.email,
        checkInDate: checkIn,
        checkOutDate: new Date(checkIn.getTime() + DAY),
        status: "CONFIRMED",
        confirmedAt: new Date(),
        subtotal: amount,
        totalAmount: amount,
        cancellationPolicySnapshot: { checkInTime: "14:00", timezone: "Asia/Kolkata", rules },
        bookingRooms: { create: [{ roomId: room.id, pricePerNight: amount, adults: 1, children: 0 }] },
      },
    });
    bookingIds.push(booking.id);
    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        amount,
        method: "RAZORPAY",
        status: "SUCCESS",
        providerOrderId: `order_${TAG}_${seq}`,
        providerPaymentId: `pay_${TAG.replace(/-/g, "")}${seq}`,
        capturedAt: new Date(),
      },
    });
    return { booking, payment };
  }

  async function reservedTotal(paymentId) {
    const rows = await prisma.refund.findMany({ where: { paymentId, status: { in: ["PENDING", "SUCCESS"] } } });
    return rows.reduce((s, r) => s + Number(r.amount), 0);
  }

  before(async () => {
    admin = await prisma.user.create({ data: { name: "RR Admin", email: `${TAG}-admin@example.com`, passwordHash: "x", role: "ADMIN", emailVerified: true } });
    customer = await prisma.user.create({ data: { name: "RR Customer", email: `${TAG}-cust@example.com`, passwordHash: "x", role: "CUSTOMER", emailVerified: true } });
    adminToken = generateAccessToken({ sub: admin.id, role: "ADMIN" });
    customerToken = generateAccessToken({ sub: customer.id, role: "CUSTOMER" });
    lodge = await prisma.lodge.create({
      data: {
        name: TAG, description: "t", phone: "+910000000000", email: `${TAG}-lodge@example.com`,
        addressLine: "1 Test Rd", city: "T", state: "TS", country: "India", pincode: "000000",
        checkInTime: "14:00", checkOutTime: "11:00",
      },
    });
    roomType = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: `${TAG}-t`, slug: `${TAG}-t` } });
    room = await prisma.room.create({
      data: { lodgeId: lodge.id, roomTypeId: roomType.id, roomNumber: "R1", name: "RR room", pricePerNight: 1000, maxAdults: 2, maxChildren: 0, maxOccupancy: 2 },
    });
  });

  after(async () => {
    restoreMode();
    const payments = await prisma.payment.findMany({ where: { bookingId: { in: bookingIds } }, select: { id: true } });
    const paymentIds = payments.map((p) => p.id);
    const refundIds = (await prisma.refund.findMany({ where: { paymentId: { in: paymentIds } }, select: { id: true } })).map((r) => r.id);
    await prisma.notificationOutbox.deleteMany({ where: { aggregateId: { in: [...refundIds, ...bookingIds] } } });
    await prisma.webhookEvent.deleteMany({ where: { eventId: { startsWith: TAG } } });
    await prisma.refund.deleteMany({ where: { id: { in: refundIds } } });
    await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
    await prisma.bookingRoom.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    await prisma.room.deleteMany({ where: { id: room.id } });
    await prisma.roomType.deleteMany({ where: { id: roomType.id } });
    await prisma.lodge.deleteMany({ where: { id: lodge.id } });
    await prisma.user.deleteMany({ where: { id: { in: [admin.id, customer.id] } } });
    await prisma.$disconnect();
  });

  beforeEach(() => {
    gateway.reset();
    useRealGatewayMode();
  });

  afterEach(() => {
    restoreMode();
  });

  // -------------------------------------------------------------------------------------------------------------
  test("R1. Two concurrent admin refunds whose sum exceeds the capture: one wins, invariant holds, one gateway refund", async () => {
    const { booking, payment } = await paidBooking(5000);

    const [a, b] = await Promise.all([
      request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 3000, reason: "A" }),
      request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 3000, reason: "B" }),
    ]);

    // Either the second request is rejected ("exceeds"), or - if it arrives while the first refund is reserved but
    // not yet sent - it completes that same pending refund (double-submit protection). Both are safe; what matters
    // is that only ONE 3000 refund exists anywhere.
    for (const r of [a, b]) {
      assert.ok(r.status === 200 || (r.status === 400 && /exceeds/i.test(r.body.message)), JSON.stringify(r.body));
    }
    const refundIds = new Set([a, b].filter((r) => r.status === 200).map((r) => r.body.data.refundId));
    assert.equal(refundIds.size, 1, "both successes (if two) refer to the same refund");

    assert.ok((await reservedTotal(payment.id)) <= 5000, "reserved + refunded never exceeds captured");
    assert.equal(await reservedTotal(payment.id), 3000);
    assert.equal(await prisma.refund.count({ where: { paymentId: payment.id } }), 1);
    assert.equal(gateway.refunds.length, 1, "Razorpay created exactly one refund");
  });

  test("R1b. Many concurrent partial refunds never over-reserve", async () => {
    const { booking, payment } = await paidBooking(5000);
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 2000, reason: `p${i}` })
      )
    );
    for (const r of results) {
      assert.ok(r.status === 200 || (r.status === 400 && /exceeds/i.test(r.body.message)), JSON.stringify(r.body));
    }
    const refundIds = new Set(results.filter((r) => r.status === 200).map((r) => r.body.data.refundId));
    const reserved = await reservedTotal(payment.id);
    assert.ok(reserved <= 5000, `invariant: reserved ${reserved} <= 5000`);
    assert.equal(reserved, refundIds.size * 2000, "every success maps to a real reservation");
    assert.ok(refundIds.size >= 1 && refundIds.size <= 2, "at most two 2000 refunds fit into 5000");
    assert.equal(gateway.refunds.length, refundIds.size, "one Razorpay refund per reservation");
  });

  // -------------------------------------------------------------------------------------------------------------
  test("R2. Gateway timeout after Razorpay created the refund: stays PENDING (reserved); admin retry links it, no second refund", async () => {
    const { booking, payment } = await paidBooking(4000);

    gateway.mode = "timeoutAfterCreate";
    const first = await request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 1500, reason: "timeout" });
    assert.equal(first.status, 502, JSON.stringify(first.body));

    let rows = await prisma.refund.findMany({ where: { paymentId: payment.id } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "PENDING", "an unknown outcome keeps the reservation");
    assert.equal(rows[0].providerRefundId, null);
    assert.equal(gateway.refunds.length, 1, "the refund did happen at Razorpay");

    // While the outcome is unknown the amount stays reserved: a refund of everything else is still limited
    gateway.mode = "ok";
    const tooMuch = await request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 4000 });
    assert.equal(tooMuch.status, 400, "the in-flight 1500 is still reserved");

    // Admin retries the same refund -> the existing record is reused and LINKED, not sent again
    const retry = await request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ reason: "retry" });
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    rows = await prisma.refund.findMany({ where: { paymentId: payment.id } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "SUCCESS");
    assert.equal(rows[0].providerRefundId, gateway.refunds[0].id);
    assert.equal(gateway.refunds.length, 1, "no duplicate refund at Razorpay");
  });

  test("R3. Razorpay refunded but our database write failed (crash): reconcile links it without sending again", async () => {
    const { payment } = await paidBooking(3000);
    // State after the crash: a reserved PENDING record, and a refund that exists at Razorpay
    const reserved = await prisma.$transaction((tx) =>
      paymentService.reserveRefund(tx, { paymentId: payment.id, amount: 3000, reason: "crash" })
    );
    gateway.seedRefund(payment.providerPaymentId, 300000, reserved.refund.id, "processed");

    const result = await paymentService.reconcilePayments({ bookingId: payment.bookingId });
    const row = await prisma.refund.findUnique({ where: { id: reserved.refund.id } });
    assert.equal(gateway.posts, 0, "nothing was sent to Razorpay again");
    assert.equal(row.status, "SUCCESS");
    assert.equal(row.providerRefundId, gateway.refunds[0].id);
    assert.ok(result.reconciled.some((d) => d.refundId === row.id && d.outcome === "LINKED_EXISTING"));
  });

  test("R4. Definitive rejection (HTTP 400) marks the refund FAILED and releases the reservation", async () => {
    const { booking, payment } = await paidBooking(2000);

    gateway.mode = "reject400";
    const res = await request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 2000 });
    assert.equal(res.status, 400);
    const [row] = await prisma.refund.findMany({ where: { paymentId: payment.id } });
    assert.equal(row.status, "FAILED");
    assert.equal(await reservedTotal(payment.id), 0, "a confirmed failure releases the amount");

    gateway.mode = "ok";
    const again = await request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 2000 });
    assert.equal(again.status, 200, JSON.stringify(again.body));
    assert.equal(await reservedTotal(payment.id), 2000);
  });

  test("R4b. A 5xx from Razorpay is ambiguous: the refund stays PENDING and reserved", async () => {
    const { booking, payment } = await paidBooking(2000);
    gateway.mode = "error500";
    const res = await request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 500 });
    assert.equal(res.status, 502);
    const [row] = await prisma.refund.findMany({ where: { paymentId: payment.id } });
    assert.equal(row.status, "PENDING");
    assert.equal(await reservedTotal(payment.id), 500);
  });

  // -------------------------------------------------------------------------------------------------------------
  test("R5. Retries and concurrent dispatchers send the same idempotency key and body; Razorpay creates one refund", async () => {
    const { payment } = await paidBooking(2500);
    const { refund } = await prisma.$transaction((tx) =>
      paymentService.reserveRefund(tx, { paymentId: payment.id, amount: 1000, reason: "idem" })
    );

    // Concurrent dispatchers (e.g. admin retry + reconcile) for the same record
    await Promise.allSettled([paymentService.dispatchRefund(refund.id), paymentService.dispatchRefund(refund.id), paymentService.dispatchRefund(refund.id)]);

    assert.equal(gateway.refunds.length, 1, "one refund at Razorpay");
    assert.ok(gateway.keysSeen.every((k) => k === refund.id), "every attempt used the refund id as idempotency key");
    const row = await prisma.refund.findUnique({ where: { id: refund.id } });
    assert.equal(row.providerRefundId, gateway.refunds[0].id);
    assert.equal(row.status, "SUCCESS");
  });

  // -------------------------------------------------------------------------------------------------------------
  test("R6. Webhook replay: refund.processed links an unsent-but-refunded record once; replays change nothing", async () => {
    const { payment } = await paidBooking(1800);
    const { refund } = await prisma.$transaction((tx) =>
      paymentService.reserveRefund(tx, { paymentId: payment.id, amount: 1800, reason: "webhook" })
    );
    const gwRefund = gateway.seedRefund(payment.providerPaymentId, 180000, refund.id, "processed");
    restoreMode(); // webhooks do not call Razorpay

    const payload = { event: "refund.processed", payload: { refund: { entity: gwRefund } } };
    const r1 = await sendWebhook(payload, `${TAG}-evt-1`);
    const r2 = await sendWebhook(payload, `${TAG}-evt-1`); // exact replay (same event id)
    const r3 = await sendWebhook(payload, `${TAG}-evt-2`); // same refund, new event id
    assert.equal(r1.status, 200);
    assert.equal(r2.body.data.duplicate, true);
    assert.equal(r3.status, 200);

    const rows = await prisma.refund.findMany({ where: { paymentId: payment.id } });
    assert.equal(rows.length, 1, "webhooks never create refunds");
    assert.equal(rows[0].status, "SUCCESS");
    assert.equal(rows[0].providerRefundId, gwRefund.id);
    const completedMails = await prisma.notificationOutbox.count({ where: { aggregateId: refund.id, eventType: "REFUND_COMPLETED" } });
    assert.equal(completedMails, 1, "one completion email");
  });

  test("R6b. refund.failed via webhook releases the reservation; payment.refunded never marks unsent reservations paid", async () => {
    const { payment } = await paidBooking(1200);
    const { refund: sent } = await prisma.$transaction((tx) =>
      paymentService.reserveRefund(tx, { paymentId: payment.id, amount: 600, reason: "will fail" })
    );
    const { refund: unsent } = await prisma.$transaction((tx) =>
      paymentService.reserveRefund(tx, { paymentId: payment.id, amount: 600, reason: "never sent" })
    );
    await prisma.refund.update({ where: { id: sent.id }, data: { providerRefundId: `rfnd_${TAG.replace(/-/g, "")}f` } });
    restoreMode();

    await sendWebhook(
      { event: "payment.refunded", payload: { payment: { entity: { id: payment.providerPaymentId } } } },
      `${TAG}-evt-3`
    );
    assert.equal((await prisma.refund.findUnique({ where: { id: unsent.id } })).status, "PENDING", "unsent reservation not marked paid");

    await prisma.refund.update({ where: { id: sent.id }, data: { status: "PENDING" } });
    await sendWebhook(
      { event: "refund.failed", payload: { refund: { entity: { id: `rfnd_${TAG.replace(/-/g, "")}f`, payment_id: payment.providerPaymentId, amount: 60000, notes: { refundId: sent.id } } } } },
      `${TAG}-evt-4`
    );
    assert.equal((await prisma.refund.findUnique({ where: { id: sent.id } })).status, "FAILED");
    assert.equal(await reservedTotal(payment.id), 600, "the failed 600 is released; the unsent 600 stays reserved");
  });

  // -------------------------------------------------------------------------------------------------------------
  test("R7. Customer cancellation is capped by a refund already in flight (no double payout)", async () => {
    const { booking, payment } = await paidBooking(4000, { rules: [{ minHoursBeforeCheckIn: 0, refundPercentage: 100 }] });

    // An admin partial refund whose outcome is still unknown (PENDING, reserved)
    gateway.mode = "timeoutAfterCreate";
    const partial = await request.post(`/admin/bookings/${booking.id}/refund`).set("Authorization", `Bearer ${adminToken}`).send({ amount: 3000 });
    assert.equal(partial.status, 502);
    gateway.mode = "ok";

    const cancel = await request.post(`/bookings/${booking.id}/cancel`).set("Authorization", `Bearer ${customerToken}`).send({ reason: "change of plans" });
    assert.equal(cancel.status, 200, JSON.stringify(cancel.body));
    assert.equal(cancel.body.data.refundAmount, 1000, "100% policy capped to what is still unreserved");

    assert.equal(await reservedTotal(payment.id), 4000, "never above the captured 4000");
    assert.equal(gateway.refunds.filter((r) => r.amount === 100000).length, 1);
  });

  // -------------------------------------------------------------------------------------------------------------
  test("R8. Late payment confirmed twice: one refund record and one Razorpay refund", async () => {
    restoreMode();
    const hold = await prisma.booking.create({
      data: {
        bookingNumber: `${TAG}-late`, userId: customer.id, contactName: "Late", contactPhone: "+910000000000", contactEmail: customer.email,
        checkInDate: new Date(Date.now() + 90 * DAY), checkOutDate: new Date(Date.now() + 91 * DAY), status: "PENDING",
        expiresAt: new Date(Date.now() - 60 * 1000), subtotal: 1000, totalAmount: 1000,
        bookingRooms: { create: [{ roomId: room.id, pricePerNight: 1000, adults: 1, children: 0 }] },
      },
    });
    bookingIds.push(hold.id);
    const pay = await prisma.payment.create({ data: { bookingId: hold.id, amount: 1000, method: "RAZORPAY", status: "CREATED", providerOrderId: `order_${TAG}_late` } });
    useRealGatewayMode();

    const params = { bookingId: hold.id, paymentId: pay.id, providerPaymentId: `pay_${TAG.replace(/-/g, "")}late`, providerOrderId: pay.providerOrderId, capturedAmount: 1000 };
    await Promise.all([paymentService.executeAtomicPaymentConfirmation(params), paymentService.executeAtomicPaymentConfirmation(params)]);
    await paymentService.executeAtomicPaymentConfirmation(params);

    assert.equal(await prisma.refund.count({ where: { paymentId: pay.id } }), 1);
    assert.equal(gateway.refunds.length, 1);
    assert.equal(await reservedTotal(pay.id), 1000);
  });

  // -------------------------------------------------------------------------------------------------------------
  test("M3. Malformed ids in request bodies get the endpoint's normal unknown-id answer", async () => {
    restoreMode();
    const lodgeRes = await request
      .put(`/lodges/${lodge.id}/amenities`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amenityIds: ["not-a-uuid"] });
    assert.equal(lodgeRes.status, 400);
    assert.match(lodgeRes.body.message, /amenity ids are invalid/i);

    const day = (n) => new Date(Date.now() + n * DAY).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const bookRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ checkIn: day(120), checkOut: day(121), roomIds: [room.id, "bad-id"], guestCount: 1 });
    assert.equal(bookRes.status, 404);
    assert.match(bookRes.body.message, /one or more selected rooms do not exist/i);

    // URL-path ids keep their existing contract (404)
    const pathRes = await request.get("/lodges/not-a-uuid");
    assert.equal(pathRes.status, 404);
  });
});

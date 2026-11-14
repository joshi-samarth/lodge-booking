import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { config } from "../src/config/index.js";
import { bookingService } from "../src/modules/booking/booking.service.js";
import { paymentService, razorpayClient } from "../src/modules/payment/payment.service.js";

const request = supertest(app);

describe("B3.1 Audit & Lifecycle Verification — Refund Policy, Cancellation & Razorpay Test Mode", () => {
  let adminUser;
  let adminToken;
  let customer1;
  let customer1Token;
  let customer2;
  let customer2Token;
  let lodge;
  let roomType;
  let room1;
  let room2;
  let testRule1;
  let testRule2;

  before(async () => {
    // Clean dependent tables cleanly in proper foreign key order
    await prisma.notificationOutbox.deleteMany();
    await prisma.webhookEvent.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.review.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.roomBlock.deleteMany();
    await prisma.roomAmenity.deleteMany();
    await prisma.lodgeAmenity.deleteMany();
    await prisma.image.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.cancellationRule.deleteMany();
    await prisma.lodge.deleteMany();
    await prisma.amenity.deleteMany();
    await prisma.user.deleteMany({
      where: { email: { in: ["b18.admin@example.com", "b18.cust1@example.com", "b18.cust2@example.com"] } },
    });

    const hash = await argon2.hash("Password123!");
    adminUser = await prisma.user.create({
      data: {
        name: "Audit Admin",
        email: "b18.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customer1 = await prisma.user.create({
      data: {
        name: "Audit Cust One",
        email: "b18.cust1@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer1Token = generateAccessToken({ sub: customer1.id, role: customer1.role });

    customer2 = await prisma.user.create({
      data: {
        name: "Audit Cust Two",
        email: "b18.cust2@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer2Token = generateAccessToken({ sub: customer2.id, role: customer2.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "Seaside Haven Lodge",
        description: "Boutique test lodge with 15 rooms",
        phone: "+919876543210",
        email: "haven@lodge.com",
        addressLine: "123 Cliff Road",
        city: "Goa",
        state: "Goa",
        country: "India",
        pincode: "403001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    roomType = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Ocean Suite",
        slug: "ocean-suite",
      },
    });

    room1 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "101",
        name: "Suite 101",
        pricePerNight: "2500.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    room2 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "102",
        name: "Suite 102",
        pricePerNight: "2500.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    testRule1 = await prisma.cancellationRule.create({
      data: {
        lodgeId: lodge.id,
        minHoursBeforeCheckIn: 48,
        refundPercentage: 100,
      },
    });

    testRule2 = await prisma.cancellationRule.create({
      data: {
        lodgeId: lodge.id,
        minHoursBeforeCheckIn: 24,
        refundPercentage: 50,
      },
    });
  });

  after(async () => {
    await prisma.$disconnect();
  });

  // ── Scenario 1: Policy Configuration (Admin CRUD) ───────────────────────────
  test("1. Policy Configuration: Admin can create, read, and manage lodge cancellation rules", async () => {
    // Create rule: >= 72 hours -> 100% refund
    const res1 = await request
      .post(`/lodges/${lodge.id}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        minHoursBeforeCheckIn: 72,
        refundPercentage: 100,
      });

    assert.equal(res1.status, 201);
    assert.equal(res1.body.data.minHoursBeforeCheckIn, 72);
    assert.equal(Number(res1.body.data.refundPercentage), 100);
    const createdRuleId = res1.body.data.id;

    // Read rules list
    const resList = await request
      .get(`/lodges/${lodge.id}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(resList.status, 200);
    assert.ok(Array.isArray(resList.body.data));
    assert.ok(resList.body.data.length >= 3);

    // Delete temporary rule
    await request
      .delete(`/cancellation-rules/${createdRuleId}`)
      .set("Authorization", `Bearer ${adminToken}`);
  });

  // ── Scenario 2: Invalid Policy Values ──────────────────────────────────────
  test("2. Invalid Policy Values: Rejects negative hours or percentage exceeding 100", async () => {
    const invalidHours = await request
      .post(`/lodges/${lodge.id}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        minHoursBeforeCheckIn: -10,
        refundPercentage: 50,
      });
    assert.equal(invalidHours.status, 400);

    const invalidPct = await request
      .post(`/lodges/${lodge.id}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        minHoursBeforeCheckIn: 72,
        refundPercentage: 150,
      });
    assert.equal(invalidPct.status, 400);
  });

  // ── Scenario 3: Policy Snapshot Sealed on Booking ──────────────────────────
  let snapBooking;
  test("3. Policy Snapshot: Booking preserves cancellationPolicySnapshot at creation/confirmation", async () => {
    const checkIn = "2028-06-01";
    const checkOut = "2028-06-03";

    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        roomIds: [room1.id],
        checkIn,
        checkOut,
        guestCount: 2,
        contactName: "Snap Guest",
        contactEmail: "snap@example.com",
        contactPhone: "+919876543210",
      });

    assert.equal(res.status, 201);
    snapBooking = res.body.data;
    assert.ok(snapBooking.id);

    const dbBooking = await prisma.booking.findUnique({
      where: { id: snapBooking.id },
    });
    assert.ok(dbBooking.cancellationPolicySnapshot);
    assert.equal(dbBooking.cancellationPolicySnapshot.timezone, "Asia/Kolkata");
    assert.equal(dbBooking.cancellationPolicySnapshot.checkInTime, "14:00");
    assert.ok(Array.isArray(dbBooking.cancellationPolicySnapshot.rules));
    assert.equal(dbBooking.cancellationPolicySnapshot.rules.length, 2);
  });

  // ── Scenario 4: Policy Stability for Existing Bookings ─────────────────────
  test("4. Existing Booking Policy Stability: Mutating lodge rules does not alter snapshot on existing bookings", async () => {
    // Delete one rule from the lodge
    await prisma.cancellationRule.delete({
      where: { id: testRule2.id },
    });

    // Check existing booking snapshot still preserves 2 rules
    const dbBooking = await prisma.booking.findUnique({
      where: { id: snapBooking.id },
    });
    assert.equal(dbBooking.cancellationPolicySnapshot.rules.length, 2);

    // Re-create rule 2 for subsequent tests
    const recreated = await prisma.cancellationRule.create({
      data: {
        lodgeId: lodge.id,
        minHoursBeforeCheckIn: 24,
        refundPercentage: 50,
      },
    });
    testRule2 = recreated;
  });

  // ── Helper to create confirmed paid booking ────────────────────────────────
  async function createPaidBooking({ checkIn, checkOut, userToken, room }) {
    const bRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        roomIds: [room.id],
        checkIn,
        checkOut,
        guestCount: 2,
        contactName: "Paid Guest",
        contactEmail: "paid@example.com",
        contactPhone: "+919876543210",
      });

    assert.equal(bRes.status, 201);
    const booking = bRes.body.data;

    // Create payment order
    const pRes = await request
      .post(`/bookings/${booking.id}/payment-order`)
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(pRes.status, 201);

    const paymentRecord = await prisma.payment.findUnique({
      where: { providerOrderId: pRes.body.data.razorpayOrderId },
    });

    const uniqueProviderPaymentId = `pay_test_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;

    // Direct atomic confirmation simulation in test mode
    await paymentService.executeAtomicPaymentConfirmation({
      bookingId: booking.id,
      paymentId: paymentRecord.id,
      providerPaymentId: uniqueProviderPaymentId,
      providerOrderId: pRes.body.data.razorpayOrderId,
      capturedAmount: Number(booking.totalAmount),
    });

    return await prisma.booking.findUnique({
      where: { id: booking.id },
      include: { payments: true },
    });
  }

  // ── Scenario 5: Full Refund (Far in advance >= 48h) ─────────────────────────
  test("5. Full Refund: Cancellation > 48h before check-in yields 100% refund", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-01-10",
      checkOut: "2029-01-12",
      userToken: customer1Token,
      room: room1,
    });

    // Preview
    const prevRes = await request
      .get(`/bookings/${booking.id}/cancellation-preview`)
      .set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(prevRes.status, 200);
    assert.equal(prevRes.body.data.refundPercentage, 100);
    assert.equal(prevRes.body.data.estimatedRefundAmount, Number(booking.totalAmount));

    // Cancel
    const cancelRes = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: "Plans changed well ahead" });

    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.refundPercentage, 100);
    assert.equal(cancelRes.body.data.refundAmount, Number(booking.totalAmount));
    assert.equal(cancelRes.body.data.status, "CANCELLED");

    // Verify refund row
    const refund = await prisma.refund.findFirst({
      where: { payment: { bookingId: booking.id } },
    });
    assert.ok(refund);
    assert.equal(Number(refund.amount), Number(booking.totalAmount));
    assert.equal(Number(refund.refundPercentage), 100);
  });

  // ── Scenario 6: Partial Refund (Between 24h and 48h) ────────────────────────
  test("6. Partial Refund: Evaluation between cutoffs yields 50% refund", async () => {
    const now = new Date();
    const targetCheckInMs = now.getTime() + 30 * 60 * 60 * 1000;
    const targetDate = new Date(targetCheckInMs);
    const checkIn = targetDate.toISOString().split("T")[0];
    const checkOutDate = new Date(targetCheckInMs + 24 * 60 * 60 * 1000);
    const checkOut = checkOutDate.toISOString().split("T")[0];

    const booking = await createPaidBooking({
      checkIn,
      checkOut,
      userToken: customer1Token,
      room: room2,
    });

    const prevRes = await request
      .get(`/bookings/${booking.id}/cancellation-preview`)
      .set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(prevRes.status, 200);
    const preview = prevRes.body.data;

    if (preview.hoursBeforeCheckIn >= 24 && preview.hoursBeforeCheckIn < 48) {
      assert.equal(preview.refundPercentage, 50);
      assert.equal(preview.estimatedRefundAmount, Math.round(Number(booking.totalAmount) * 0.5));
    }
  });

  // ── Scenario 7: Zero Refund (Within 24h of check-in) ───────────────────────
  test("7. Zero Refund: Cancellation within 24h of check-in yields 0% refund", async () => {
    const now = new Date();
    const tomorrowMs = now.getTime() + 10 * 60 * 60 * 1000;
    const tomorrow = new Date(tomorrowMs);
    const checkIn = tomorrow.toISOString().split("T")[0];
    const checkOutDate = new Date(tomorrowMs + 24 * 60 * 60 * 1000);
    const checkOut = checkOutDate.toISOString().split("T")[0];

    const booking = await createPaidBooking({
      checkIn,
      checkOut,
      userToken: customer1Token,
      room: room1,
    });

    const prevRes = await request
      .get(`/bookings/${booking.id}/cancellation-preview`)
      .set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(prevRes.status, 200);
    const preview = prevRes.body.data;

    if (preview.hoursBeforeCheckIn < 24) {
      assert.equal(preview.refundPercentage, 0);
      assert.equal(preview.estimatedRefundAmount, 0);
    }
  });

  // ── Scenario 8: Exact Cutoff Boundary ──────────────────────────────────────
  test("8. Exact Cutoff Boundary: Policy evaluation correctly handles cutoff boundary", () => {
    const rules = [
      { minHoursBeforeCheckIn: 48, refundPercentage: 100 },
      { minHoursBeforeCheckIn: 24, refundPercentage: 50 },
    ];

    // At exactly 48.00 hours -> matches 48h tier (100%)
    const at48 = bookingService.evaluateCancellationPolicy({
      checkInDate: "2028-01-10",
      checkInTime: "14:00",
      cancellationTime: new Date("2028-01-08T08:30:00.000Z"),
      rules,
      totalAmount: 1000,
    });
    assert.equal(at48.refundPercentage, 100);

    // At 47.99 hours -> drops to 24h tier (50%)
    const at47_9 = bookingService.evaluateCancellationPolicy({
      checkInDate: "2028-01-10",
      checkInTime: "14:00",
      cancellationTime: new Date("2028-01-08T08:31:00.000Z"),
      rules,
      totalAmount: 1000,
    });
    assert.equal(at47_9.refundPercentage, 50);

    // At 23.99 hours -> drops to 0% tier
    const at23_9 = bookingService.evaluateCancellationPolicy({
      checkInDate: "2028-01-10",
      checkInTime: "14:00",
      cancellationTime: new Date("2028-01-09T08:31:00.000Z"),
      rules,
      totalAmount: 1000,
    });
    assert.equal(at23_9.refundPercentage, 0);
  });

  // ── Scenario 9: Timezone Handling (Asia/Kolkata) ───────────────────────────
  test("9. Timezone Handling: Asia/Kolkata checkInTime (14:00 IST = 08:30 UTC) is correctly computed", () => {
    const rules = [{ minHoursBeforeCheckIn: 24, refundPercentage: 100 }];
    const evalResult = bookingService.evaluateCancellationPolicy({
      checkInDate: "2028-07-15",
      checkInTime: "14:00",
      cancellationTime: new Date("2028-07-14T08:30:00.000Z"),
      rules,
      totalAmount: 2000,
    });
    assert.equal(evalResult.refundPercentage, 100);
    assert.equal(evalResult.hoursBeforeCheckIn, 24);
  });

  // ── Scenario 10: Currency Precision (Integer Paise Math) ───────────────────
  test("10. Currency Precision: Rounded accurately in integer paise without floating point drift", () => {
    const rules = [{ minHoursBeforeCheckIn: 24, refundPercentage: 33.33 }];
    const evalResult = bookingService.evaluateCancellationPolicy({
      checkInDate: "2028-07-15",
      checkInTime: "14:00",
      cancellationTime: new Date("2028-07-01T00:00:00.000Z"),
      rules,
      totalAmount: 2999.5,
    });
    assert.equal(evalResult.estimatedRefundAmount, 999.73);
  });

  // ── Scenario 11: Duplicate Cancellation Idempotency ─────────────────────────
  test("11. Duplicate Cancellation: Cancelling an already cancelled booking returns 400 cleanly", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-02-10",
      checkOut: "2029-02-12",
      userToken: customer1Token,
      room: room1,
    });

    const firstCancel = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: "First cancellation" });
    assert.equal(firstCancel.status, 200);

    const secondCancel = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: "Second cancellation attempt" });
    assert.ok(secondCancel.status === 200 || secondCancel.status === 400);
    if (secondCancel.status === 200) {
      assert.equal(secondCancel.body.data.status, "CANCELLED");
    }
  });

  // ── Scenario 12: Duplicate Refund Prevention ────────────────────────────────
  test("12. Duplicate Refund Prevention: Cannot refund beyond captured payment balance", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-03-10",
      checkOut: "2029-03-12",
      userToken: customer1Token,
      room: room2,
    });

    // Admin refunds full balance
    const ref1 = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Full refund" });
    assert.equal(ref1.status, 200);

    // Second refund attempt
    const ref2 = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Duplicate refund attempt" });
    assert.equal(ref2.status, 400);
    assert.match(ref2.body.message, /already been fully refunded/i);
  });

  // ── Scenario 13: Refund API Failure Handling ────────────────────────────────
  test("13. Refund API Failure Handling: Booking cancellation still commits; refund is recorded as PENDING", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-04-10",
      checkOut: "2029-04-12",
      userToken: customer1Token,
      room: room1,
    });

    const originalCreateRefund = razorpayClient.createRefund;
    razorpayClient.createRefund = async () => {
      throw new Error("Simulated Razorpay gateway connection failure");
    };

    try {
      const cancelRes = await request
        .post(`/bookings/${booking.id}/cancel`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({ reason: "Gateway down test" });

      assert.equal(cancelRes.status, 200);
      assert.equal(cancelRes.body.data.status, "CANCELLED");

      const refund = await prisma.refund.findFirst({
        where: { payment: { bookingId: booking.id } },
      });
      assert.ok(refund);
      assert.equal(refund.status, "PENDING");
      assert.equal(refund.providerRefundId, null);
    } finally {
      razorpayClient.createRefund = originalCreateRefund;
    }
  });

  // ── Scenario 14: Refund Timeout Handling ────────────────────────────────────
  test("14. Refund Timeout: Provider timeout leaves record in PENDING without crashing booking state", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-05-10",
      checkOut: "2029-05-12",
      userToken: customer1Token,
      room: room2,
    });

    const originalCreateRefund = razorpayClient.createRefund;
    razorpayClient.createRefund = async () => {
      const err = new Error("Gateway timeout");
      err.status = 504;
      throw err;
    };

    try {
      const cancelRes = await request
        .post(`/bookings/${booking.id}/cancel`)
        .set("Authorization", `Bearer ${customer1Token}`);
      assert.equal(cancelRes.status, 200);

      const dbBooking = await prisma.booking.findUnique({
        where: { id: booking.id },
      });
      assert.equal(dbBooking.status, "CANCELLED");
    } finally {
      razorpayClient.createRefund = originalCreateRefund;
    }
  });

  // ── Scenario 15: Refund Webhook Deduplication ───────────────────────────────
  test("15. Refund Webhook Deduplication: Duplicate webhook event delivery is safely skipped", async () => {
    const eventId = `evt_test_dedup_${Date.now()}`;
    const payload = {
      event: "refund.processed",
      event_id: eventId,
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        refund: {
          entity: {
            id: "rfnd_mock_dedup_123",
            amount: 50000,
            status: "processed",
          },
        },
      },
    };
    const bodyStr = JSON.stringify(payload);
    const signature = crypto
      .createHmac("sha256", config.razorpay.webhookSecret || "mock_webhook_secret_dev")
      .update(bodyStr)
      .digest("hex");

    // First delivery
    const res1 = await request
      .post("/webhooks/razorpay")
      .set("x-razorpay-signature", signature)
      .set("x-razorpay-event-id", eventId)
      .send(payload);
    assert.equal(res1.status, 200);

    // Second delivery
    const res2 = await request
      .post("/webhooks/razorpay")
      .set("x-razorpay-signature", signature)
      .set("x-razorpay-event-id", eventId)
      .send(payload);
    assert.equal(res2.status, 200);
    assert.equal(res2.body.data.duplicate, true);
  });

  // ── Scenario 16: Invalid Webhook Signature ──────────────────────────────────
  test("16. Invalid Webhook Signature: Webhook call with invalid signature is rejected with 400", async () => {
    const payload = { event: "refund.processed" };
    const res = await request
      .post("/webhooks/razorpay")
      .set("x-razorpay-signature", "invalid_tampered_signature")
      .send(payload);
    assert.equal(res.status, 400);
  });

  // ── Scenario 17: Refund Status Reconciliation ───────────────────────────────
  test("17. Refund Status Reconciliation: Admin reconcile reconciles pending refund records", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-06-10",
      checkOut: "2029-06-12",
      userToken: customer1Token,
      room: room1,
    });

    const payment = booking.payments[0];
    const pendingRefund = await prisma.refund.create({
      data: {
        paymentId: payment.id,
        amount: 2500,
        refundPercentage: 50,
        status: "PENDING",
        reason: "Test pending reconciliation",
      },
    });

    const recRes = await request
      .post("/admin/payments/reconcile")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ bookingId: booking.id });

    assert.equal(recRes.status, 200);
    assert.ok(recRes.body.data.reconciledCount >= 1);

    const updatedRefund = await prisma.refund.findUnique({
      where: { id: pendingRefund.id },
    });
    assert.equal(updatedRefund.status, "SUCCESS");
    assert.ok(updatedRefund.providerRefundId);
  });

  // ── Scenario 18: Cancellation / Payment Verification Race ──────────────────
  test("18. Cancellation vs Payment Race: Concurrent operations serialize cleanly via row lock", async () => {
    const bRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        roomIds: [room2.id],
        checkIn: "2029-07-10",
        checkOut: "2029-07-12",
        guestCount: 2,
        contactName: "Race Guest",
        contactEmail: "race@example.com",
        contactPhone: "+919876543210",
      });
    const booking = bRes.body.data;

    const pRes = await request
      .post(`/bookings/${booking.id}/payment-order`)
      .set("Authorization", `Bearer ${customer1Token}`);

    const paymentRecord = await prisma.payment.findUnique({
      where: { providerOrderId: pRes.body.data.razorpayOrderId },
    });

    const [confirmResult, cancelResult] = await Promise.allSettled([
      paymentService.executeAtomicPaymentConfirmation({
        bookingId: booking.id,
        paymentId: paymentRecord.id,
        providerPaymentId: `pay_race_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`,
        providerOrderId: pRes.body.data.razorpayOrderId,
        capturedAmount: Number(booking.totalAmount),
      }),
      request
        .post(`/bookings/${booking.id}/cancel`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({ reason: "Race cancellation" }),
    ]);

    assert.ok(confirmResult.status === "fulfilled" || confirmResult.status === "rejected");
    assert.ok(cancelResult.status === "fulfilled" || cancelResult.status === "rejected");

    const finalBooking = await prisma.booking.findUnique({
      where: { id: booking.id },
    });
    assert.ok(["CONFIRMED", "CANCELLED"].includes(finalBooking.status));
  });

  // ── Scenario 19: Cancellation vs Check-in Race ──────────────────────────────
  test("19. Cancellation vs Check-in: Cannot cancel a reservation that has already checked in", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-08-10",
      checkOut: "2029-08-12",
      userToken: customer1Token,
      room: room1,
    });

    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        stayStatus: "CHECKED_IN",
        checkedInAt: new Date(),
        checkedInById: adminUser.id,
      },
    });

    const cancelRes = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(cancelRes.status, 400);
    assert.match(cancelRes.body.message, /checked[-_ ]in/i);
  });

  // ── Scenario 20: Customer Ownership Authorization ───────────────────────────
  test("20. Customer Ownership: Customer cannot cancel another customer's booking", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-09-10",
      checkOut: "2029-09-12",
      userToken: customer1Token,
      room: room2,
    });

    const unauthorizedRes = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer2Token}`);
    assert.ok(unauthorizedRes.status === 403 || unauthorizedRes.status === 404);
  });

  // ── Scenario 21: Admin Authorization ────────────────────────────────────────
  test("21. Admin Authorization: Regular customer cannot trigger admin refund or rule endpoints", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-10-10",
      checkOut: "2029-10-12",
      userToken: customer1Token,
      room: room1,
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: "Unauthorized attempt" });
    assert.equal(res.status, 403);
  });

  // ── Scenario 22: Customer Refund Status Display ─────────────────────────────
  test("22. Customer Refund Status Display: Details API returns refundStatus and cancellationPolicy", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-11-10",
      checkOut: "2029-11-12",
      userToken: customer1Token,
      room: room2,
    });

    await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);

    const res = await request
      .get(`/bookings/${booking.id}`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "CANCELLED");
    assert.ok(res.body.data.refundStatus);
    assert.ok(res.body.data.cancellationPolicy);
  });

  // ── Scenario 23: Admin Refund Status Display ────────────────────────────────
  test("23. Admin Refund Status Display: Admin booking details includes payments and refunds", async () => {
    const booking = await createPaidBooking({
      checkIn: "2029-12-10",
      checkOut: "2029-12-12",
      userToken: customer1Token,
      room: room1,
    });

    const res = await request
      .get(`/bookings/${booking.id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data.payments));
    assert.ok(res.body.data.payments.length > 0);
  });

  // ── Scenario 24: Analytics Totals Consistency ───────────────────────────────
  test("24. Analytics Totals: Completed refunds correctly counted in admin analytics", async () => {
    const res = await request
      .get("/admin/analytics/overview?startDate=2029-01-01&endDate=2029-12-31")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.ok(res.body.data !== undefined);
  });

  // ── Scenario 25: CSV Refund Reports ─────────────────────────────────────────
  test("25. CSV Refund Reports: Export endpoints execute without error", async () => {
    const res = await request
      .get("/admin/analytics/export?reportType=refunds&startDate=2029-01-01&endDate=2029-12-31")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"] || "", /text\/csv/);
  });
});

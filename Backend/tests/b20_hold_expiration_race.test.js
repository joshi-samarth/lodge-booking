import { futureDate } from "./helpers/testDates.js";
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { bookingService } from "../src/modules/booking/booking.service.js";
import { holdExpirationWorker } from "../src/services/holdExpirationWorker.js";
import { paymentService, razorpayClient } from "../src/modules/payment/payment.service.js";
import { availabilityService } from "../src/modules/availability/availability.service.js";

const request = supertest(app);

describe("B20 Hold Expiration, Release, and Payment Race Safety Suite", () => {
  let customerA;
  let tokenA;
  let customerB;
  let tokenB;
  let adminUser;
  let adminToken;
  let lodge;
  let roomType;
  let room101;
  let room102;

  let emailA;
  let emailB;
  let adminEmail;

  before(async () => {
    const hash = await argon2.hash("Password123!");
    const runId = Date.now();
    emailA = `b20.custA.${runId}@example.com`;
    emailB = `b20.custB.${runId}@example.com`;
    adminEmail = `b20.admin.${runId}@example.com`;

    adminUser = await prisma.user.create({
      data: {
        name: "B20 Admin",
        email: adminEmail,
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customerA = await prisma.user.create({
      data: {
        name: "B20 Customer A",
        email: emailA,
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    tokenA = generateAccessToken({ sub: customerA.id, role: customerA.role });

    customerB = await prisma.user.create({
      data: {
        name: "B20 Customer B",
        email: emailB,
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    tokenB = generateAccessToken({ sub: customerB.id, role: customerB.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "B20 Grand Luxury Lodge",
        description: "B20 Luxury Lodge for race and hold testing",
        phone: "+919876543999",
        email: "luxuryb20@lodge.com",
        addressLine: "456 Luxury Road",
        city: "Jaipur",
        state: "Rajasthan",
        country: "India",
        pincode: "302001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    roomType = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Deluxe Suite B20",
        slug: `deluxe-b20-${Date.now()}`,
      },
    });

    room101 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: `B20-101-${Date.now().toString().slice(-4)}`,
        name: "Room 101 Suite",
        pricePerNight: 2000,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    room102 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: `B20-102-${Date.now().toString().slice(-4)}`,
        name: "Room 102 Suite",
        pricePerNight: 2500,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    holdExpirationWorker.stop();
  });

  test("1. Customer A creates a 6-minute hold: expiresAt is authoritative server time + 6 mins", async () => {
    const beforeNow = Date.now();
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        checkIn: futureDate("2026-11-01"),
        checkOut: futureDate("2026-11-03"),
        roomIds: [room101.id],
        guestCount: 2,
        contactName: "Customer A",
        contactEmail: "b20.custA@example.com",
        contactPhone: "+919876543210",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, "PENDING");

    const expiresAtMs = new Date(res.body.data.expiresAt).getTime();
    const expectedApproxMin = beforeNow + 5 * 60 * 1000;
    const expectedApproxMax = beforeNow + 7 * 60 * 1000;
    assert.ok(
      expiresAtMs >= expectedApproxMin && expiresAtMs <= expectedApproxMax,
      `expiresAt should be ~6 minutes in future: ${res.body.data.expiresAt}`
    );
  });

  test("2. Hold Owner can resume checkout: reuses existing valid hold without resetting timer or 409", async () => {
    // Customer A refreshes or reopens checkout with the exact same rooms and dates
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        checkIn: futureDate("2026-11-01"),
        checkOut: futureDate("2026-11-03"),
        roomIds: [room101.id],
        guestCount: 2,
        contactName: "Customer A",
        contactEmail: "b20.custA@example.com",
        contactPhone: "+919876543210",
      });

    // Should return 200 or 201 reusing the hold
    assert.ok(res.status === 200 || res.status === 201, `Expected 200/201 but got ${res.status}`);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, "PENDING");

    // Creating payment order reuses existing or creates successfully for hold owner
    const orderRes = await request
      .post(`/bookings/${res.body.data.id}/payment-order`)
      .set("Authorization", `Bearer ${tokenA}`);

    assert.equal(orderRes.status, 201);
    assert.ok(orderRes.body.data.razorpayOrderId);
  });

  test("3. Other Customer B is BLOCKED from overlapping dates during Customer A's active hold", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        checkIn: futureDate("2026-11-02"), // overlaps 2026-11-01 to 2026-11-03
        checkOut: futureDate("2026-11-04"),
        roomIds: [room101.id],
        guestCount: 2,
        contactName: "Customer B",
        contactEmail: "b20.custB@example.com",
        contactPhone: "+919876543211",
      });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
    assert.ok(res.body.message.includes("no longer available") || res.body.message.includes("not available"));
  });

  test("4. Public room availability search excludes rooms with active unpaid holds", async () => {
    const availRes = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-11-01"),
        checkOut: futureDate("2026-11-03"),
        adults: 2,
      });

    assert.equal(availRes.status, 200);
    const rooms = availRes.body.data.rooms || [];
    const found101 = rooms.find((r) => r.id === room101.id);
    assert.equal(found101, undefined, "Room 101 must NOT be shown as available while active hold exists");
  });

  test("5. Expired unpaid hold does NOT block availability, even BEFORE cleanup worker runs", async () => {
    // Manually backdate Customer A's booking expiresAt to the past (simulating 10 minutes elapsed)
    const bookingA = await prisma.booking.findFirst({
      where: { userId: customerA.id, status: "PENDING" },
    });
    assert.ok(bookingA, "Booking A must exist");

    await prisma.booking.update({
      where: { id: bookingA.id },
      data: { expiresAt: new Date(Date.now() - 5000) }, // 5 seconds in the past
    });

    // Public availability query should now see Room 101 as AVAILABLE even though status is still PENDING in DB!
    const availRes = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-11-01"),
        checkOut: futureDate("2026-11-03"),
        adults: 2,
      });

    assert.equal(availRes.status, 200);
    const rooms = availRes.body.data.rooms || [];
    const found101 = rooms.find((r) => r.id === room101.id);
    assert.ok(found101, "Room 101 MUST be available immediately after expiration timestamp has passed");
  });

  test("6. Customer B can now create a hold for the exact same room and dates without admin intervention", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        checkIn: futureDate("2026-11-01"),
        checkOut: futureDate("2026-11-03"),
        roomIds: [room101.id],
        guestCount: 2,
        contactName: "Customer B",
        contactEmail: "b20.custB@example.com",
        contactPhone: "+919876543211",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, "PENDING");
  });

  test("7. Cleanup worker marks expired holds as CANCELLED with audit reason idempotently", async () => {
    // The previous booking A was expired. Run processBatch on holdExpirationWorker
    const batchResult = await holdExpirationWorker.processBatch();
    assert.ok(batchResult.expiredCount >= 1, "Should have expired at least 1 booking");

    // Verify booking A status
    const bookingA = await prisma.booking.findFirst({
      where: { userId: customerA.id },
      orderBy: { createdAt: "desc" },
    });
    assert.equal(bookingA.status, "CANCELLED");
    assert.equal(bookingA.cancellationReason, "Reservation hold expired automatically due to payment timeout");

    // Running again must be idempotent and return 0
    const repeatResult = await holdExpirationWorker.processBatch();
    assert.equal(repeatResult.expiredCount, 0, "Repeated cleanup must be idempotent");
  });

  // Changed 2026-11-13 (audit C1): a failed attempt used to cancel the hold, but Razorpay lets the guest retry on
  // the same order, so the retry was charged and then refunded. The hold now survives until it expires.
  test("8. Failed payment attempt keeps the hold (guest can retry); the room is released when the hold expires", async () => {
    // Customer A creates a new hold on Room 102
    const resHold = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        checkIn: futureDate("2026-11-10"),
        checkOut: futureDate("2026-11-12"),
        roomIds: [room102.id],
        guestCount: 2,
      });

    assert.equal(resHold.status, 201);
    const bookingId = resHold.body.data.id;

    // Create payment order
    const orderRes = await request
      .post(`/bookings/${bookingId}/payment-order`)
      .set("Authorization", `Bearer ${tokenA}`);

    assert.equal(orderRes.status, 201);
    const orderId = orderRes.body.data.razorpayOrderId;

    // Simulate definitive failure reported via POST /payments/failure
    const failRes = await request
      .post("/payments/failure")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        razorpay_order_id: orderId,
        error_description: "Payment failed: Insufficient funds in bank account",
      });

    assert.equal(failRes.status, 200);
    assert.equal(failRes.body.data.released, false);
    assert.equal(failRes.body.data.retryable, true);

    // The hold is still PENDING, so the guest can retry
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    assert.equal(booking.status, "PENDING");

    // ...and nobody else can take Room 102 while it is held
    const resBlocked = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        checkIn: futureDate("2026-11-10"),
        checkOut: futureDate("2026-11-12"),
        roomIds: [room102.id],
        guestCount: 2,
      });
    assert.equal(resBlocked.status, 409);

    // Once the hold expires, Customer B can hold Room 102
    await prisma.booking.update({ where: { id: bookingId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const resB = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        checkIn: futureDate("2026-11-10"),
        checkOut: futureDate("2026-11-12"),
        roomIds: [room102.id],
        guestCount: 2,
      });

    assert.equal(resB.status, 201);
  });

  test("9. Multi-room hold expires atomically releasing all physical rooms together", async () => {
    // Customer A holds both Room 101 and Room 102

    // Customer A holds both Room 101 and Room 102
    const multiRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        checkIn: futureDate("2026-11-15"),
        checkOut: futureDate("2026-11-17"),
        roomIds: [room101.id, room102.id],
        guestCount: 4,
      });

    assert.equal(multiRes.status, 201);
    const multiBookingId = multiRes.body.data.id;

    // Both rooms should be blocked
    const availBlocked = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-15"), checkOut: futureDate("2026-11-17"), adults: 2 });
    const blockedRooms = (availBlocked.body.data.rooms || []).filter(
      (r) => r.id === room101.id || r.id === room102.id
    );
    assert.equal(blockedRooms.length, 0, "Both rooms must be blocked during multi-room hold");

    // Expire the hold
    await prisma.booking.update({
      where: { id: multiBookingId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    // Both rooms must immediately become available together
    const availFree = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-15"), checkOut: futureDate("2026-11-17"), adults: 2 });
    const freeRooms = (availFree.body.data.rooms || []).filter(
      (r) => r.id === room101.id || r.id === room102.id
    );
    assert.equal(freeRooms.length, 2, "Both rooms must be released atomically when multi-room hold expires");
  });

  test("10. Payment success before expiry confirms the booking cleanly", async () => {
    const resHold = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        checkIn: futureDate("2026-11-20"),
        checkOut: futureDate("2026-11-22"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(resHold.status, 201);
    const bookingId = resHold.body.data.id;

    const orderRes = await request
      .post(`/bookings/${bookingId}/payment-order`)
      .set("Authorization", `Bearer ${tokenA}`);

    const orderId = orderRes.body.data.razorpayOrderId;

    // Execute atomic confirmation
    const payment = await prisma.payment.findUnique({ where: { providerOrderId: orderId } });
    const confirmResult = await paymentService.executeAtomicPaymentConfirmation({
      bookingId,
      paymentId: payment.id,
      providerPaymentId: `pay_test_${Date.now()}`,
      providerOrderId: orderId,
      capturedAmount: 4000,
    });

    assert.equal(confirmResult.success, true);
    assert.equal(confirmResult.bookingStatus, "CONFIRMED");

    // Confirmed booking is never released by hold cleanup worker
    await holdExpirationWorker.processBatch();
    const updated = await prisma.booking.findUnique({ where: { id: bookingId } });
    assert.equal(updated.status, "CONFIRMED", "Confirmed booking must never be released by hold cleanup");
  });

  test("11. Late Payment Race: Late payment does NOT double-book if room was taken; queues full refund", async () => {
    // Scenario:
    // 1. Customer A had held Room 102 for Nov 25-27, but hold expired.
    // 2. Customer B held and confirmed Room 102 for Nov 25-27.
    // 3. Customer A's late payment arrives.
    // Verify Customer A is NOT confirmed, and 100% refund is queued!

    // 1. Customer A hold
    const holdA = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        checkIn: futureDate("2026-11-25"),
        checkOut: futureDate("2026-11-27"),
        roomIds: [room102.id],
        guestCount: 2,
      });
    const bookingAId = holdA.body.data.id;
    const orderARes = await request
      .post(`/bookings/${bookingAId}/payment-order`)
      .set("Authorization", `Bearer ${tokenA}`);
    const orderAId = orderARes.body.data.razorpayOrderId;

    // Expire Customer A's hold
    await prisma.booking.update({
      where: { id: bookingAId },
      data: { expiresAt: new Date(Date.now() - 10000), status: "CANCELLED", cancellationReason: "Reservation hold expired" },
    });

    // 2. Customer B books and confirms Room 102
    const holdB = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        checkIn: futureDate("2026-11-25"),
        checkOut: futureDate("2026-11-27"),
        roomIds: [room102.id],
        guestCount: 2,
      });
    assert.equal(holdB.status, 201);
    const bookingBId = holdB.body.data.id;
    const orderBRes = await request
      .post(`/bookings/${bookingBId}/payment-order`)
      .set("Authorization", `Bearer ${tokenB}`);
    const orderBId = orderBRes.body.data.razorpayOrderId;
    const paymentB = await prisma.payment.findUnique({ where: { providerOrderId: orderBId } });

    await paymentService.executeAtomicPaymentConfirmation({
      bookingId: bookingBId,
      paymentId: paymentB.id,
      providerPaymentId: `pay_b_${Date.now()}`,
      providerOrderId: orderBId,
      capturedAmount: 5000,
    });

    // 3. Late payment arrives for Customer A
    const paymentA = await prisma.payment.findUnique({ where: { providerOrderId: orderAId } });
    const lateConfirmResult = await paymentService.executeAtomicPaymentConfirmation({
      bookingId: bookingAId,
      paymentId: paymentA.id,
      providerPaymentId: `pay_a_late_${Date.now()}`,
      providerOrderId: orderAId,
      capturedAmount: 5000,
    });

    // Verify Customer A was NOT confirmed
    assert.equal(lateConfirmResult.success, false);
    assert.equal(lateConfirmResult.isLatePayment, true);
    assert.equal(lateConfirmResult.inventoryUnavailable, true);

    const bookingAFinal = await prisma.booking.findUnique({ where: { id: bookingAId } });
    assert.notEqual(bookingAFinal.status, "CONFIRMED", "Expired booking must NOT be confirmed if room was reallocated");

    // Verify refund record created
    const refund = await prisma.refund.findFirst({ where: { paymentId: paymentA.id } });
    assert.ok(refund, "Refund record must be created for unallocatable late payment");
    assert.equal(Number(refund.amount), 5000);
    assert.equal(Number(refund.refundPercentage), 100);
  });

  test("12. Half-open date range interval [checkIn, checkOut) is respected", async () => {
    // Room 101 is booked for Nov 20 to Nov 22.
    // Booking on checkOut day (Nov 22 to Nov 24) must be ALLOWED under [checkIn, checkOut)!
    const resBackToBack = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        checkIn: futureDate("2026-11-22"), // starts exactly on Nov 22
        checkOut: futureDate("2026-11-24"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(resBackToBack.status, 201, "Back-to-back booking on checkout date boundary must succeed");
  });
});

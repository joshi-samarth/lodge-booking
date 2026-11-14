import { futureDate } from "./helpers/testDates.js";
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { generateAccessToken } from "../src/utils/token.js";
import { bookingService } from "../src/modules/booking/booking.service.js";
import { config } from "../src/config/index.js";

const request = supertest(app);

describe("Day 6 — Backend B3: Concurrency, Multi-Room Atomicity & Payment Reliability Suite", () => {
  let adminUser;
  let adminToken;
  let customerUser1;
  let customerToken1;
  let customerUser2;
  let customerToken2;
  let customerUser3;
  let customerToken3;

  let testLodge;
  let testRoomType;
  let testRoom101;
  let testRoom102;
  let testRoom103;

  const testEmailPrefix = "b3_concurrency_test";

  const cleanup = async () => {
    try {
      const users = await prisma.user.findMany({
        where: { email: { contains: testEmailPrefix } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);

      if (userIds.length > 0) {
        await prisma.idempotencyKey.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.webhookEvent.deleteMany({
          where: { eventId: { contains: testEmailPrefix } },
        });
        await prisma.notificationOutbox.deleteMany({
          where: { recipientEmail: { contains: testEmailPrefix } },
        });
        await prisma.refund.deleteMany({
          where: { payment: { booking: { userId: { in: userIds } } } },
        });
        await prisma.payment.deleteMany({
          where: { booking: { userId: { in: userIds } } },
        });
        await prisma.bookingRoom.deleteMany({
          where: { booking: { userId: { in: userIds } } },
        });
        await prisma.booking.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }

      if (testLodge) {
        await prisma.roomBlock.deleteMany({
          where: { room: { lodgeId: testLodge.id } },
        });
        await prisma.bookingRoom.deleteMany({
          where: { room: { lodgeId: testLodge.id } },
        });
        await prisma.room.deleteMany({ where: { lodgeId: testLodge.id } });
        await prisma.roomType.deleteMany({ where: { lodgeId: testLodge.id } });
        await prisma.cancellationRule.deleteMany({ where: { lodgeId: testLodge.id } });
        await prisma.lodge.delete({ where: { id: testLodge.id } });
      }
    } catch {
      // ignore during cleanup
    }
  };

  before(async () => {
    await cleanup();

    // 1. Create Lodge
    testLodge = await prisma.lodge.create({
      data: {
        name: "B3 Concurrency Test Lodge",
        description: "Lodge for testing concurrency and atomicity",
        phone: "+919876543210",
        email: `${testEmailPrefix}@lodge.com`,
        addressLine: "100 Concurrency Rd",
        city: "Bengaluru",
        state: "Karnataka",
        country: "India",
        pincode: "560001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    // 2. Cancellation Rule (100% refund up to 24h before)
    await prisma.cancellationRule.create({
      data: {
        lodgeId: testLodge.id,
        minHoursBeforeCheckIn: 24,
        refundPercentage: 100.0,
      },
    });

    // 3. Room Type
    testRoomType = await prisma.roomType.create({
      data: {
        lodgeId: testLodge.id,
        name: "Deluxe Suite",
        slug: `deluxe-b3-${Date.now()}`,
      },
    });

    // 4. Physical Rooms
    testRoom101 = await prisma.room.create({
      data: {
        lodgeId: testLodge.id,
        roomTypeId: testRoomType.id,
        roomNumber: "C-101",
        name: "Suite 101",
        pricePerNight: 2000.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    testRoom102 = await prisma.room.create({
      data: {
        lodgeId: testLodge.id,
        roomTypeId: testRoomType.id,
        roomNumber: "C-102",
        name: "Suite 102",
        pricePerNight: 2500.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    testRoom103 = await prisma.room.create({
      data: {
        lodgeId: testLodge.id,
        roomTypeId: testRoomType.id,
        roomNumber: "C-103",
        name: "Suite 103",
        pricePerNight: 3000.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    // 5. Users
    adminUser = await prisma.user.create({
      data: {
        name: "Admin User",
        email: `${testEmailPrefix}_admin@example.com`,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customerUser1 = await prisma.user.create({
      data: {
        name: "Customer A",
        email: `${testEmailPrefix}_cust1@example.com`,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken1 = generateAccessToken({ sub: customerUser1.id, role: customerUser1.role });

    customerUser2 = await prisma.user.create({
      data: {
        name: "Customer B",
        email: `${testEmailPrefix}_cust2@example.com`,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken2 = generateAccessToken({ sub: customerUser2.id, role: customerUser2.role });

    customerUser3 = await prisma.user.create({
      data: {
        name: "Customer C",
        email: `${testEmailPrefix}_cust3@example.com`,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken3 = generateAccessToken({ sub: customerUser3.id, role: customerUser3.role });
  });

  after(async () => {
    await cleanup();
  });

  // --------------------------------------------------------------------------
  // PHASE 2: SAME-ROOM CONCURRENCY TEST
  // --------------------------------------------------------------------------

  test("Phase 2: Two concurrent customers competing for the same room -> exactly 1 succeeds, 1 receives 409", async () => {
    const dates = { checkIn: futureDate("2026-11-01"), checkOut: futureDate("2026-11-03") };

    const [res1, res2] = await Promise.all([
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customerToken1}`)
        .send({ ...dates, roomIds: [testRoom101.id], guestCount: 2 }),
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customerToken2}`)
        .send({ ...dates, roomIds: [testRoom101.id], guestCount: 2 }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [201, 409], "Expected exactly one 201 Created and one 409 Conflict");

    const conflictRes = res1.status === 409 ? res1 : res2;
    assert.match(conflictRes.body.message, /no longer available/);

    // Verify DB integrity: exactly 1 active booking exists for testRoom101
    const activeBookings = await prisma.bookingRoom.findMany({
      where: {
        roomId: testRoom101.id,
        booking: {
          checkInDate: new Date(`${futureDate("2026-11-01")}T00:00:00.000Z`),
          checkOutDate: new Date(`${futureDate("2026-11-03")}T00:00:00.000Z`),
          status: { in: ["PENDING", "CONFIRMED"] },
        },
      },
    });
    assert.equal(activeBookings.length, 1, "Database must contain exactly 1 active booking room allocation");
  });

  // --------------------------------------------------------------------------
  // PHASE 3: HIGH-CONTENTION BOOKING TEST
  // --------------------------------------------------------------------------

  test("Phase 3: 10 concurrent requests competing for the exact same physical room -> exactly 1 wins, 9 receive 409", async () => {
    const dates = { checkIn: futureDate("2026-11-05"), checkOut: futureDate("2026-11-08") };
    const concurrency = 10;

    const contenderTokens = await Promise.all(
      Array.from({ length: concurrency }, async (_, i) => {
        const u = await prisma.user.create({
          data: {
            name: `Contender ${i + 1}`,
            email: `${testEmailPrefix}_p3_contender_${i}_${Date.now()}@example.com`,
            role: "CUSTOMER",
            emailVerified: true,
          },
        });
        return generateAccessToken({ sub: u.id, role: u.role });
      })
    );

    const attempts = Array.from({ length: concurrency }, (_, i) =>
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${contenderTokens[i]}`)
        .set("X-Forwarded-For", `192.168.2.${i + 1}`)
        .send({
          ...dates,
          roomIds: [testRoom102.id],
          guestCount: 2,
          contactName: `High Contender ${i + 1}`,
          contactEmail: `${testEmailPrefix}_contender${i}@example.com`,
        })
    );

    const results = await Promise.all(attempts);
    const successList = results.filter((r) => r.status === 201);
    const conflictList = results.filter((r) => r.status === 409);
    const serverErrorList = results.filter((r) => r.status === 500);

    assert.equal(successList.length, 1, "Exactly one request must succeed");
    assert.equal(conflictList.length, 9, "Remaining 9 requests must receive 409 conflict");
    assert.equal(serverErrorList.length, 0, "Zero 500 server crashes allowed");

    // Verify DB state
    const activeAllocations = await prisma.bookingRoom.findMany({
      where: {
        roomId: testRoom102.id,
        booking: {
          checkInDate: new Date(`${futureDate("2026-11-05")}T00:00:00.000Z`),
          checkOutDate: new Date(`${futureDate("2026-11-08")}T00:00:00.000Z`),
          status: { in: ["PENDING", "CONFIRMED"] },
        },
      },
    });
    assert.equal(activeAllocations.length, 1, "Must have exactly 1 active booking allocation");
  });

  // --------------------------------------------------------------------------
  // PHASE 4: MULTI-ROOM ATOMICITY
  // --------------------------------------------------------------------------

  test("Phase 4: Multi-room atomicity: Customer A wants [101, 102], Customer B wants [102] -> never partial allocation", async () => {
    const dates = { checkIn: futureDate("2026-11-12"), checkOut: futureDate("2026-11-15") };

    const [resA, resB] = await Promise.all([
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customerToken1}`)
        .send({ ...dates, roomIds: [testRoom101.id, testRoom102.id], guestCount: 4 }),
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customerToken2}`)
        .send({ ...dates, roomIds: [testRoom102.id], guestCount: 2 }),
    ]);

    if (resA.status === 201) {
      // Customer A won: must have received both rooms
      assert.equal(resA.body.data.rooms.length, 2);
      assert.equal(resB.status, 409, "Customer B must fail because room 102 is taken");
    } else {
      // Customer B won: Customer A must have completely failed (0 rooms allocated)
      assert.equal(resB.status, 201);
      assert.equal(resA.status, 409, "Customer A must fail completely");
      // Check that Room 101 was not partially booked for Customer A
      const partialBooking = await prisma.bookingRoom.findFirst({
        where: {
          roomId: testRoom101.id,
          booking: {
            checkInDate: new Date(`${futureDate("2026-11-12")}T00:00:00.000Z`),
            status: { in: ["PENDING", "CONFIRMED"] },
          },
        },
      });
      assert.equal(partialBooking, null, "Room 101 must not have been partially allocated");
    }
  });

  test("Phase 4: Inverted lock ordering: Customer A [101, 102] vs Customer B [102, 101] succeeds without deadlock", async () => {
    const dates = { checkIn: futureDate("2026-11-18"), checkOut: futureDate("2026-11-20") };

    const [res1, res2] = await Promise.all([
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customerToken1}`)
        .send({ ...dates, roomIds: [testRoom101.id, testRoom102.id], guestCount: 4 }),
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customerToken2}`)
        .send({ ...dates, roomIds: [testRoom102.id, testRoom101.id], guestCount: 4 }), // reversed order!
    ]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [201, 409], "Deterministic lock ordering must prevent deadlocks");
  });

  // --------------------------------------------------------------------------
  // PHASE 5: DATE OVERLAP CORRECTNESS
  // --------------------------------------------------------------------------

  test("Phase 5: Adjacent checkout boundary [Nov 22-24) and [Nov 24-26) do NOT conflict", async () => {
    // Booking 1: Nov 22 to Nov 24
    const res1 = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .send({
        checkIn: futureDate("2026-11-22"),
        checkOut: futureDate("2026-11-24"),
        roomIds: [testRoom103.id],
        guestCount: 2,
      });
    assert.equal(res1.status, 201);

    // Booking 2: Nov 24 to Nov 26 (starts exactly on Booking 1 checkout date)
    const res2 = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken2}`)
      .send({
        checkIn: futureDate("2026-11-24"),
        checkOut: futureDate("2026-11-26"),
        roomIds: [testRoom103.id],
        guestCount: 2,
      });
    assert.equal(res2.status, 201, "Half-open interval must allow checkout day arrival");
  });

  test("Phase 5: Partial overlap [Nov 23-25) conflicts with existing stay [Nov 22-24)", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken3}`)
      .send({
        checkIn: futureDate("2026-11-23"),
        checkOut: futureDate("2026-11-25"),
        roomIds: [testRoom103.id],
        guestCount: 2,
      });
    assert.equal(res.status, 409);
  });

  test("Phase 5: Maintenance block blocks room during block interval", async () => {
    await prisma.roomBlock.create({
      data: {
        roomId: testRoom103.id,
        startDate: new Date(`${futureDate("2026-11-28")}T00:00:00.000Z`),
        endDate: new Date(`${futureDate("2026-11-30")}T00:00:00.000Z`),
        reason: "Plumbing repair",
      },
    });

    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .send({
        checkIn: futureDate("2026-11-28"),
        checkOut: futureDate("2026-11-30"),
        roomIds: [testRoom103.id],
        guestCount: 2,
      });
    assert.equal(res.status, 409);
    assert.match(res.body.message, /maintenance/);
  });

  // --------------------------------------------------------------------------
  // PHASE 6: BOOKING IDEMPOTENCY
  // --------------------------------------------------------------------------

  test("Phase 6: Concurrent duplicate requests with same idempotency key return identical booking", async () => {
    const idempotencyKey = `idem-race-${Date.now()}`;
    const payload = {
      checkIn: "2026-12-01",
      checkOut: "2026-12-03",
      roomIds: [testRoom101.id],
      guestCount: 2,
      contactName: "Idempotent Cust",
      contactEmail: `${testEmailPrefix}_idem@example.com`,
    };

    const [res1, res2] = await Promise.all([
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customerToken1}`)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload),
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customerToken1}`)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload),
    ]);

    assert.equal(res1.status, 201);
    assert.equal(res2.status, 201);
    assert.equal(res1.body.data.id, res2.body.data.id, "Both responses must return identical booking ID");
  });

  test("Phase 6: Idempotency key collision with different payload returns 409 IDEMPOTENCY_CONFLICT", async () => {
    const idempotencyKey = `idem-conflict-${Date.now()}`;
    const payload1 = {
      checkIn: "2026-12-05",
      checkOut: "2026-12-07",
      roomIds: [testRoom101.id],
      guestCount: 2,
    };
    const payload2 = {
      checkIn: "2026-12-08", // different dates!
      checkOut: "2026-12-10",
      roomIds: [testRoom101.id],
      guestCount: 2,
    };

    const first = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload1);
    assert.equal(first.status, 201);

    const second = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload2);
    assert.equal(second.status, 409);
    assert.match(second.body.message, /Idempotency key collision/);
  });

  // --------------------------------------------------------------------------
  // PHASE 7: PENDING HOLD EXPIRY
  // --------------------------------------------------------------------------

  test("Phase 7: expirePendingHolds() idempotently transitions expired holds to CANCELLED", async () => {
    const pastExpires = new Date(Date.now() - 5000); // 5s ago
    const expiredBooking = await prisma.booking.create({
      data: {
        bookingNumber: `BK-EXP-${Date.now()}`,
        userId: customerUser1.id,
        contactName: "Expiring User",
        contactEmail: `${testEmailPrefix}_exp@example.com`,
        contactPhone: "+919876543210",
        checkInDate: new Date("2026-12-15T00:00:00.000Z"),
        checkOutDate: new Date("2026-12-18T00:00:00.000Z"),
        status: "PENDING",
        expiresAt: pastExpires,
        subtotal: 6000.0,
        totalAmount: 6000.0,
      },
    });

    // 1. Run expiry worker
    const result1 = await bookingService.expirePendingHolds();
    assert.ok(result1.expiredBookingIds.includes(expiredBooking.id));

    const check = await prisma.booking.findUnique({ where: { id: expiredBooking.id } });
    assert.equal(check.status, "CANCELLED");

    // 2. Repeated run is completely idempotent
    const result2 = await bookingService.expirePendingHolds();
    assert.equal(result2.expiredBookingIds.includes(expiredBooking.id), false);
  });

  test("Phase 7: Payment verification for an expired hold records payment as SUCCESS and queues 100% refund", async () => {
    const pastExpires = new Date(Date.now() - 10000);
    const expiredBooking = await prisma.booking.create({
      data: {
        bookingNumber: `BK-LATE-${Date.now()}`,
        userId: customerUser1.id,
        contactName: "Late Payer",
        contactEmail: `${testEmailPrefix}_late@example.com`,
        contactPhone: "+919876543210",
        checkInDate: new Date("2026-12-20T00:00:00.000Z"),
        checkOutDate: new Date("2026-12-23T00:00:00.000Z"),
        status: "PENDING",
        expiresAt: pastExpires,
        subtotal: 6000.0,
        totalAmount: 6000.0,
      },
    });

    const payment = await prisma.payment.create({
      data: {
        bookingId: expiredBooking.id,
        amount: 6000.0,
        method: "RAZORPAY",
        status: "CREATED",
        providerOrderId: `order_late_${Date.now()}`,
      },
    });

    // Verify checkout signature
    const signature = crypto
      .createHmac("sha256", config.razorpay.keySecret || "mock_secret")
      .update(`${payment.providerOrderId}|pay_late_123`)
      .digest("hex");

    const res = await request
      .post("/payments/verify")
      .set("Authorization", `Bearer ${customerToken1}`)
      .send({
        razorpay_order_id: payment.providerOrderId,
        razorpay_payment_id: "pay_late_123",
        razorpay_signature: signature,
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.isLatePayment, true);
    assert.match(res.body.data.message, /Automatic refund queued/i);

    // Verify Payment is marked SUCCESS and Refund is queued in DB
    const dbPayment = await prisma.payment.findUnique({
      where: { id: payment.id },
      include: { refunds: true },
    });
    assert.equal(dbPayment.status, "SUCCESS");
    assert.equal(dbPayment.refunds.length, 1);
    assert.equal(Number(dbPayment.refunds[0].amount), 6000.0);
    // The refund is sent to the gateway straight away. The mock gateway reports it as processed; with a gateway
    // outage it would stay PENDING for the reconcile job. It used to stay PENDING forever because the dispatch
    // code was unreachable.
    assert.equal(dbPayment.refunds[0].status, "SUCCESS");
    assert.ok(dbPayment.refunds[0].providerRefundId, "refund was dispatched to the gateway");
  });

  // --------------------------------------------------------------------------
  // PHASE 8: PAYMENT VERIFICATION RACES
  // --------------------------------------------------------------------------

  test("Phase 8: Concurrent payment verification requests for same order confirm cleanly without duplicate payments", async () => {
    // Create valid active booking
    const activeBooking = await prisma.booking.create({
      data: {
        bookingNumber: `BK-RACE-${Date.now()}`,
        userId: customerUser2.id,
        contactName: "Race Customer",
        contactEmail: `${testEmailPrefix}_race@example.com`,
        contactPhone: "+919876543210",
        checkInDate: new Date("2027-01-10T00:00:00.000Z"),
        checkOutDate: new Date("2027-01-12T00:00:00.000Z"),
        status: "PENDING",
        expiresAt: new Date(Date.now() + 600000), // 10m future
        subtotal: 5000.0,
        totalAmount: 5000.0,
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: activeBooking.id,
        roomId: testRoom102.id,
        pricePerNight: 2500.0,
        adults: 2,
        children: 0,
      },
    });

    const payment = await prisma.payment.create({
      data: {
        bookingId: activeBooking.id,
        amount: 5000.0,
        method: "RAZORPAY",
        status: "CREATED",
        providerOrderId: `order_race_${Date.now()}`,
      },
    });

    const signature = crypto
      .createHmac("sha256", config.razorpay.keySecret || "mock_secret")
      .update(`${payment.providerOrderId}|pay_race_456`)
      .digest("hex");

    const payload = {
      razorpay_order_id: payment.providerOrderId,
      razorpay_payment_id: "pay_race_456",
      razorpay_signature: signature,
    };

    // Send two verification calls concurrently
    const [ver1, ver2] = await Promise.all([
      request.post("/payments/verify").set("Authorization", `Bearer ${customerToken2}`).send(payload),
      request.post("/payments/verify").set("Authorization", `Bearer ${customerToken2}`).send(payload),
    ]);

    assert.equal(ver1.status, 200);
    assert.equal(ver2.status, 200);

    // Verify booking is CONFIRMED and exactly 1 payment record exists
    const dbBooking = await prisma.booking.findUnique({
      where: { id: activeBooking.id },
      include: { payments: true },
    });
    assert.equal(dbBooking.status, "CONFIRMED");
    assert.equal(dbBooking.payments.length, 1);
    assert.equal(dbBooking.payments[0].status, "SUCCESS");
  });

  test("Phase 8: Invalid payment verification signature returns 400", async () => {
    const res = await request
      .post("/payments/verify")
      .set("Authorization", `Bearer ${customerToken1}`)
      .send({
        razorpay_order_id: "order_fake_123",
        razorpay_payment_id: "pay_fake_456",
        razorpay_signature: "invalid_signature_hex_value_0000",
      });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /signature/i);
  });

  // --------------------------------------------------------------------------
  // PHASE 9: WEBHOOK RELIABILITY
  // --------------------------------------------------------------------------

  test("Phase 9: Concurrent duplicate webhooks are processed safely without crashing or duplicate notifications", async () => {
    const eventId = `evt_race_${Date.now()}_${testEmailPrefix}`;
    const webhookPayload = JSON.stringify({
      entity: "event",
      event: "payment.captured",
      event_id: eventId,
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        payment: {
          entity: {
            id: `pay_hook_${Date.now()}`,
            order_id: "order_mock",
            amount: 500000,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });

    const signature = crypto
      .createHmac("sha256", config.razorpay.webhookSecret || "mock_webhook_secret")
      .update(webhookPayload)
      .digest("hex");

    // Send duplicate webhooks simultaneously
    const [hook1, hook2] = await Promise.all([
      request
        .post("/webhooks/razorpay")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(webhookPayload),
      request
        .post("/webhooks/razorpay")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(webhookPayload),
    ]);

    assert.equal(hook1.status, 200);
    assert.equal(hook2.status, 200);

    // Exactly 1 WebhookEvent record must exist in DB
    const eventRecords = await prisma.webhookEvent.findMany({
      where: { eventId },
    });
    assert.equal(eventRecords.length, 1);
  });

  test("Phase 9: Webhook signature forgery is rejected with 400", async () => {
    const rawBody = JSON.stringify({ event: "payment.captured" });
    const forgedSignature = "bad_forged_signature_hex";

    const res = await request
      .post("/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", forgedSignature)
      .send(rawBody);

    assert.equal(res.status, 400);
  });

  // --------------------------------------------------------------------------
  // PHASE 10: CANCELLATION & REFUND RACES
  // --------------------------------------------------------------------------

  test("Phase 10: Duplicate concurrent cancellation requests succeed idempotently", async () => {
    const bk = await prisma.booking.create({
      data: {
        bookingNumber: `BK-CANCEL-${Date.now()}`,
        userId: customerUser1.id,
        contactName: "Cancel User",
        contactEmail: `${testEmailPrefix}_can@example.com`,
        contactPhone: "+919876543210",
        checkInDate: new Date("2027-02-10T00:00:00.000Z"),
        checkOutDate: new Date("2027-02-12T00:00:00.000Z"),
        status: "PENDING",
        subtotal: 4000.0,
        totalAmount: 4000.0,
      },
    });

    const [c1, c2] = await Promise.all([
      request.post(`/bookings/${bk.id}/cancel`).set("Authorization", `Bearer ${customerToken1}`),
      request.post(`/bookings/${bk.id}/cancel`).set("Authorization", `Bearer ${customerToken1}`),
    ]);

    assert.equal(c1.status, 200);
    assert.equal(c2.status, 200);

    const check = await prisma.booking.findUnique({ where: { id: bk.id } });
    assert.equal(check.status, "CANCELLED");
  });

  test("Phase 10: Concurrent refund requests are protected by atomic payment locking", async () => {
    const bk = await prisma.booking.create({
      data: {
        bookingNumber: `BK-REFUND-RACE-${Date.now()}`,
        userId: customerUser1.id,
        contactName: "Refund Customer",
        contactEmail: `${testEmailPrefix}_ref@example.com`,
        contactPhone: "+919876543210",
        checkInDate: new Date("2027-03-01T00:00:00.000Z"),
        checkOutDate: new Date("2027-03-03T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: 5000.0,
        totalAmount: 5000.0,
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: bk.id,
        roomId: testRoom101.id,
        pricePerNight: 2500.0,
        adults: 2,
        children: 0,
      },
    });

    const payment = await prisma.payment.create({
      data: {
        bookingId: bk.id,
        amount: 5000.0,
        method: "RAZORPAY",
        status: "SUCCESS",
        providerPaymentId: `pay_ref_race_${Date.now()}`,
        capturedAt: new Date(),
      },
    });

    // Launch two concurrent admin refunds each requesting full amount 5000
    const [r1, r2] = await Promise.all([
      request
        .post(`/admin/bookings/${bk.id}/refund`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ refundAmount: 5000.0, reason: "Full refund attempt 1" }),
      request
        .post(`/admin/bookings/${bk.id}/refund`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ refundAmount: 5000.0, reason: "Full refund attempt 2" }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.ok(
      statuses.includes(200),
      "At least one refund must succeed"
    );
    assert.ok(
      statuses.includes(400) || statuses.includes(409),
      "The second refund must be rejected for exceeding balance"
    );

    // Verify DB total refunds cannot exceed 5000
    const refunds = await prisma.refund.findMany({ where: { paymentId: payment.id } });
    const totalRefunded = refunds.reduce((sum, r) => sum + Number(r.amount), 0);
    assert.equal(totalRefunded, 5000.0, "Total refunds must not exceed original captured payment");
  });

  // --------------------------------------------------------------------------
  // PHASE 1: ENVIRONMENT GUARD & ISOLATION
  // --------------------------------------------------------------------------

  test("Phase 1: Environment guard verifies test environment prevents production accidents", () => {
    assert.notEqual(process.env.NODE_ENV, "production", "NODE_ENV must never be production during tests");
    assert.ok(
      process.env.DATABASE_URL.includes("lodge_booking") || process.env.DATABASE_URL.includes("test"),
      "DATABASE_URL must be isolated test database"
    );
  });
});

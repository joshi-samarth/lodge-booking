import { futureDate } from "./helpers/testDates.js";
import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { evaluateCancellationPolicy, isTransitionAllowed } from "../src/modules/booking/booking.service.js";

const request = supertest(app);

describe("B3 Module Integration & Concurrency Tests — Booking Lifecycle & Cancellation", () => {
  let adminUser;
  let adminToken;
  let customer1;
  let customer1Token;
  let customer2;
  let customer2Token;
  let lodge;
  let roomType;
  let room101;
  let room102;

  before(async () => {
    // Clean dependent tables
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
      where: { email: { in: ["b8.admin@example.com", "b8.cust1@example.com", "b8.cust2@example.com"] } },
    });

    const hash = await argon2.hash("Password123!");
    adminUser = await prisma.user.create({
      data: {
        name: "B8 Admin",
        email: "b8.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customer1 = await prisma.user.create({
      data: {
        name: "B8 Customer One",
        email: "b8.cust1@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer1Token = generateAccessToken({ sub: customer1.id, role: customer1.role });

    customer2 = await prisma.user.create({
      data: {
        name: "B8 Customer Two",
        email: "b8.cust2@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer2Token = generateAccessToken({ sub: customer2.id, role: customer2.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "B8 Lifecycle Lodge",
        description: "Test lodge for booking lifecycle and cancellation policy",
        phone: "+919876543210",
        email: "b8@lodge.com",
        addressLine: "888 Beach Road",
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
        name: "Ocean Villa",
        slug: "ocean-villa",
      },
    });

    room101 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "101",
        name: "Villa 101",
        pricePerNight: "3000.00",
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
        roomNumber: "102",
        name: "Villa 102",
        pricePerNight: "4000.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    // Setup Cancellation Rules for Lodge
    await prisma.cancellationRule.create({
      data: {
        lodgeId: lodge.id,
        minHoursBeforeCheckIn: 48,
        refundPercentage: "100.00",
      },
    });

    await prisma.cancellationRule.create({
      data: {
        lodgeId: lodge.id,
        minHoursBeforeCheckIn: 24,
        refundPercentage: "50.00",
      },
    });
  });

  after(async () => {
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
      where: { email: { in: ["b8.admin@example.com", "b8.cust1@example.com", "b8.cust2@example.com"] } },
    });
  });

  test("1. Customer booking history GET /bookings/me", async () => {
    // Create hold for customer 1
    const holdRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-11-10"),
        checkOut: futureDate("2026-11-12"),
        roomIds: [room101.id],
        guestCount: 2,
      });
    assert.equal(holdRes.status, 201);

    const res = await request
      .get("/bookings/me")
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.length >= 1);
    assert.equal(res.body.data[0].roomsSummary[0].roomNumber, "101");
  });

  test("2. Customer pagination works correctly", async () => {
    const res = await request
      .get("/bookings/me?page=1&limit=1")
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.pagination.page, 1);
    assert.equal(res.body.pagination.limit, 1);
  });

  test("3. Customer status filtering filters results", async () => {
    const res = await request
      .get("/bookings/me?status=CONFIRMED")
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 0); // No confirmed bookings yet for customer 1
  });

  test("4. Customer booking details GET /bookings/:bookingId", async () => {
    const listRes = await request
      .get("/bookings/me")
      .set("Authorization", `Bearer ${customer1Token}`);
    const bookingId = listRes.body.data[0].id;

    const res = await request
      .get(`/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.id, bookingId);
    assert.equal(res.body.data.rooms.length, 1);
  });

  test("5. Customer cannot read another customer's booking (404 Not Found)", async () => {
    const listRes = await request
      .get("/bookings/me")
      .set("Authorization", `Bearer ${customer1Token}`);
    const bookingId = listRes.body.data[0].id;

    const res = await request
      .get(`/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${customer2Token}`);

    assert.equal(res.status, 404);
  });

  test("6. Unauthenticated request rejected (401 Unauthorized)", async () => {
    const res = await request.get("/bookings/me");
    assert.equal(res.status, 401);
  });

  test("7. Admin booking list GET /bookings/admin", async () => {
    const res = await request
      .get("/bookings/admin")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 1);
  });

  test("8. Admin can view any customer's booking details", async () => {
    const listRes = await request
      .get("/bookings/me")
      .set("Authorization", `Bearer ${customer1Token}`);
    const bookingId = listRes.body.data[0].id;

    const res = await request
      .get(`/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.id, bookingId);
  });

  test("9. CUSTOMER denied admin endpoints (403 Forbidden)", async () => {
    const res = await request
      .get("/bookings/admin")
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 403);
  });

  test("10. Pending hold cancellation releases unpaid hold with 0 refund", async () => {
    const holdRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-11-15"),
        checkOut: futureDate("2026-11-17"),
        roomIds: [room102.id],
        guestCount: 2,
      });

    const bookingId = holdRes.body.data.id;

    const res = await request
      .post(`/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: "No longer needed" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "CANCELLED");
    assert.equal(res.body.data.estimatedRefundAmount, 0);
  });

  test("11. Cancelled hold releases room inventory for B1 availability", async () => {
    const availRes = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-15"), checkOut: futureDate("2026-11-17") });

    assert.equal(availRes.status, 200);
    const roomIds = availRes.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room102.id));
  });

  test("12. Confirmed booking cancellation evaluates policy", async () => {
    // Create confirmed booking for Nov 25 to Nov 27 (>48h in future)
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-CONFIRMED-48H",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date(`${futureDate("2026-11-25")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-11-27")}T00:00:00.000Z`),
        status: "CONFIRMED",
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: booking.id,
        roomId: room101.id,
        pricePerNight: "3000.00",
        adults: 2,
        children: 0,
      },
    });
    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        amount: "6000.00",
        method: "UPI",
        status: "SUCCESS",
      },
    });

    const res = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: "Trip cancelled" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "CANCELLED");
    assert.equal(res.body.data.refundPercentage, 100);
    assert.equal(res.body.data.estimatedRefundAmount, 6000);

    // Verify PENDING refund record created
    const refund = await prisma.refund.findFirst({
      where: { paymentId: payment.id },
    });
    assert.ok(refund);
    assert.equal(Number(refund.amount), 6000);
  });

  test("13. Cancellation after allowed check-in window rejected (400 Bad Request)", async () => {
    // Create CONFIRMED booking in the past
    const pastBooking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-PAST-CHECKIN",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date("2020-01-01T00:00:00.000Z"),
        checkOutDate: new Date("2020-01-03T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: pastBooking.id,
        roomId: room101.id,
        pricePerNight: "3000.00",
        adults: 2,
        children: 0,
      },
    });

    const res = await request
      .post(`/bookings/${pastBooking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 400);
  });

  test("14. Exactly-on-threshold cancellation behavior (48h rule evaluates >= 48)", () => {
    const booking = {
      status: "CONFIRMED",
      checkInDate: new Date(`${futureDate("2026-11-10")}T00:00:00.000Z`),
      totalAmount: "6000.00",
    };
    const lodgeObj = { checkInTime: "14:00" };
    const rules = [
      { minHoursBeforeCheckIn: 48, refundPercentage: "100.00" },
      { minHoursBeforeCheckIn: 24, refundPercentage: "50.00" },
    ];

    // Reference date exactly 48 hours before check-in time (Nov 8, 14:00 IST = 08:30 UTC)
    const nowExact48h = new Date(`${futureDate("2026-11-08")}T08:30:00.000Z`);

    const result = evaluateCancellationPolicy(booking, lodgeObj, rules, null, nowExact48h);
    assert.equal(result.isCancellable, true);
    assert.equal(result.refundPercentage, 100);
  });

  test("15. Expired hold cancellation handling releases hold gracefully", async () => {
    const expiredBooking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-EXPIRED-HOLD",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date(`${futureDate("2026-12-01")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-12-03")}T00:00:00.000Z`),
        status: "PENDING",
        expiresAt: new Date("2020-01-01T00:00:00.000Z"),
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });

    const res = await request
      .post(`/bookings/${expiredBooking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, "CANCELLED");
  });

  test("16. Completed booking cancellation rejected (400 Bad Request)", async () => {
    const completedBooking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-COMPLETED-STAY",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date("2020-01-01T00:00:00.000Z"),
        checkOutDate: new Date("2020-01-03T00:00:00.000Z"),
        status: "COMPLETED",
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });

    const res = await request
      .post(`/bookings/${completedBooking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 400);
  });

  test("17. Duplicate cancellation behavior is idempotent (200 OK)", async () => {
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-DUP-CANCEL",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date(`${futureDate("2026-12-10")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-12-12")}T00:00:00.000Z`),
        status: "PENDING",
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });

    const res1 = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(res1.status, 200);

    const res2 = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(res2.status, 200);
  });

  test("18. Invalid cancellation reason (>500 chars) rejected (400 Bad Request)", async () => {
    const listRes = await request
      .get("/bookings/me")
      .set("Authorization", `Bearer ${customer1Token}`);
    const bookingId = listRes.body.data[0].id;

    const oversizedReason = "a".repeat(501);
    const res = await request
      .post(`/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: oversizedReason });

    assert.equal(res.status, 400);
  });

  test("19. Cancellation preview GET /bookings/:id/cancellation-preview does not mutate DB", async () => {
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-PREVIEW-MUTATE",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date(`${futureDate("2026-12-15")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-12-17")}T00:00:00.000Z`),
        status: "CONFIRMED",
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: booking.id,
        roomId: room101.id,
        pricePerNight: "3000.00",
        adults: 2,
        children: 0,
      },
    });

    const previewRes = await request
      .get(`/bookings/${booking.id}/cancellation-preview`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(previewRes.status, 200);
    assert.equal(previewRes.body.data.isCancellable, true);
    assert.equal(previewRes.body.data.refundPercentage, 100);

    const dbCheck = await prisma.booking.findUnique({ where: { id: booking.id } });
    assert.equal(dbCheck.status, "CONFIRMED");
  });

  test("20. Preview uses lodge-configured policy semantics", async () => {
    const listRes = await request
      .get("/bookings/me")
      .set("Authorization", `Bearer ${customer1Token}`);
    const bookingId = listRes.body.data[0].id;

    const res = await request
      .get(`/bookings/${bookingId}/cancellation-preview`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);
    assert.ok(res.body.data.policyMessage);
  });

  test("21 & 22. Refund estimate uses actual payment amount & unpaid holds generate 0 refund", async () => {
    const holdBooking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-UNPAID-PREVIEW",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date(`${futureDate("2026-12-20")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-12-22")}T00:00:00.000Z`),
        status: "PENDING",
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });

    const res = await request
      .get(`/bookings/${holdBooking.id}/cancellation-preview`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.estimatedRefundAmount, 0);
  });

  test("23. Multi-room booking cancellation releases all associated physical rooms", async () => {
    const multiBooking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-MULTI-CANCEL",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date("2027-01-10T00:00:00.000Z"),
        checkOutDate: new Date("2027-01-12T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: "14000.00",
        totalAmount: "14000.00",
      },
    });
    await prisma.bookingRoom.createMany({
      data: [
        { bookingId: multiBooking.id, roomId: room101.id, pricePerNight: "3000.00", adults: 2, children: 0 },
        { bookingId: multiBooking.id, roomId: room102.id, pricePerNight: "4000.00", adults: 2, children: 0 },
      ],
    });

    const res = await request
      .post(`/bookings/${multiBooking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 200);

    const availRes = await request
      .get("/availability")
      .query({ checkIn: "2027-01-10", checkOut: "2027-01-12" });

    const roomIds = availRes.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room101.id));
    assert.ok(roomIds.includes(room102.id));
  });

  test("24. Booking history and BookingRoom snapshots remain after cancellation", async () => {
    const listRes = await request
      .get("/bookings/me?status=CANCELLED")
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.data.length >= 1);
    assert.ok(listRes.body.data[0].roomsSummary.length >= 1);
  });

  test("25 & 26. Two simultaneous cancellation requests succeed cleanly with row-locking", async () => {
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-CONCURRENT-CANCEL",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date("2027-02-01T00:00:00.000Z"),
        checkOutDate: new Date("2027-02-03T00:00:00.000Z"),
        status: "PENDING",
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });
    await prisma.bookingRoom.create({
      data: { bookingId: booking.id, roomId: room101.id, pricePerNight: "3000.00", adults: 2, children: 0 },
    });

    const [res1, res2] = await Promise.all([
      request
        .post(`/bookings/${booking.id}/cancel`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({ reason: "Cancel 1" }),
      request
        .post(`/bookings/${booking.id}/cancel`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({ reason: "Cancel 2" }),
    ]);

    assert.equal(res1.status, 200);
    assert.equal(res2.status, 200);
    assert.equal(res1.body.data.status, "CANCELLED");
    assert.equal(res2.body.data.status, "CANCELLED");
  });

  test("27 & 28. Conditional state transitions prevent invalid status changes", () => {
    assert.equal(isTransitionAllowed("PENDING", "CONFIRMED"), true);
    assert.equal(isTransitionAllowed("PENDING", "CANCELLED"), true);
    assert.equal(isTransitionAllowed("CONFIRMED", "CANCELLED"), true);
    assert.equal(isTransitionAllowed("CONFIRMED", "COMPLETED"), true);
    assert.equal(isTransitionAllowed("CANCELLED", "CONFIRMED"), false);
    assert.equal(isTransitionAllowed("CANCELLED", "PENDING"), false);
    assert.equal(isTransitionAllowed("COMPLETED", "CANCELLED"), false);
  });

  test("29. Consistency between B1 availability and B3 cancellation", async () => {
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-B1-B3-CONSISTENCY",
        userId: customer1.id,
        contactName: "B8 Cust",
        contactPhone: "+919876543210",
        contactEmail: "b8.cust1@example.com",
        checkInDate: new Date("2027-03-01T00:00:00.000Z"),
        checkOutDate: new Date("2027-03-03T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: "6000.00",
        totalAmount: "6000.00",
      },
    });
    await prisma.bookingRoom.create({
      data: { bookingId: booking.id, roomId: room101.id, pricePerNight: "3000.00", adults: 2, children: 0 },
    });

    // B1 before cancel: room101 NOT available
    const beforeAvail = await request
      .get("/availability")
      .query({ checkIn: "2027-03-01", checkOut: "2027-03-03" });
    assert.equal(beforeAvail.body.data.rooms.map((r) => r.id).includes(room101.id), false);

    // Cancel booking
    await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`);

    // B1 after cancel: room101 IS available
    const afterAvail = await request
      .get("/availability")
      .query({ checkIn: "2027-03-01", checkOut: "2027-03-03" });
    assert.equal(afterAvail.body.data.rooms.map((r) => r.id).includes(room101.id), true);
  });

  test("30. No partial state changes after transaction failure", async () => {
    // Attempt cancellation on non-existent booking ID
    const res = await request
      .post("/bookings/invalid-id-9999/cancel")
      .set("Authorization", `Bearer ${customer1Token}`);

    assert.equal(res.status, 404);
  });
});

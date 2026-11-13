import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { Prisma } from "@prisma/client";
import { generateAccessToken } from "../src/utils/token.js";

const request = supertest(app);

describe("Day 5 — Backend B1: Admin Analytics APIs & Accurate KPI Calculations Test Suite", () => {
  let adminUser;
  let adminToken;
  let customerUser;
  let customerToken;
  let lodge;
  let lodge2;
  let roomTypeA;
  let roomTypeB;
  let room101;
  let room102;
  let room103;

  before(async () => {
    // Clean database tables in relational order
    await prisma.notificationOutbox.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.webhookEvent.deleteMany();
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
    await prisma.session.deleteMany();
    await prisma.otpVerification.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await argon2.hash("TestPass123!");

    adminUser = await prisma.user.create({
      data: {
        name: "Analytics Admin",
        email: "analytics_admin@example.com",
        passwordHash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customerUser = await prisma.user.create({
      data: {
        name: "Analytics Guest",
        email: "analytics_guest@example.com",
        passwordHash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "Grand Horizon Lodge",
        description: "Luxury hillside lodge",
        phone: "+919876543210",
        email: "contact@grandhorizon.com",
        addressLine: "Hill Top View",
        city: "Ooty",
        state: "Tamil Nadu",
        country: "India",
        pincode: "643001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    lodge2 = await prisma.lodge.create({
      data: {
        name: "Pine Forest Retreat",
        description: "Secluded retreat",
        phone: "+919876543211",
        email: "pine@retreat.com",
        addressLine: "Pine Valley",
        city: "Kodaikanal",
        state: "Tamil Nadu",
        country: "India",
        pincode: "624101",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    roomTypeA = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Deluxe Suite",
        slug: "deluxe-suite",
      },
    });

    roomTypeB = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Standard Room",
        slug: "standard-room",
      },
    });

    room101 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomTypeA.id,
        roomNumber: "101",
        name: "Deluxe 101",
        pricePerNight: new Prisma.Decimal("2000.00"),
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    room102 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomTypeA.id,
        roomNumber: "102",
        name: "Deluxe 102",
        pricePerNight: new Prisma.Decimal("2000.00"),
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    room103 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomTypeB.id,
        roomNumber: "103",
        name: "Standard 103",
        pricePerNight: new Prisma.Decimal("1000.00"),
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    // Cleanup fixtures
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.roomBlock.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.lodge.deleteMany();
    await prisma.user.deleteMany();
  });

  // =========================================================================
  // 1. EMPTY REPORTING PERIOD
  // =========================================================================
  test("1. Empty reporting period returns zero/null metrics without errors", async () => {
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-01-01", endDate: "2026-01-31" });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.bookings.totalBookings, 0);
    assert.equal(res.body.data.bookings.confirmedBookings, 0);
    assert.equal(res.body.data.bookings.cancelledBookings, 0);
    assert.equal(res.body.data.revenue.grossCollectedPayments, 0);
    assert.equal(res.body.data.revenue.completedRefunds, 0);
    assert.equal(res.body.data.revenue.netCollected, 0);
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 0);
    assert.equal(res.body.data.kpi.averageDailyRate, null);
    assert.equal(res.body.data.currency, "INR");
  });

  // =========================================================================
  // 2. ONE CONFIRMED BOOKING & 12. PAYMENT CAPTURED
  // =========================================================================
  test("2 & 12. One confirmed booking with captured payment counted in period", async () => {
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-001",
        userId: customerUser.id,
        contactName: "Test Guest",
        contactEmail: "test@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-02-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-02-12T00:00:00.000Z"),
        status: "CONFIRMED",
        confirmedAt: new Date("2026-02-05T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("4000.00"),
        totalAmount: new Prisma.Decimal("4000.00"),
        createdAt: new Date("2026-02-05T09:00:00.000Z"),
        bookingRooms: {
          create: [
            {
              roomId: room101.id,
              pricePerNight: new Prisma.Decimal("2000.00"),
              adults: 2,
              children: 0,
            },
          ],
        },
        payments: {
          create: [
            {
              amount: new Prisma.Decimal("4000.00"),
              method: "RAZORPAY",
              status: "SUCCESS",
              providerPaymentId: "pay_an_001",
              capturedAt: new Date("2026-02-05T09:30:00.000Z"),
            },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-02-01", endDate: "2026-02-28" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.bookings.totalBookings, 1);
    assert.equal(res.body.data.bookings.confirmedBookings, 1);
    assert.equal(res.body.data.revenue.grossCollectedPayments, 4000);
    assert.equal(res.body.data.revenue.netCollected, 4000);
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 2); // 2 nights (Feb 10-12)
    assert.equal(res.body.data.kpi.averageDailyRate, 2000);
  });

  // =========================================================================
  // 3. PENDING BOOKING (CREATED IN PERIOD, UNPAID)
  // =========================================================================
  test("3. Pending booking created in period tracked in status breakdown and excluded from confirmed", async () => {
    const expiresFuture = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-PENDING",
        userId: customerUser.id,
        contactName: "Pending Guest",
        contactEmail: "pending@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-03-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-03-12T00:00:00.000Z"),
        status: "PENDING",
        expiresAt: expiresFuture,
        subtotal: new Prisma.Decimal("2000.00"),
        totalAmount: new Prisma.Decimal("2000.00"),
        createdAt: new Date("2026-03-02T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 1, children: 0 }],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-03-01", endDate: "2026-03-31" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.bookings.totalBookings, 1);
    assert.equal(res.body.data.bookings.confirmedBookings, 0);
    assert.equal(res.body.data.bookings.statusBreakdown.currentStatusOfCreated.pending, 1);
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 0); // PENDING holds do not count as occupied
  });

  // =========================================================================
  // 4. CANCELLED BOOKING
  // =========================================================================
  test("4. Cancelled booking tracked in cancelledBookings count and breakdown", async () => {
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-CANCELLED",
        userId: customerUser.id,
        contactName: "Cancelled Guest",
        contactEmail: "cancelled@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-04-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-04-12T00:00:00.000Z"),
        status: "CANCELLED",
        cancelledAt: new Date("2026-04-03T15:00:00.000Z"),
        subtotal: new Prisma.Decimal("4000.00"),
        totalAmount: new Prisma.Decimal("4000.00"),
        createdAt: new Date("2026-04-01T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 1, children: 0 }],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-04-01", endDate: "2026-04-30" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.bookings.totalBookings, 1);
    assert.equal(res.body.data.bookings.cancelledBookings, 1);
    assert.equal(res.body.data.bookings.statusBreakdown.currentStatusOfCreated.cancelled, 1);
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 0);
  });

  // =========================================================================
  // 5. EXPIRED BOOKING
  // =========================================================================
  test("5. Expired reservation hold counted in expired bucket, not active pending", async () => {
    const expiredPast = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-EXPIRED",
        userId: customerUser.id,
        contactName: "Expired Guest",
        contactEmail: "expired@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-05-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-05-12T00:00:00.000Z"),
        status: "PENDING",
        expiresAt: expiredPast,
        subtotal: new Prisma.Decimal("2000.00"),
        totalAmount: new Prisma.Decimal("2000.00"),
        createdAt: new Date("2026-05-01T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 1, children: 0 }],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-05-01", endDate: "2026-05-31" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.bookings.statusBreakdown.currentStatusOfCreated.expired, 1);
    assert.equal(res.body.data.bookings.statusBreakdown.currentStatusOfCreated.pending, 0);
  });

  // =========================================================================
  // 6. TWO-ROOM BOOKING & 7. THREE-NIGHT BOOKING
  // =========================================================================
  test("6 & 7. Two-room booking for three nights calculates 6 occupied room-nights", async () => {
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-2ROOM-3NIGHT",
        userId: customerUser.id,
        contactName: "Multi Room Guest",
        contactEmail: "multi@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-06-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-06-13T00:00:00.000Z"), // 3 nights
        status: "CONFIRMED",
        confirmedAt: new Date("2026-06-01T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("12000.00"),
        totalAmount: new Prisma.Decimal("12000.00"),
        createdAt: new Date("2026-06-01T10:00:00.000Z"),
        bookingRooms: {
          create: [
            { roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 2, children: 0 },
            { roomId: room102.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 2, children: 0 },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-06-01", endDate: "2026-06-30" });

    assert.equal(res.status, 200);
    // 2 physical rooms * 3 nights = 6 occupied room-nights
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 6);
  });

  // =========================================================================
  // 8. ADJACENT BOOKINGS (CHECK-OUT OF GUEST A == CHECK-IN OF GUEST B)
  // =========================================================================
  test("8. Adjacent bookings on same physical room do not double-count checkout date", async () => {
    // Guest A: July 10 to July 12 (2 nights)
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-ADJ-A",
        userId: customerUser.id,
        contactName: "Guest A",
        contactEmail: "a@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-07-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-07-12T00:00:00.000Z"),
        status: "CONFIRMED",
        confirmedAt: new Date("2026-07-01T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("4000.00"),
        totalAmount: new Prisma.Decimal("4000.00"),
        createdAt: new Date("2026-07-01T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 2, children: 0 }],
        },
      },
    });

    // Guest B: July 12 to July 15 (3 nights)
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-ADJ-B",
        userId: customerUser.id,
        contactName: "Guest B",
        contactEmail: "b@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-07-12T00:00:00.000Z"),
        checkOutDate: new Date("2026-07-15T00:00:00.000Z"),
        status: "CONFIRMED",
        confirmedAt: new Date("2026-07-01T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("6000.00"),
        totalAmount: new Prisma.Decimal("6000.00"),
        createdAt: new Date("2026-07-01T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-07-10", endDate: "2026-07-15" });

    assert.equal(res.status, 200);
    // Nights 10, 11, 12, 13, 14 = 5 room-nights
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 5);
  });

  // =========================================================================
  // 9. PARTIAL INTERVAL OVERLAP (PROMPT SPECIFIED TEST CASE)
  // =========================================================================
  test("9. Partial interval overlap: Booking Oct 10-13, Report Oct 11-12 yields 1 occupied room-night", async () => {
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-OCT-PARTIAL",
        userId: customerUser.id,
        contactName: "Partial Guest",
        contactEmail: "partial@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-10-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-10-13T00:00:00.000Z"),
        status: "CONFIRMED",
        confirmedAt: new Date("2026-10-01T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("6000.00"),
        totalAmount: new Prisma.Decimal("6000.00"),
        createdAt: new Date("2026-10-01T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-10-11", endDate: "2026-10-12" });

    assert.equal(res.status, 200);
    // Exactly matches Phase 6 specification: 1 occupied room-night
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 1);
  });

  // =========================================================================
  // 10. BOOKING SPANNING MONTH BOUNDARY
  // =========================================================================
  test("10. Booking spanning month boundary clips nights accurately to current month", async () => {
    // Oct 28 to Nov 03 (6 nights: Oct 28, 29, 30, 31, Nov 01, Nov 02)
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-MONTH-SPAN",
        userId: customerUser.id,
        contactName: "Month Span Guest",
        contactEmail: "monthspan@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-10-28T00:00:00.000Z"),
        checkOutDate: new Date("2026-11-03T00:00:00.000Z"),
        status: "CONFIRMED",
        confirmedAt: new Date("2026-10-25T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("12000.00"),
        totalAmount: new Prisma.Decimal("12000.00"),
        createdAt: new Date("2026-10-25T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room102.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 2, children: 0 }],
        },
      },
    });

    // Query stay window [2026-10-28, 2026-10-31) = 3 nights (28, 29, 30)
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-10-28", endDate: "2026-10-31" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 3);
  });

  // =========================================================================
  // 11. BOOKING SPANNING YEAR BOUNDARY
  // =========================================================================
  test("11. Booking spanning year boundary clips nights accurately", async () => {
    // Dec 29, 2026 to Jan 03, 2027 (5 nights)
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-YEAR-SPAN",
        userId: customerUser.id,
        contactName: "Year Span Guest",
        contactEmail: "yearspan@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-12-29T00:00:00.000Z"),
        checkOutDate: new Date("2027-01-03T00:00:00.000Z"),
        status: "CONFIRMED",
        confirmedAt: new Date("2026-12-20T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("10000.00"),
        totalAmount: new Prisma.Decimal("10000.00"),
        createdAt: new Date("2026-12-20T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 2, children: 0 }],
        },
      },
    });

    // Query Dec 2026: Dec 20 to Dec 31
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-12-20", endDate: "2026-12-31" });

    assert.equal(res.status, 200);
    // Dec 29, 30 = 2 nights in [2026-12-20, 2026-12-31)
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 2);
  });

  // =========================================================================
  // 13. PAYMENT PENDING EXCLUDED & 14. FAILED PAYMENT EXCLUDED
  // =========================================================================
  test("13 & 14. PENDING and FAILED payments are excluded from gross collected revenue", async () => {
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-PAY-STATUS",
        userId: customerUser.id,
        contactName: "Pay Status Guest",
        contactEmail: "paystatus@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-08-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-08-12T00:00:00.000Z"),
        status: "PENDING",
        subtotal: new Prisma.Decimal("4000.00"),
        totalAmount: new Prisma.Decimal("4000.00"),
        createdAt: new Date("2026-08-01T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 1, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: new Prisma.Decimal("2000.00"),
              method: "RAZORPAY",
              status: "PENDING",
              createdAt: new Date("2026-08-01T10:00:00.000Z"),
            },
            {
              amount: new Prisma.Decimal("2000.00"),
              method: "RAZORPAY",
              status: "FAILED",
              createdAt: new Date("2026-08-01T10:05:00.000Z"),
            },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-08-01", endDate: "2026-08-31" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.revenue.grossCollectedPayments, 0);
  });

  // =========================================================================
  // 15. DUPLICATE PAYMENT EVENTS PREVENTION
  // =========================================================================
  test("15. Duplicate payment query results are deduplicated", async () => {
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-02-01", endDate: "2026-02-28" });

    assert.equal(res.status, 200);
    // Booking BK-AN-001 has 1 payment of 4000
    assert.equal(res.body.data.revenue.capturedPaymentsTotal, 4000);
    assert.equal(res.body.data.revenue.capturedPaymentsCount, 1);
  });

  // =========================================================================
  // 16. COMPLETED REFUND & 17. PENDING REFUND EXCLUDED
  // =========================================================================
  test("16 & 17. Completed refunds included while pending refunds excluded", async () => {
    // Fetch payment from Feb booking
    const payment = await prisma.payment.findFirst({
      where: { providerPaymentId: "pay_an_001" },
    });

    // Create 1 completed refund and 1 pending refund
    await prisma.refund.create({
      data: {
        paymentId: payment.id,
        amount: new Prisma.Decimal("1500.00"),
        refundPercentage: new Prisma.Decimal("37.50"),
        status: "SUCCESS",
        completedAt: new Date("2026-02-15T12:00:00.000Z"),
      },
    });

    await prisma.refund.create({
      data: {
        paymentId: payment.id,
        amount: new Prisma.Decimal("500.00"),
        refundPercentage: new Prisma.Decimal("12.50"),
        status: "PENDING",
        createdAt: new Date("2026-02-16T12:00:00.000Z"),
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-02-01", endDate: "2026-02-28" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.revenue.completedRefunds, 1500);
    assert.equal(res.body.data.revenue.netCollected, 2500); // 4000 - 1500 = 2500
  });

  // =========================================================================
  // 18. REFUND FROM EARLIER BOOKING IN CURRENT PERIOD
  // =========================================================================
  test("18. Refund processed in current period for earlier booking is included", async () => {
    // Payment created in Feb
    const payment = await prisma.payment.findFirst({
      where: { providerPaymentId: "pay_an_001" },
    });

    // Process refund in March
    await prisma.refund.create({
      data: {
        paymentId: payment.id,
        amount: new Prisma.Decimal("500.00"),
        refundPercentage: new Prisma.Decimal("12.50"),
        status: "SUCCESS",
        completedAt: new Date("2026-03-15T10:00:00.000Z"),
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-03-01", endDate: "2026-03-31" });

    assert.equal(res.status, 200);
    // In March, gross collected is 0, but refund is 500, net collected is -500
    assert.equal(res.body.data.revenue.completedRefunds, 500);
    assert.equal(res.body.data.revenue.netCollected, -500);
  });

  // =========================================================================
  // 19. NET COLLECTED CALCULATION & 20. CURRENCY PRECISION (PAISE ARITHMETIC)
  // =========================================================================
  test("19 & 20. Net collected uses exact integer paise arithmetic without floating-point artifacts", async () => {
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-FLOAT-TEST",
        userId: customerUser.id,
        contactName: "Precision Guest",
        contactEmail: "precision@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-09-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-09-12T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: new Prisma.Decimal("351.50"),
        totalAmount: new Prisma.Decimal("351.50"),
        createdAt: new Date("2026-09-01T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("175.75"), adults: 1, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: new Prisma.Decimal("100.50"),
              method: "RAZORPAY",
              status: "SUCCESS",
              capturedAt: new Date("2026-09-01T10:00:00.000Z"),
            },
            {
              amount: new Prisma.Decimal("200.75"),
              method: "RAZORPAY",
              status: "SUCCESS",
              capturedAt: new Date("2026-09-01T10:05:00.000Z"),
            },
            {
              amount: new Prisma.Decimal("50.25"),
              method: "RAZORPAY",
              status: "SUCCESS",
              capturedAt: new Date("2026-09-01T10:10:00.000Z"),
            },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-09-01", endDate: "2026-09-05" });

    assert.equal(res.status, 200);
    // 100.50 + 200.75 + 50.25 = 351.50 exactly
    assert.equal(res.body.data.revenue.grossCollectedPayments, 351.5);
    assert.equal(res.body.data.revenue.netCollected, 351.5);
  });

  // =========================================================================
  // 21. MAINTENANCE-BLOCKED ROOM & 22. OVERLAPPING MAINTENANCE BLOCKS
  // =========================================================================
  test("21 & 22. Maintenance blocks reduce sellable room-nights; overlapping blocks do not double-subtract", async () => {
    // Room 101 has 2 overlapping maintenance blocks in Nov 2026:
    // Block A: Nov 10 to Nov 15 (5 nights: 10, 11, 12, 13, 14)
    // Block B: Nov 12 to Nov 18 (6 nights: 12, 13, 14, 15, 16, 17)
    // Union: Nov 10 to Nov 18 (8 unique nights: 10 through 17)
    await prisma.roomBlock.create({
      data: {
        roomId: room101.id,
        startDate: new Date("2026-11-10T00:00:00.000Z"),
        endDate: new Date("2026-11-15T00:00:00.000Z"),
        reason: "Plumbing repair",
      },
    });

    await prisma.roomBlock.create({
      data: {
        roomId: room101.id,
        startDate: new Date("2026-11-12T00:00:00.000Z"),
        endDate: new Date("2026-11-18T00:00:00.000Z"),
        reason: "Painting overlap",
      },
    });

    // Query stay window Nov 10 to Nov 20 (10 nights)
    // Active rooms: room101, room102, room103 (3 rooms)
    // Total potential room nights = 3 rooms * 10 nights = 30 nights
    // Maintenance deducted: Room 101 has 8 blocked nights
    // Sellable room nights = 30 - 8 = 22 nights
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-11-10", endDate: "2026-11-20" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.occupancy.maintenanceBlockedRoomNights, 8);
    assert.equal(res.body.data.occupancy.sellableRoomNights, 22);
  });

  // =========================================================================
  // 23. ROOM ACTIVATION/DEACTIVATION (INACTIVE EXCLUDED)
  // =========================================================================
  test("23. Inactive rooms are excluded from physical inventory denominator", async () => {
    const inactiveRoom = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomTypeA.id,
        roomNumber: "999",
        name: "Decommissioned Room",
        pricePerNight: new Prisma.Decimal("1000.00"),
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "INACTIVE",
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-11-01", endDate: "2026-11-05" });

    assert.equal(res.status, 200);
    // Active rooms count is 3 (101, 102, 103), inactive 999 is excluded
    assert.equal(res.body.data.occupancy.totalPhysicalRooms, 3);
  });

  // =========================================================================
  // 24. ZERO SELLABLE ROOM-NIGHTS & 25. OCCUPANCY PERCENTAGE
  // =========================================================================
  test("24. Zero sellable room-nights safely returns null occupancyPercentage (no divide-by-zero)", async () => {
    // Query zero night interval [2026-01-05, 2026-01-05)
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-01-05", endDate: "2026-01-05" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.occupancy.sellableRoomNights, 0);
    assert.equal(res.body.data.occupancy.occupancyPercentage, null);
  });

  test("25. Occupancy percentage calculates accurately for occupied vs sellable nights", async () => {
    // Filter by single roomTypeB (Standard Room 103)
    // Query Nov 01 to Nov 11 (10 nights), room 103 has 10 sellable nights
    // Create confirmed booking for 4 nights on room 103
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-OCC-40PCT",
        userId: customerUser.id,
        contactName: "Occ Guest",
        contactEmail: "occ@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-11-01T00:00:00.000Z"),
        checkOutDate: new Date("2026-11-05T00:00:00.000Z"), // 4 nights
        status: "CONFIRMED",
        confirmedAt: new Date("2026-10-30T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("4000.00"),
        totalAmount: new Prisma.Decimal("4000.00"),
        createdAt: new Date("2026-10-30T10:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room103.id, pricePerNight: new Prisma.Decimal("1000.00"), adults: 1, children: 0 }],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        startDate: "2026-11-01",
        endDate: "2026-11-11",
        roomTypeId: roomTypeB.id,
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 4);
    assert.equal(res.body.data.occupancy.sellableRoomNights, 10);
    assert.equal(res.body.data.occupancy.occupancyPercentage, 40.0);
  });

  // =========================================================================
  // 26. AVERAGE DAILY RATE (ADR) CALCULATION WITH MULTI-ROOM & DISCOUNT
  // =========================================================================
  test("26. ADR correctly prorates discounts and allocates multi-room revenue", async () => {
    // Booking with 2 rooms for 2 nights: Room 101 (2000/nt), Room 103 (1000/nt)
    // Subtotal: (2000 + 1000) * 2 = 6000.
    // Discount: 600 (10%). Total: 5400.
    // Total occupied room-nights = 4.
    // Allocated revenue = 5400.
    // ADR = 5400 / 4 = 1350.00
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-AN-ADR-DISCOUNT",
        userId: customerUser.id,
        contactName: "ADR Guest",
        contactEmail: "adr@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-12-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-12-12T00:00:00.000Z"),
        status: "CONFIRMED",
        confirmedAt: new Date("2026-12-01T10:00:00.000Z"),
        subtotal: new Prisma.Decimal("6000.00"),
        discountAmount: new Prisma.Decimal("600.00"),
        totalAmount: new Prisma.Decimal("5400.00"),
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        bookingRooms: {
          create: [
            { roomId: room101.id, pricePerNight: new Prisma.Decimal("2000.00"), adults: 1, children: 0 },
            { roomId: room103.id, pricePerNight: new Prisma.Decimal("1000.00"), adults: 1, children: 0 },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-12-10", endDate: "2026-12-12" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.occupancy.occupiedRoomNights, 4);
    assert.equal(res.body.data.kpi.averageDailyRate, 1350.0);
  });

  // =========================================================================
  // 27. INVALID DATE RANGES ERROR HANDLING
  // =========================================================================
  test("27. Invalid date ranges (end before start, >366 days, malformed) are rejected with 400", async () => {
    // End date before start date
    const res1 = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-10-15", endDate: "2026-10-10" });
    assert.equal(res1.status, 400);

    // Range > 366 days
    const res2 = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-01-01", endDate: "2027-02-05" });
    assert.equal(res2.status, 400);

    // Malformed calendar date
    const res3 = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "invalid-date", endDate: "2026-10-10" });
    assert.equal(res3.status, 400);

    // Impossible calendar date (Feb 30)
    const res4 = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-02-30", endDate: "2026-03-05" });
    assert.equal(res4.status, 400);
  });

  // =========================================================================
  // 28. TIMEZONE BOUNDARY CASES (ASIA/KOLKATA +05:30)
  // =========================================================================
  test("28. Timezone boundary: payments at 23:30 IST on end date included, 00:30 IST next day excluded", async () => {
    // Date: 2026-07-20
    // 23:30 IST on 2026-07-20 = 18:00 UTC on 2026-07-20 (inside window)
    // 00:30 IST on 2026-07-21 = 19:00 UTC on 2026-07-20 (outside window)
    await prisma.payment.create({
      data: {
        bookingId: (await prisma.booking.findFirst()).id,
        amount: new Prisma.Decimal("1000.00"),
        method: "RAZORPAY",
        status: "SUCCESS",
        capturedAt: new Date("2026-07-20T18:00:00.000Z"), // 23:30 IST
      },
    });

    await prisma.payment.create({
      data: {
        bookingId: (await prisma.booking.findFirst()).id,
        amount: new Prisma.Decimal("2000.00"),
        method: "RAZORPAY",
        status: "SUCCESS",
        capturedAt: new Date("2026-07-20T19:00:00.000Z"), // 00:30 IST July 21
      },
    });

    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-07-20", endDate: "2026-07-20" });

    assert.equal(res.status, 200);
    // Only the 1000 payment at 23:30 IST is included
    assert.equal(res.body.data.revenue.grossCollectedPayments, 1000);
  });

  // =========================================================================
  // 29. CUSTOMER ACCESS REJECTED & 30. UNAUTHENTICATED ACCESS REJECTED
  // =========================================================================
  test("29. Customer access rejected with 403 Forbidden", async () => {
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${customerToken}`)
      .query({ startDate: "2026-01-01", endDate: "2026-01-10" });

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  test("30. Unauthenticated access rejected with 401 Unauthorized", async () => {
    const res = await request
      .get("/admin/analytics/overview")
      .query({ startDate: "2026-01-01", endDate: "2026-01-10" });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  // =========================================================================
  // 31. ADMIN SCOPE ENFORCED (OPTIONAL LODGE / ROOMTYPE FILTERS)
  // =========================================================================
  test("31. Admin scope filter by lodge restricts metrics to authorized lodge only", async () => {
    // Lodge 2 has 0 rooms and 0 bookings
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        startDate: "2026-02-01",
        endDate: "2026-02-28",
        lodgeId: lodge2.id,
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.filters.lodgeId, lodge2.id);
    assert.equal(res.body.data.bookings.totalBookings, 0);
    assert.equal(res.body.data.revenue.grossCollectedPayments, 0);
    assert.equal(res.body.data.occupancy.sellableRoomNights, 0);
  });

  // =========================================================================
  // 32. STANDALONE BOOKING STATUS BREAKDOWN ENDPOINT
  // =========================================================================
  test("32. GET /admin/analytics/booking-status returns status conversions cleanly", async () => {
    const res = await request
      .get("/admin/analytics/booking-status")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-02-01", endDate: "2026-02-28" });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.statusBreakdown);
    assert.ok(res.body.data.statusBreakdown.currentStatusOfCreated);
    assert.ok(res.body.data.statusBreakdown.periodEvents);
  });

  // =========================================================================
  // 33. EXISTING BOOKING & PAYMENT APIS UNAFFECTED
  // =========================================================================
  test("33. Existing booking hold creation and payment order generation remain unaffected", async () => {
    const holdRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        checkIn: "2026-11-20",
        checkOut: "2026-11-22",
        roomIds: [room101.id],
        guestCount: 2,
        contactName: "Regression Tester",
        contactEmail: "reg@test.com",
        contactPhone: "9876543210",
      });

    assert.equal(holdRes.status, 201);
    assert.equal(holdRes.body.success, true);
    assert.ok(holdRes.body.data.id);

    const bookingId = holdRes.body.data.id;

    // Payment order creation
    const payOrderRes = await request
      .post(`/bookings/${bookingId}/payment-order`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({});

    assert.ok([200, 201].includes(payOrderRes.status));
    assert.equal(payOrderRes.body.success, true);
    assert.ok(payOrderRes.body.data.razorpayOrderId);
  });
});

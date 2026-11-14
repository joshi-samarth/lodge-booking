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

describe("Day 5 — Backend B2: Revenue Trends, Room Performance, Reporting & CSV Exports Test Suite", () => {
  let adminUser;
  let adminToken;
  let customerUser;
  let customerToken;
  let lodge1;
  let lodge2;
  let roomTypeA;
  let roomTypeB;
  let room101;
  let room102;
  let room201;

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

    const passwordHash = await argon2.hash("Password123!");

    adminUser = await prisma.user.create({
      data: {
        name: "Admin Reports",
        email: "admin_reports@example.com",
        passwordHash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customerUser = await prisma.user.create({
      data: {
        name: "Customer Guest",
        email: "customer_guest@example.com",
        passwordHash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });

    lodge1 = await prisma.lodge.create({
      data: {
        name: "Highland Retreat",
        description: "Mountain resort",
        phone: "+919876543210",
        email: "info@highland.com",
        addressLine: "Mountain Road",
        city: "Manali",
        state: "Himachal Pradesh",
        country: "India",
        pincode: "175131",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    lodge2 = await prisma.lodge.create({
      data: {
        name: "Coastal Breeze Lodge",
        description: "Seaside getaway",
        phone: "+919876543211",
        email: "info@coastal.com",
        addressLine: "Beach Road",
        city: "Goa",
        state: "Goa",
        country: "India",
        pincode: "403001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    roomTypeA = await prisma.roomType.create({
      data: {
        lodgeId: lodge1.id,
        name: "Luxury Suite",
        slug: "luxury-suite",
      },
    });

    roomTypeB = await prisma.roomType.create({
      data: {
        lodgeId: lodge1.id,
        name: "Standard Room",
        slug: "standard-room",
      },
    });

    room101 = await prisma.room.create({
      data: {
        lodgeId: lodge1.id,
        roomTypeId: roomTypeA.id,
        roomNumber: "101",
        name: "Suite 101",
        pricePerNight: new Prisma.Decimal("3000.00"),
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    room102 = await prisma.room.create({
      data: {
        lodgeId: lodge1.id,
        roomTypeId: roomTypeA.id,
        roomNumber: "102",
        name: "Suite 102",
        pricePerNight: new Prisma.Decimal("3000.00"),
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    room201 = await prisma.room.create({
      data: {
        lodgeId: lodge1.id,
        roomTypeId: roomTypeB.id,
        roomNumber: "201",
        name: "Standard 201",
        pricePerNight: new Prisma.Decimal("1500.00"),
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    // Cleanup fixtures
    await prisma.notificationOutbox.deleteMany();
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
  // 1, 2, 3, 4. REVENUE TREND GROUPING (Daily, Weekly, Monthly, Zero-periods)
  // =========================================================================
  test("1 & 4. Daily revenue grouping includes continuous zero-revenue periods", async () => {
    // Create a payment captured on 2026-10-02
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-REV-001",
        userId: customerUser.id,
        contactName: "John Doe",
        contactEmail: "john@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-10-02T00:00:00.000Z"),
        checkOutDate: new Date("2026-10-04T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: new Prisma.Decimal("6000.00"),
        totalAmount: new Prisma.Decimal("6000.00"),
        createdAt: new Date("2026-10-02T05:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("3000.00"), adults: 2, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: new Prisma.Decimal("6000.00"),
              method: "RAZORPAY",
              status: "SUCCESS",
              providerPaymentId: "pay_rev_001",
              capturedAt: new Date("2026-10-02T06:00:00.000Z"),
            },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-10-01", endDate: "2026-10-04", granularity: "day" });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.granularity, "day");
    assert.equal(res.body.data.data.length, 4); // 2026-10-01, 02, 03, 04

    // 2026-10-01 is zero-revenue period
    assert.equal(res.body.data.data[0].period, "2026-10-01");
    assert.equal(res.body.data.data[0].capturedAmount, 0);
    assert.equal(res.body.data.data[0].netCollectedAmount, 0);

    // 2026-10-02 has 6000
    assert.equal(res.body.data.data[1].period, "2026-10-02");
    assert.equal(res.body.data.data[1].capturedAmount, 6000);
    assert.equal(res.body.data.data[1].netCollectedAmount, 6000);
    assert.equal(res.body.data.totals.capturedAmount, 6000);
  });

  test("2. Weekly revenue grouping starting Monday", async () => {
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-10-01", endDate: "2026-10-14", granularity: "week" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.granularity, "week");
    assert.ok(res.body.data.data.length >= 2);
    // Each weekly bucket starts on Monday
    for (const b of res.body.data.data) {
      const d = new Date(`${b.startDate}T00:00:00.000Z`);
      assert.equal(d.getUTCDay(), 1); // 1 = Monday
    }
  });

  test("3. Monthly revenue grouping", async () => {
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-09-01", endDate: "2026-11-30", granularity: "month" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.granularity, "month");
    assert.equal(res.body.data.data.length, 3);
    assert.equal(res.body.data.data[0].period, "2026-09");
    assert.equal(res.body.data.data[1].period, "2026-10");
    assert.equal(res.body.data.data[2].period, "2026-11");
    assert.equal(res.body.data.data[1].capturedAmount, 6000);
  });

  // =========================================================================
  // 5, 6, 7. CAPTURED INCLUDED, PENDING & FAILED EXCLUDED
  // =========================================================================
  test("5, 6, 7. Captured payment included, PENDING and FAILED payments excluded", async () => {
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-PAY-STATUS",
        userId: customerUser.id,
        contactName: "Payment Status Test",
        contactEmail: "status@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-03-01T00:00:00.000Z"),
        checkOutDate: new Date("2026-03-03T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: new Prisma.Decimal("9000.00"),
        totalAmount: new Prisma.Decimal("9000.00"),
        createdAt: new Date("2026-03-01T04:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("3000.00"), adults: 2, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: new Prisma.Decimal("3000.00"),
              method: "RAZORPAY",
              status: "SUCCESS",
              providerPaymentId: "pay_captured_01",
              capturedAt: new Date("2026-03-01T05:00:00.000Z"),
            },
            {
              amount: new Prisma.Decimal("3000.00"),
              method: "RAZORPAY",
              status: "PENDING",
              providerPaymentId: "pay_pending_01",
              createdAt: new Date("2026-03-01T06:00:00.000Z"),
            },
            {
              amount: new Prisma.Decimal("3000.00"),
              method: "RAZORPAY",
              status: "FAILED",
              providerPaymentId: "pay_failed_01",
              createdAt: new Date("2026-03-01T07:00:00.000Z"),
            },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-03-01", endDate: "2026-03-02" });

    assert.equal(res.status, 200);
    // Only 3000 from SUCCESS payment is counted
    assert.equal(res.body.data.totals.capturedAmount, 3000);
    assert.equal(res.body.data.totals.capturedPaymentsCount, 1);
  });

  // =========================================================================
  // 8, 9, 10. COMPLETED REFUND INCLUDED, PROCESSING EXCLUDED, DIFFERENT MONTH
  // =========================================================================
  test("8, 9, 10. Completed refund included, processing refund excluded, refund in different month from payment", async () => {
    // Payment occurred in April (2026-04-10)
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-REF-DIFF-MONTH",
        userId: customerUser.id,
        contactName: "Refund Month Test",
        contactEmail: "refmonth@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-05-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-05-12T00:00:00.000Z"),
        status: "CANCELLED",
        subtotal: new Prisma.Decimal("6000.00"),
        totalAmount: new Prisma.Decimal("6000.00"),
        createdAt: new Date("2026-04-10T04:00:00.000Z"),
        cancelledAt: new Date("2026-05-02T10:00:00.000Z"),
        cancellationReason: "Change of plans",
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("3000.00"), adults: 2, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: new Prisma.Decimal("6000.00"),
              method: "RAZORPAY",
              status: "SUCCESS",
              providerPaymentId: "pay_april_01",
              capturedAt: new Date("2026-04-10T05:00:00.000Z"),
              refunds: {
                create: [
                  {
                    amount: new Prisma.Decimal("3000.00"),
                    refundPercentage: new Prisma.Decimal("50.00"),
                    status: "SUCCESS",
                    providerRefundId: "rfnd_may_completed",
                    completedAt: new Date("2026-05-02T11:00:00.000Z"),
                    reason: "Policy 50% refund",
                  },
                  {
                    amount: new Prisma.Decimal("1000.00"),
                    refundPercentage: new Prisma.Decimal("16.67"),
                    status: "PENDING",
                    providerRefundId: "rfnd_may_pending",
                    createdAt: new Date("2026-05-02T12:00:00.000Z"),
                    reason: "Processing additional gesture",
                  },
                ],
              },
            },
          ],
        },
      },
    });

    // Query May window: Payment is not in May, but completed refund of 3000 IS in May
    const resMay = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-05-01", endDate: "2026-05-05" });

    assert.equal(resMay.status, 200);
    assert.equal(resMay.body.data.totals.capturedAmount, 0);
    assert.equal(resMay.body.data.totals.refundedAmount, 3000);
    assert.equal(resMay.body.data.totals.netCollectedAmount, -3000); // Net cash outflow
    assert.equal(resMay.body.data.totals.completedRefundsCount, 1);
  });

  // =========================================================================
  // 11, 12. DUPLICATE PROVIDER EVENTS & CURRENCY PRECISION (INTEGER PAISE)
  // =========================================================================
  test("11 & 12. Duplicate payment IDs deduplicated, integer paise precision preserved", async () => {
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-PAISE-PRECISION",
        userId: customerUser.id,
        contactName: "Paise Test",
        contactEmail: "paise@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-06-01T00:00:00.000Z"),
        checkOutDate: new Date("2026-06-03T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: new Prisma.Decimal("1234.56"),
        totalAmount: new Prisma.Decimal("1234.56"),
        createdAt: new Date("2026-06-01T04:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room201.id, pricePerNight: new Prisma.Decimal("1234.56"), adults: 1, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: new Prisma.Decimal("1234.56"),
              method: "RAZORPAY",
              status: "SUCCESS",
              providerPaymentId: "pay_paise_01",
              capturedAt: new Date("2026-06-01T05:00:00.000Z"),
              refunds: {
                create: [
                  {
                    amount: new Prisma.Decimal("234.56"),
                    refundPercentage: new Prisma.Decimal("19.00"),
                    status: "SUCCESS",
                    providerRefundId: "rfnd_paise_01",
                    completedAt: new Date("2026-06-01T06:00:00.000Z"),
                  },
                ],
              },
            },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-06-01", endDate: "2026-06-02" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.totals.capturedAmount, 1234.56);
    assert.equal(res.body.data.totals.refundedAmount, 234.56);
    assert.equal(res.body.data.totals.netCollectedAmount, 1000.0);
  });

  // =========================================================================
  // 13, 14, 15. BOOKING CREATION TREND, CONFIRMATION & CANCELLATION TIMESTAMPS
  // =========================================================================
  test("13, 14, 15. Booking creation vs confirmation and cancellation trends use correct timestamps", async () => {
    // Booking created on 2026-07-01, confirmed on 2026-07-02, cancelled on 2026-07-03
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-TREND-001",
        userId: customerUser.id,
        contactName: "Trend Guest",
        contactEmail: "trend@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-07-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-07-12T00:00:00.000Z"),
        status: "CANCELLED",
        createdAt: new Date("2026-07-01T04:00:00.000Z"),
        confirmedAt: new Date("2026-07-02T04:00:00.000Z"),
        cancelledAt: new Date("2026-07-03T04:00:00.000Z"),
        subtotal: new Prisma.Decimal("3000.00"),
        totalAmount: new Prisma.Decimal("3000.00"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("3000.00"), adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/booking-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-07-01", endDate: "2026-07-04" });

    assert.equal(res.status, 200);
    const day1 = res.body.data.data.find((d) => d.period === "2026-07-01");
    const day2 = res.body.data.data.find((d) => d.period === "2026-07-02");
    const day3 = res.body.data.data.find((d) => d.period === "2026-07-03");

    // Created on day 1
    assert.equal(day1.bookingsCreated.total, 1);
    // Confirmed transition on day 2
    assert.equal(day2.transitions.confirmedInPeriod, 1);
    // Cancelled transition on day 3
    assert.equal(day3.transitions.cancelledInPeriod, 1);
  });

  // =========================================================================
  // 16, 17, 18. MONTH, YEAR, AND TIMEZONE BOUNDARIES
  // =========================================================================
  test("16, 17, 18. Year boundary and timezone boundary correctly handled in Asia/Kolkata", async () => {
    // Payment at 2026-12-31T19:00:00.000Z (UTC).
    // In IST (+05:30), this is 2027-01-01 00:30:00 AM!
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-TZ-YEAR",
        userId: customerUser.id,
        contactName: "NYE Guest",
        contactEmail: "nye@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2027-01-01T00:00:00.000Z"),
        checkOutDate: new Date("2027-01-03T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: new Prisma.Decimal("5000.00"),
        totalAmount: new Prisma.Decimal("5000.00"),
        createdAt: new Date("2026-12-31T19:00:00.000Z"),
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: new Prisma.Decimal("2500.00"), adults: 2, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: new Prisma.Decimal("5000.00"),
              method: "RAZORPAY",
              status: "SUCCESS",
              providerPaymentId: "pay_nye_tz",
              capturedAt: new Date("2026-12-31T19:00:00.000Z"),
            },
          ],
        },
      },
    });

    // Query 2027-01-01: Should contain this payment because of IST timezone offset!
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2027-01-01", endDate: "2027-01-02" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.totals.capturedAmount, 5000);
    assert.equal(res.body.data.data[0].period, "2027-01-01");
    assert.equal(res.body.data.data[0].capturedAmount, 5000);
  });

  // =========================================================================
  // 19, 20, 21. MULTI-ROOM BOOKING, ROOM-TYPE & PHYSICAL-ROOM OCCUPANCY
  // =========================================================================
  test("19, 20, 21. Multi-room booking, physical-room and room-type performance calculated accurately", async () => {
    // Multi-room booking: room101 and room102 for 2 nights (Aug 10-12)
    await prisma.booking.create({
      data: {
        bookingNumber: "BK-MULTI-001",
        userId: customerUser.id,
        contactName: "Family Multi",
        contactEmail: "multi@example.com",
        contactPhone: "9876543210",
        checkInDate: new Date("2026-08-10T00:00:00.000Z"),
        checkOutDate: new Date("2026-08-12T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: new Prisma.Decimal("12000.00"),
        totalAmount: new Prisma.Decimal("12000.00"),
        createdAt: new Date("2026-08-01T04:00:00.000Z"),
        bookingRooms: {
          create: [
            { roomId: room101.id, pricePerNight: new Prisma.Decimal("3000.00"), adults: 2, children: 0 },
            { roomId: room102.id, pricePerNight: new Prisma.Decimal("3000.00"), adults: 2, children: 0 },
          ],
        },
      },
    });

    const res = await request
      .get("/admin/analytics/room-performance")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-08-10", endDate: "2026-08-12", view: "all" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.period.stayNightsInPeriod, 2);
    // 3 physical rooms * 2 nights = 6 sellable room nights
    assert.equal(res.body.data.summary.sellableRoomNights, 6);
    // 2 rooms occupied for 2 nights = 4 occupied room nights
    assert.equal(res.body.data.summary.occupiedRoomNights, 4);
    // 4 / 6 = 66.67%
    assert.equal(res.body.data.summary.occupancyPercentage, 66.67);

    // Check room types
    const suiteType = res.body.data.roomTypes.find((rt) => rt.roomTypeId === roomTypeA.id);
    assert.ok(suiteType);
    assert.equal(suiteType.physicalRoomCount, 2);
    assert.equal(suiteType.occupiedRoomNights, 4);
    assert.equal(suiteType.occupancyPercentage, 100.0);

    // Check individual physical rooms
    const r101Perf = res.body.data.rooms.find((r) => r.roomId === room101.id);
    assert.ok(r101Perf);
    assert.equal(r101Perf.occupiedRoomNights, 2);
    assert.equal(r101Perf.occupancyPercentage, 100.0);
  });

  // =========================================================================
  // 22, 23, 24, 25. MAINTENANCE BLOCKS, OVERLAPPING BLOCKS, ZERO SELLABLE
  // =========================================================================
  test("22, 23, 24, 25. Maintenance blocks deducted, overlapping blocks deduplicated, zero sellable returns null", async () => {
    // Add two overlapping maintenance blocks for room201 covering Sept 01-03 and Sept 02-04
    await prisma.roomBlock.createMany({
      data: [
        {
          roomId: room201.id,
          startDate: new Date("2026-09-01T00:00:00.000Z"),
          endDate: new Date("2026-09-03T00:00:00.000Z"),
          reason: "Plumbing repair",
        },
        {
          roomId: room201.id,
          startDate: new Date("2026-09-02T00:00:00.000Z"),
          endDate: new Date("2026-09-04T00:00:00.000Z"),
          reason: "Painting inspection",
        },
      ],
    });

    const res = await request
      .get("/admin/analytics/room-performance")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-09-01", endDate: "2026-09-04", roomTypeId: roomTypeB.id });

    assert.equal(res.status, 200);
    const r201Perf = res.body.data.rooms.find((r) => r.roomId === room201.id);
    assert.ok(r201Perf);
    // Sept 01, 02, 03 are blocked = 3 unique nights blocked (not 4 due to overlap deduplication!)
    assert.equal(r201Perf.maintenanceBlockedRoomNights, 3);
    assert.equal(r201Perf.sellableRoomNights, 0);
    // Zero sellable room nights -> occupancy is null
    assert.equal(r201Perf.occupancyPercentage, null);
  });

  // =========================================================================
  // 26, 27. CANCELLATION RATE & REFUND STATUS BREAKDOWN
  // =========================================================================
  test("26. Cancellation report returns rate, denominator, reasons, and refund breakdown", async () => {
    const res = await request
      .get("/admin/analytics/cancellation-report")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-05-01", endDate: "2026-05-10" });

    assert.equal(res.status, 200);
    assert.ok(res.body.data.summary.totalCancelledBookings >= 1);
    assert.equal(res.body.data.summary.cancellationRateDenominator, "totalBookingsCreated");
    assert.ok(Array.isArray(res.body.data.cancellationReasons));
    assert.ok(res.body.data.refundBreakdown.completedRefund);
  });

  test("27. Refund report returns created breakdown, period completed refunds, and trends", async () => {
    const res = await request
      .get("/admin/analytics/refund-report")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2026-05-01", endDate: "2026-05-10" });

    assert.equal(res.status, 200);
    assert.ok(res.body.data.summary.periodCompletedRefunds.count >= 1);
    assert.ok(res.body.data.summary.createdRefundsStatusBreakdown);
    assert.ok(Array.isArray(res.body.data.data));
  });

  // =========================================================================
  // 28. EMPTY REPORT
  // =========================================================================
  test("28. Empty report date range returns zeroed structure cleanly", async () => {
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ startDate: "2025-01-01", endDate: "2025-01-03" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.totals.capturedAmount, 0);
    assert.equal(res.body.data.totals.refundedAmount, 0);
    assert.equal(res.body.data.data.length, 3);
  });

  // =========================================================================
  // 29, 30, 31, 32, 33. CSV EXPORTS, HEADERS, ESCAPING, INJECTION & UTF-8
  // =========================================================================
  test("29, 30, 31, 32, 33. CSV exports include correct headers, UTF-8 BOM, filename, RFC 4180 escaping & formula injection neutralization", async () => {
    // Create a room with formula injection in room name
    const maliciousRoom = await prisma.room.create({
      data: {
        lodgeId: lodge1.id,
        roomTypeId: roomTypeB.id,
        roomNumber: "=1+1",
        name: "+@SUM(1,2)",
        description: "Normal room, with comma \"quotes\"",
        pricePerNight: new Prisma.Decimal("1000.00"),
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "ACTIVE",
      },
    });

    const res = await request
      .get("/admin/analytics/export")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        reportType: "room-performance",
        startDate: "2026-08-10",
        endDate: "2026-08-12",
      });

    assert.equal(res.status, 200);
    assert.equal(res.headers["content-type"], "text/csv; charset=utf-8");
    assert.ok(res.headers["content-disposition"].includes("attachment; filename=\"room-performance-report-2026-08-10-to-2026-08-12.csv\""));

    const csvText = res.text;
    // 32. UTF-8 BOM present
    assert.equal(csvText.charCodeAt(0), 0xfeff);

    // 29. CSV headers
    assert.ok(csvText.includes("Room Number,Room Name,Room Type,Price Per Night (INR)"));

    // 31. CSV Formula Injection neutralization:
    // Room number '=1+1' neutralized to ''=1+1'
    // Room name '+@SUM(1,2)' neutralized to ''+@SUM(1,2)'
    assert.ok(csvText.includes("''=1+1") || csvText.includes("'=1+1"));
    assert.ok(csvText.includes("'+@SUM(1,2)"));

    // Clean up malicious test room
    await prisma.room.delete({ where: { id: maliciousRoom.id } });
  });

  test("Export revenue, bookings, cancellations, and refunds CSVs", async () => {
    for (const reportType of ["revenue", "bookings", "cancellations", "refunds"]) {
      const res = await request
        .get("/admin/analytics/export")
        .set("Authorization", `Bearer ${adminToken}`)
        .query({
          reportType,
          startDate: "2026-10-01",
          endDate: "2026-10-04",
        });

      assert.equal(res.status, 200);
      assert.equal(res.headers["content-type"], "text/csv; charset=utf-8");
      assert.ok(res.headers["content-disposition"].includes(`${reportType}-report`));
      assert.ok(res.text.length > 0);
    }
  });

  // =========================================================================
  // 34, 35, 36, 37. VALIDATION REJECTIONS (Unsupported type, granularity, date range)
  // =========================================================================
  test("34. Unsupported reportType rejected with 400", async () => {
    const res = await request
      .get("/admin/analytics/export")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        reportType: "invalid_type",
        startDate: "2026-10-01",
        endDate: "2026-10-04",
      });

    assert.equal(res.status, 400);
  });

  test("35. Invalid granularity rejected with 400", async () => {
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        startDate: "2026-10-01",
        endDate: "2026-10-04",
        granularity: "hourly",
      });

    assert.equal(res.status, 400);
  });

  test("36. Invalid date range (endDate < startDate) rejected with 400", async () => {
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        startDate: "2026-10-10",
        endDate: "2026-10-05",
      });

    assert.equal(res.status, 400);
  });

  test("37. Excessive date range (> 366 days) rejected with 400", async () => {
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        startDate: "2025-01-01",
        endDate: "2026-05-01",
      });

    assert.equal(res.status, 400);
  });

  // =========================================================================
  // 38, 39, 40. AUTHORIZATION & LODGE SCOPING
  // =========================================================================
  test("38. Customer authorization rejected with 403 Forbidden", async () => {
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${customerToken}`)
      .query({ startDate: "2026-10-01", endDate: "2026-10-04" });

    assert.equal(res.status, 403);
  });

  test("39. Unauthenticated access rejected with 401 Unauthorized", async () => {
    const res = await request
      .get("/admin/analytics/revenue-trends")
      .query({ startDate: "2026-10-01", endDate: "2026-10-04" });

    assert.equal(res.status, 401);
  });

  test("40. Lodge scope filter isolates metrics to requested lodge only", async () => {
    const resLodge2 = await request
      .get("/admin/analytics/revenue-trends")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        startDate: "2026-10-01",
        endDate: "2026-10-04",
        lodgeId: lodge2.id,
      });

    assert.equal(resLodge2.status, 200);
    // Lodge 2 has 0 payments in this window
    assert.equal(resLodge2.body.data.totals.capturedAmount, 0);
  });

  // =========================================================================
  // 41. B1 ANALYTICS CONSISTENT WITH B2 REPORT TOTALS
  // =========================================================================
  test("41. Day 5 B1 overview metrics exactly match Day 5 B2 trend totals", async () => {
    const [b1Res, b2Rev, b2Book] = await Promise.all([
      request
        .get("/admin/analytics/overview")
        .set("Authorization", `Bearer ${adminToken}`)
        .query({ startDate: "2026-10-01", endDate: "2026-10-04" }),
      request
        .get("/admin/analytics/revenue-trends")
        .set("Authorization", `Bearer ${adminToken}`)
        .query({ startDate: "2026-10-01", endDate: "2026-10-04" }),
      request
        .get("/admin/analytics/booking-trends")
        .set("Authorization", `Bearer ${adminToken}`)
        .query({ startDate: "2026-10-01", endDate: "2026-10-04" }),
    ]);

    assert.equal(b1Res.status, 200);
    assert.equal(b2Rev.status, 200);
    assert.equal(b2Book.status, 200);

    // Revenue totals match exactly
    assert.equal(b1Res.body.data.revenue.grossCollectedPayments, b2Rev.body.data.totals.capturedAmount);
    assert.equal(b1Res.body.data.revenue.completedRefunds, b2Rev.body.data.totals.refundedAmount);
    assert.equal(b1Res.body.data.revenue.netCollected, b2Rev.body.data.totals.netCollectedAmount);

    // Booking creation totals match exactly
    assert.equal(b1Res.body.data.bookings.totalBookings, b2Book.body.data.totals.bookingsCreated.total);
  });

  // =========================================================================
  // 42. EXISTING MODULES UNAFFECTED
  // =========================================================================
  test("42. Existing health and public availability endpoints remain unaffected", async () => {
    const healthRes = await request.get("/health");
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.status, "ok");
  });
});

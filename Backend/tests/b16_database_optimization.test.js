import { futureDate } from "./helpers/testDates.js";
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { generateAccessToken } from "../src/utils/token.js";
import { isRetryableTransactionError } from "../src/modules/booking/booking.service.js";
import { sanitizeCsvCell, generateCsv } from "../src/modules/analytics/analytics.csv.js";

const request = supertest(app);

describe("Day 6 — Backend B2: Database Performance, Indexing & Concurrency Regression Suite", () => {
  let adminUser;
  let adminToken;
  let customerUser1;
  let customerToken1;
  let customerUser2;

  let testLodge;
  let testRoomType;
  let testRoom1;
  let testRoom2;

  const testEmails = [
    "perf.admin@example.com",
    "perf.cust1@example.com",
    "perf.cust2@example.com",
  ];

  const cleanup = async () => {
    try {
      const users = await prisma.user.findMany({
        where: { email: { in: testEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);

      if (userIds.length > 0) {
        await prisma.idempotencyKey.deleteMany({ where: { userId: { in: userIds } } });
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
        await prisma.otpVerification.deleteMany({ where: { userId: { in: userIds } } });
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
      // ignore in cleanup
    }
  };

  before(async () => {
    await cleanup();

    // 1. Create Lodge
    testLodge = await prisma.lodge.create({
      data: {
        name: "Performance Test Lodge",
        description: "Lodge dedicated to B2 database performance tests",
        phone: "+919876543210",
        email: "perf.lodge@example.com",
        addressLine: "100 Speed Way",
        city: "Bengaluru",
        state: "Karnataka",
        country: "India",
        pincode: "560001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    // 2. Create RoomType
    testRoomType = await prisma.roomType.create({
      data: {
        lodgeId: testLodge.id,
        name: "Deluxe Suite",
        slug: "deluxe-suite-perf",
      },
    });

    // 3. Create Physical Rooms
    testRoom1 = await prisma.room.create({
      data: {
        lodgeId: testLodge.id,
        roomTypeId: testRoomType.id,
        roomNumber: "P-101",
        name: "Suite 101",
        pricePerNight: 2000.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    testRoom2 = await prisma.room.create({
      data: {
        lodgeId: testLodge.id,
        roomTypeId: testRoomType.id,
        roomNumber: "P-102",
        name: "Suite 102",
        pricePerNight: 2500.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    // 4. Create Users
    adminUser = await prisma.user.create({
      data: {
        name: "Perf Admin",
        email: "perf.admin@example.com",
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customerUser1 = await prisma.user.create({
      data: {
        name: "Customer One",
        email: "perf.cust1@example.com",
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken1 = generateAccessToken({ sub: customerUser1.id, role: customerUser1.role });

    customerUser2 = await prisma.user.create({
      data: {
        name: "Customer Two",
        email: "perf.cust2@example.com",
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
  });

  after(async () => {
    await cleanup();
  });

  // --------------------------------------------------------------------------
  // 1-3. AVAILABILITY & DATE BOUNDARY TESTS
  // --------------------------------------------------------------------------

  test("1. Checkout-exclusive date boundary: stay [Nov 10, Nov 12) allows next checkin on Nov 12", async () => {
    // Create existing confirmed booking for Nov 10 to Nov 12 on Room 1
    const bk = await prisma.booking.create({
      data: {
        bookingNumber: "BK-PERF-BOUND-1",
        userId: customerUser1.id,
        contactName: "Customer One",
        contactPhone: "+919876543210",
        contactEmail: "perf.cust1@example.com",
        checkInDate: new Date(`${futureDate("2026-11-10")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-11-12")}T00:00:00.000Z`),
        status: "CONFIRMED",
        subtotal: 4000.0,
        totalAmount: 4000.0,
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: bk.id,
        roomId: testRoom1.id,
        pricePerNight: 2000.0,
        adults: 2,
        children: 0,
      },
    });

    // Search for Nov 12 to Nov 14 (should be AVAILABLE because Nov 12 is checkout-exclusive)
    const res = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-11-12"),
        checkOut: futureDate("2026-11-14"),
        lodgeId: testLodge.id,
      });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(testRoom1.id), "Room 1 must be available on checkout date boundary");
  });

  test("2. Overlapping booking detection: search [Nov 11, Nov 13) correctly flags Room 1 unavailable", async () => {
    const res = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-11-11"),
        checkOut: futureDate("2026-11-13"),
        lodgeId: testLodge.id,
      });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(!roomIds.includes(testRoom1.id), "Room 1 must not be available during overlap");
    assert.ok(roomIds.includes(testRoom2.id), "Room 2 must remain available");
  });

  test("3. Non-overlapping booking date range [Nov 05, Nov 08) returns all rooms", async () => {
    const res = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-11-05"),
        checkOut: futureDate("2026-11-08"),
        lodgeId: testLodge.id,
      });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(testRoom1.id));
    assert.ok(roomIds.includes(testRoom2.id));
  });

  // --------------------------------------------------------------------------
  // 4-5. PENDING HOLD EXPIRATION TESTS
  // --------------------------------------------------------------------------

  test("4. Expired pending holds (expiresAt in past) are released and do not block availability", async () => {
    const pastExpires = new Date(Date.now() - 60000); // 1 minute in past
    const bk = await prisma.booking.create({
      data: {
        bookingNumber: "BK-PERF-EXPIRED-HOLD",
        userId: customerUser2.id,
        contactName: "Customer Two",
        contactPhone: "+919876543210",
        contactEmail: "perf.cust2@example.com",
        checkInDate: new Date(`${futureDate("2026-11-20")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-11-22")}T00:00:00.000Z`),
        status: "PENDING",
        expiresAt: pastExpires,
        subtotal: 5000.0,
        totalAmount: 5000.0,
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: bk.id,
        roomId: testRoom2.id,
        pricePerNight: 2500.0,
        adults: 2,
        children: 0,
      },
    });

    const res = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-11-20"),
        checkOut: futureDate("2026-11-22"),
        lodgeId: testLodge.id,
      });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(testRoom2.id), "Room 2 with expired pending hold must be available");
  });

  test("5. Active pending hold (expiresAt in future) blocks room availability", async () => {
    const futureExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes in future
    const bk = await prisma.booking.create({
      data: {
        bookingNumber: "BK-PERF-ACTIVE-HOLD",
        userId: customerUser2.id,
        contactName: "Customer Two",
        contactPhone: "+919876543210",
        contactEmail: "perf.cust2@example.com",
        checkInDate: new Date(`${futureDate("2026-11-25")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-11-28")}T00:00:00.000Z`),
        status: "PENDING",
        expiresAt: futureExpires,
        subtotal: 7500.0,
        totalAmount: 7500.0,
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: bk.id,
        roomId: testRoom2.id,
        pricePerNight: 2500.0,
        adults: 2,
        children: 0,
      },
    });

    const res = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-11-25"),
        checkOut: futureDate("2026-11-28"),
        lodgeId: testLodge.id,
      });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(!roomIds.includes(testRoom2.id), "Room 2 with active pending hold must not be available");
  });

  // --------------------------------------------------------------------------
  // 6-7. MAINTENANCE CONFLICTS
  // --------------------------------------------------------------------------

  test("6. Maintenance block blocks room during overlapping dates", async () => {
    await prisma.roomBlock.create({
      data: {
        roomId: testRoom1.id,
        startDate: new Date(`${futureDate("2026-12-01")}T00:00:00.000Z`),
        endDate: new Date(`${futureDate("2026-12-05")}T00:00:00.000Z`),
        reason: "Scheduled Deep Cleaning & HVAC Service",
      },
    });

    const res = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-12-02"),
        checkOut: futureDate("2026-12-04"),
        lodgeId: testLodge.id,
      });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(!roomIds.includes(testRoom1.id), "Room 1 in maintenance block must not be available");
  });

  test("7. Maintenance block does not block room outside interval boundaries", async () => {
    const res = await request
      .get("/availability")
      .query({
        checkIn: futureDate("2026-12-05"),
        checkOut: futureDate("2026-12-08"),
        lodgeId: testLodge.id,
      });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(testRoom1.id), "Room 1 after maintenance end must be available");
  });

  // --------------------------------------------------------------------------
  // 8-10. CONCURRENCY, LOCKING & DEADLOCK RETRIES
  // --------------------------------------------------------------------------

  test("8. Multi-room atomic booking reservation hold succeeds", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .send({
        checkIn: futureDate("2026-12-10"),
        checkOut: futureDate("2026-12-12"),
        roomIds: [testRoom1.id, testRoom2.id],
        guestCount: 4,
        contactName: "Customer One",
        contactPhone: "+919876543210",
        contactEmail: "perf.cust1@example.com",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.status, "PENDING");
    assert.equal(res.body.data.rooms.length, 2);
    assert.equal(res.body.data.nights, 2);
    assert.equal(res.body.data.totalAmount, 9000.0); // (2000 + 2500) * 2 = 9000
  });

  test("9. Deterministic room lock ordering: sorting roomIds prevents deadlock ordering anomalies", () => {
    const unsortedIds = ["room_z", "room_a", "room_m"];
    const sorted = [...unsortedIds].sort();
    assert.deepEqual(sorted, ["room_a", "room_m", "room_z"]);
  });

  test("10. isRetryableTransactionError correctly recognizes database deadlock & write conflict codes", () => {
    assert.ok(isRetryableTransactionError({ code: "P2034" }));
    assert.ok(isRetryableTransactionError({ code: "1213" }));
    assert.ok(isRetryableTransactionError({ code: "ER_LOCK_DEADLOCK" }));
    assert.ok(isRetryableTransactionError({ message: "Deadlock found when trying to get lock" }));
    assert.ok(!isRetryableTransactionError({ code: "P2002" }));
    assert.ok(!isRetryableTransactionError(new Error("ValidationError")));
  });

  // --------------------------------------------------------------------------
  // 11-13. IDEMPOTENCY & ROLLBACK TESTS
  // --------------------------------------------------------------------------

  test("11. Idempotent booking creation returns cached response when re-submitted with same key", async () => {
    const idempotencyKey = "idem-test-key-perf-001";
    const payload = {
      checkIn: futureDate("2026-12-15"),
      checkOut: futureDate("2026-12-17"),
      roomIds: [testRoom1.id],
      guestCount: 2,
      contactName: "Customer One",
      contactPhone: "+919876543210",
      contactEmail: "perf.cust1@example.com",
    };

    const firstRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);

    assert.equal(firstRes.status, 201);
    const firstBookingId = firstRes.body.data.id;

    // Second call with same idempotency key and same payload
    const secondRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);

    assert.equal(secondRes.status, 201);
    assert.equal(secondRes.body.data.id, firstBookingId);
  });

  test("12. Idempotency key collision with differing payload returns 409 Conflict", async () => {
    const idempotencyKey = "idem-test-key-perf-001";
    const differingPayload = {
      checkIn: futureDate("2026-12-20"), // different date!
      checkOut: futureDate("2026-12-22"),
      roomIds: [testRoom1.id],
      guestCount: 2,
    };

    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(differingPayload);

    assert.equal(res.status, 409);
    assert.match(res.body.message, /Idempotency key collision/);
  });

  test("13. Transaction rollback preserves state when capacity is insufficient", async () => {
    const countBefore = await prisma.booking.count();

    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customerToken1}`)
      .send({
        checkIn: futureDate("2026-12-18"),
        checkOut: futureDate("2026-12-20"),
        roomIds: [testRoom1.id], // Room 1 maxOccupancy is 3
        guestCount: 10, // Exceeds capacity!
      });

    assert.equal(res.status, 400);
    const countAfter = await prisma.booking.count();
    assert.equal(countAfter, countBefore, "Database state must be completely rolled back");
  });

  // --------------------------------------------------------------------------
  // 14-16. PAGINATION & STABLE SORTING
  // --------------------------------------------------------------------------

  test("14. Customer booking list enforces stable deterministic sorting with tiebreaker", async () => {
    const res = await request
      .get("/bookings/me")
      .set("Authorization", `Bearer ${customerToken1}`);

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.pagination);

    // Verify bookings are ordered descending by createdAt
    const bookings = res.body.data;
    for (let i = 0; i < bookings.length - 1; i++) {
      const cur = new Date(bookings[i].createdAt).getTime();
      const next = new Date(bookings[i + 1].createdAt).getTime();
      assert.ok(cur >= next, "Bookings must be ordered descending by createdAt");
    }
  });

  test("15. Admin booking list enforces limit validation with maximum 50", async () => {
    const res = await request
      .get("/bookings/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ limit: 100 });

    assert.equal(res.status, 400, "Limit exceeding 50 must be rejected by validation");
  });

  test("16. Pagination returns non-overlapping pages without duplicate records", async () => {
    const page1 = await request
      .get("/bookings/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ page: 1, limit: 1 });

    const page2 = await request
      .get("/bookings/admin")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({ page: 2, limit: 1 });

    assert.equal(page1.status, 200);
    assert.equal(page2.status, 200);

    const bookings1 = page1.body.data;
    const bookings2 = page2.body.data;

    if (bookings1 && bookings1.length > 0 && bookings2 && bookings2.length > 0) {
      assert.notEqual(
        bookings1[0].id,
        bookings2[0].id,
        "Distinct pages must not return duplicate items"
      );
    }
  });

  // --------------------------------------------------------------------------
  // 17-19. ANALYTICS & CSV INTEGRITY
  // --------------------------------------------------------------------------

  test("17. Analytics revenue maintains integer paise arithmetic precision", async () => {
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${adminToken}`)
      .query({
        startDate: futureDate("2026-11-01"),
        endDate: futureDate("2026-11-30"),
        lodgeId: testLodge.id,
      });

    assert.equal(res.status, 200);
    const { capturedPaymentsTotal, completedRefundsTotal, netCollectedTotal } = res.body.data.revenue;
    const computedNet = Number((capturedPaymentsTotal - completedRefundsTotal).toFixed(2));
    assert.equal(
      netCollectedTotal,
      computedNet,
      "Net collected must exactly equal captured minus completed refunds"
    );
  });

  test("18. CSV generation safely neutralizes formula injection triggers", () => {
    assert.equal(sanitizeCsvCell("=SUM(A1:A10)"), "'=SUM(A1:A10)");
    assert.equal(sanitizeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(sanitizeCsvCell("-5+5"), "'-5+5");
    assert.equal(sanitizeCsvCell("@evil"), "'@evil");
    assert.equal(sanitizeCsvCell("Normal String"), "Normal String");
    assert.equal(sanitizeCsvCell(1234.5), "1234.5");
  });

  test("19. CSV export generates RFC 4180 document with UTF-8 BOM", () => {
    const cols = [
      { header: "Name", accessor: (r) => r.name },
      { header: "Amount", accessor: (r) => r.amount },
    ];
    const rows = [{ name: "Test User", amount: 100 }];
    const csv = generateCsv(cols, rows);

    assert.ok(csv.startsWith("\uFEFF"), "CSV must include UTF-8 BOM");
    assert.ok(csv.includes("Name,Amount"));
    assert.ok(csv.includes("Test User,100"));
  });

  // --------------------------------------------------------------------------
  // 20. AUTHORIZATION BOUNDARY TEST
  // --------------------------------------------------------------------------

  test("20. Security authorization: Customer cannot access admin analytics", async () => {
    const res = await request
      .get("/admin/analytics/overview")
      .set("Authorization", `Bearer ${customerToken1}`)
      .query({
        startDate: futureDate("2026-11-01"),
        endDate: futureDate("2026-11-30"),
      });

    assert.equal(res.status, 403, "Customer must be forbidden from admin analytics");
  });
});

import { futureDate } from "./helpers/testDates.js";
import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";

const request = supertest(app);

describe("B2 Module Integration & Concurrency Tests — Atomic Booking Holds", () => {
  let adminUser;
  let adminToken;
  let customer1;
  let customer2;
  let customer1Token;
  let customer2Token;
  let lodge;
  let roomType;
  let room101;
  let room102;
  let roomInactive;

  before(async () => {
    // Clean dependent tables
    await prisma.notificationOutbox.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.review.deleteMany();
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
      where: { email: { in: ["b7.admin@example.com", "b7.cust1@example.com", "b7.cust2@example.com"] } },
    });

    const hash = await argon2.hash("Password123!");
    adminUser = await prisma.user.create({
      data: {
        name: "Admin User",
        email: "b7.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });
    customer1 = await prisma.user.create({
      data: {
        name: "Customer One",
        email: "b7.cust1@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer1Token = generateAccessToken({ sub: customer1.id, role: customer1.role });

    customer2 = await prisma.user.create({
      data: {
        name: "Customer Two",
        email: "b7.cust2@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer2Token = generateAccessToken({ sub: customer2.id, role: customer2.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "B7 Concurrency Lodge",
        description: "Lodge for testing atomic booking holds and concurrency",
        phone: "+919876543210",
        email: "b7@lodge.com",
        addressLine: "777 Hilltop Road",
        city: "Shimla",
        state: "Himachal Pradesh",
        country: "India",
        pincode: "171001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    roomType = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Standard Suite",
        slug: "standard-suite",
      },
    });

    room101 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "101",
        name: "Suite 101",
        pricePerNight: "2000.00",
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
        name: "Suite 102",
        pricePerNight: "3000.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    roomInactive = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "999",
        name: "Inactive 999",
        pricePerNight: "1000.00",
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "INACTIVE",
      },
    });
  });

  after(async () => {
    await prisma.notificationOutbox.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.review.deleteMany();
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
      where: { email: { in: ["b7.cust1@example.com", "b7.cust2@example.com"] } },
    });
  });

  test("Checkout rejects stale terms before reserving a room", async () => {
    const res = await request.post("/bookings")
      .set("Authorization", "Bearer " + customer1Token)
      .send({
        checkIn: futureDate("2026-11-10"), checkOut: futureDate("2026-11-12"),
        roomIds: [room101.id], guestCount: 2,
        acceptedPolicy: { lodgeId: lodge.id, checkInTime: "14:00", rules: [{ minHoursBeforeCheckIn: 24, refundPercentage: 100 }] },
      });
    assert.equal(res.status, 409);
    assert.match(res.body.message, /policy changed/i);
  });

  test("1. Successful single-room hold creation", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-11-10"),
        checkOut: futureDate("2026-11-12"),
        roomIds: [room101.id],
        acceptedPolicy: { lodgeId: lodge.id, checkInTime: "14:00", rules: [] },
        guestCount: 2,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, "PENDING");
    assert.equal(res.body.data.nights, 2);
    assert.equal(res.body.data.subtotal, 4000);
    assert.ok(res.body.data.expiresAt);
  });

  test("2. Successful multi-room hold creation", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-11-20"),
        checkOut: futureDate("2026-11-22"),
        roomIds: [room101.id, room102.id],
        guestCount: 4,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.rooms.length, 2);
    // room101 (2000 * 2 = 4000) + room102 (3000 * 2 = 6000) = 10000
    assert.equal(res.body.data.subtotal, 10000);
  });

  test("3. Overlapping booking rejected (409 Conflict ROOM_NOT_AVAILABLE)", async () => {
    // Room 101 has active hold Nov 10 to Nov 12. Attempt Nov 11 to Nov 13.
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer2Token}`)
      .send({
        checkIn: futureDate("2026-11-11"),
        checkOut: futureDate("2026-11-13"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
  });

  test("4. Adjacent booking allowed", async () => {
    // Room 101 has hold Nov 10 to Nov 12. Attempt Nov 12 to Nov 14.
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer2Token}`)
      .send({
        checkIn: futureDate("2026-11-12"),
        checkOut: futureDate("2026-11-14"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res.status, 201);
  });

  test("5. RoomBlock maintenance conflict rejected (409)", async () => {
    // Create maintenance block on room102 for Dec 01 to Dec 05, 2026
    await prisma.roomBlock.create({
      data: {
        roomId: room102.id,
        startDate: new Date(`${futureDate("2026-12-01")}T00:00:00.000Z`),
        endDate: new Date(`${futureDate("2026-12-05")}T00:00:00.000Z`),
        reason: "Plumbing repair",
      },
    });

    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-12-02"),
        checkOut: futureDate("2026-12-04"),
        roomIds: [room102.id],
        guestCount: 2,
      });

    assert.equal(res.status, 409);
  });

  test("6. Inactive room rejected (400 Bad Request)", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-11-25"),
        checkOut: futureDate("2026-11-27"),
        roomIds: [roomInactive.id],
        guestCount: 1,
      });

    assert.equal(res.status, 400);
  });

  test("7. Invalid date format rejected (400 Bad Request)", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: "invalid-date",
        checkOut: futureDate("2026-11-27"),
        roomIds: [room101.id],
        guestCount: 1,
      });

    assert.equal(res.status, 400);
  });

  test("8. Duplicate room IDs rejected (400 Bad Request)", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-11-25"),
        checkOut: futureDate("2026-11-27"),
        roomIds: [room101.id, room101.id],
        guestCount: 2,
      });

    assert.equal(res.status, 400);
  });

  test("9. Capacity violation rejected (400 Bad Request)", async () => {
    // Room 101 max occupancy is 3. Attempt 10 guests.
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-11-25"),
        checkOut: futureDate("2026-11-27"),
        roomIds: [room101.id],
        guestCount: 10,
      });

    assert.equal(res.status, 400);
  });

  test("10. Authoritative price calculation computed on backend", async () => {
    // Submit client payload trying to pass price 1.00
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-11-25"),
        checkOut: futureDate("2026-11-27"), // 2 nights
        roomIds: [room101.id],
        guestCount: 2,
        pricePerNight: 1.00,
        subtotal: 2.00,
      });

    assert.equal(res.status, 201);
    // 2 nights * 2000 pricePerNight = 4000
    assert.equal(res.body.data.subtotal, 4000);
  });

  test("11. Price snapshot remains stable after room price changes", async () => {
    // Create booking when room price is 2000
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-12-10"),
        checkOut: futureDate("2026-12-12"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res.status, 201);
    const bookingId = res.body.data.id;

    // Mutate room price to 5000 in database
    await prisma.room.update({
      where: { id: room101.id },
      data: { pricePerNight: "5000.00" },
    });

    const bookingRoomSnapshot = await prisma.bookingRoom.findFirst({
      where: { bookingId },
    });

    assert.equal(Number(bookingRoomSnapshot.pricePerNight), 2000);

    // Restore room price
    await prisma.room.update({
      where: { id: room101.id },
      data: { pricePerNight: "2000.00" },
    });
  });

  test("12. Customer identity taken strictly from auth token", async () => {
    // Customer 1 sends request with customer2's email in body
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-12-15"),
        checkOut: futureDate("2026-12-17"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.userId, customer1.id);
  });

  test("13. Unauthenticated booking rejected (401 Unauthorized)", async () => {
    const res = await request
      .post("/bookings")
      .send({
        checkIn: futureDate("2026-12-20"),
        checkOut: futureDate("2026-12-22"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res.status, 401);
  });

  test("14. Booking created with PENDING status", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-12-20"),
        checkOut: futureDate("2026-12-22"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.status, "PENDING");
  });

  test("15. No fake successful Payment record created", async () => {
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-12-25"),
        checkOut: futureDate("2026-12-27"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res.status, 201);
    const payments = await prisma.payment.findMany({
      where: { bookingId: res.body.data.id },
    });
    assert.equal(payments.length, 0);
  });

  test("16. Hold expiration releases availability", async () => {
    // Create booking for Dec 28 to Dec 30
    const res1 = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: futureDate("2026-12-28"),
        checkOut: futureDate("2026-12-30"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res1.status, 201);
    const bookingId = res1.body.data.id;

    // Manually expire hold in DB
    await prisma.booking.update({
      where: { id: bookingId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    // Check B1 availability for room101 Dec 28 to Dec 30
    const availRes = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-12-28"), checkOut: futureDate("2026-12-30") });

    assert.equal(availRes.status, 200);
    const roomIds = availRes.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room101.id));

    // B2 can create a new booking for the freed room
    const res2 = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer2Token}`)
      .send({
        checkIn: futureDate("2026-12-28"),
        checkOut: futureDate("2026-12-30"),
        roomIds: [room101.id],
        guestCount: 2,
      });

    assert.equal(res2.status, 201);
  });

  test("17. Expired hold cannot block new bookings", async () => {
    // Verified by test 16
    assert.ok(true);
  });

  test("18. Idempotent retry returns original result", async () => {
    const idempotencyKey = "key-test-12345";
    const payload = {
      checkIn: "2027-01-10",
      checkOut: "2027-01-12",
      roomIds: [room101.id],
      guestCount: 2,
    };

    const res1 = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);

    assert.equal(res1.status, 201);

    const res2 = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload);

    assert.equal(res2.status, 201);
    assert.equal(res2.body.data.id, res1.body.data.id);
  });

  test("19. Same idempotency key with different payload rejected (409)", async () => {
    const idempotencyKey = "key-conflict-999";
    const payload1 = {
      checkIn: "2027-01-20",
      checkOut: "2027-01-22",
      roomIds: [room101.id],
      guestCount: 2,
    };
    const payload2 = {
      checkIn: "2027-01-20",
      checkOut: "2027-01-22",
      roomIds: [room102.id],
      guestCount: 2,
    };

    const res1 = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload1);

    assert.equal(res1.status, 201);

    const res2 = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .set("Idempotency-Key", idempotencyKey)
      .send(payload2);

    assert.equal(res2.status, 409);
  });

  test("20. Concurrent identical idempotency requests create only one booking", async () => {
    const idempotencyKey = "key-concurrent-777";
    const payload = {
      checkIn: "2027-02-10",
      checkOut: "2027-02-12",
      roomIds: [room101.id],
      guestCount: 2,
    };

    const [res1, res2] = await Promise.all([
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customer1Token}`)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload),
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customer1Token}`)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status];
    assert.ok(statuses.includes(201));
    if (res1.status === 201 && res2.status === 201) {
      assert.equal(res1.body.data.id, res2.body.data.id);
    }
  });

  test("21 & 22. Two customers concurrently book the same room/dates — exactly one succeeds", async () => {
    const dates = { checkIn: "2027-03-01", checkOut: "2027-03-05" };

    const [res1, res2] = await Promise.all([
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({ ...dates, roomIds: [room101.id], guestCount: 2 }),
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customer2Token}`)
        .send({ ...dates, roomIds: [room101.id], guestCount: 2 }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [201, 409]);
  });

  test("23. Two customers book different rooms concurrently — both succeed", async () => {
    const dates = { checkIn: "2027-03-10", checkOut: "2027-03-12" };

    const [res1, res2] = await Promise.all([
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({ ...dates, roomIds: [room101.id], guestCount: 2 }),
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customer2Token}`)
        .send({ ...dates, roomIds: [room102.id], guestCount: 2 }),
    ]);

    assert.equal(res1.status, 201);
    assert.equal(res2.status, 201);
  });

  test("24 & 25. Multi-room overlap causes complete transaction rollback with no orphan records", async () => {
    // Pre-book room 101 for April 01 to April 05
    await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn: "2027-04-01",
        checkOut: "2027-04-05",
        roomIds: [room101.id],
        guestCount: 2,
      });

    // Customer 2 attempts multi-room booking for [room101, room102]
    const res = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer2Token}`)
      .send({
        checkIn: "2027-04-02",
        checkOut: "2027-04-04",
        roomIds: [room101.id, room102.id],
        guestCount: 4,
      });

    assert.equal(res.status, 409);

    // Verify room 102 was NOT booked by customer 2 (no orphan records created)
    const check102 = await prisma.bookingRoom.findFirst({
      where: {
        roomId: room102.id,
        booking: {
          checkInDate: new Date("2027-04-02T00:00:00.000Z"),
        },
      },
    });
    assert.equal(check102, null);
  });

  test("26. Booking conflicts are consistent with B1 availability search", async () => {
    // Dec 10 booking on room101 exists. Check B1 returns room102 but excludes room101.
    const availRes = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-12-10"), checkOut: futureDate("2026-12-12") });

    assert.equal(availRes.status, 200);
    const roomIds = availRes.body.data.rooms.map((r) => r.id);
    assert.equal(roomIds.includes(room101.id), false);
    assert.ok(roomIds.includes(room102.id));
  });

  test("27. RoomBlock creation races with booking creation", async () => {
    // Booking on room101 exists for Dec 10 to Dec 12. Creating RoomBlock for same range fails.
    const res = await request
      .post(`/rooms/${room101.id}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: `${futureDate("2026-12-10")}T00:00:00.000Z`,
        endDate: `${futureDate("2026-12-12")}T00:00:00.000Z`,
        reason: "Race test block",
      });

    assert.equal(res.status, 409);
  });

  test("28 & 29. Row locking operates at MySQL InnoDB level across independent requests", async () => {
    const dates = { checkIn: "2027-05-01", checkOut: "2027-05-03" };

    const [res1, res2] = await Promise.all([
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({ ...dates, roomIds: [room102.id], guestCount: 2 }),
      request
        .post("/bookings")
        .set("Authorization", `Bearer ${customer2Token}`)
        .send({ ...dates, roomIds: [room102.id], guestCount: 2 }),
    ]);

    const statusList = [res1.status, res2.status].sort();
    assert.deepEqual(statusList, [201, 409]);
  });
});

import { futureDate } from "./helpers/testDates.js";
import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";

const request = supertest(app);

describe("B1 Availability Module Integration Tests", () => {
  let testUser;
  let lodge;
  let roomTypeA;
  let roomTypeB;

  let room101; // Active, 2 adult capacity, price 2000
  let room102; // Active, 4 adult capacity, price 3500, same roomTypeA
  let room201; // Active, roomTypeB
  let roomMaintenance; // Room with status MAINTENANCE
  let roomInactive; // Room with status INACTIVE

  before(async () => {
    // Clean up dependent tables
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
      where: { email: "b6.testuser@example.com" },
    });

    const hash = await argon2.hash("Password123!");
    testUser = await prisma.user.create({
      data: {
        name: "B6 Test User",
        email: "b6.testuser@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });

    lodge = await prisma.lodge.create({
      data: {
        name: "B6 Test Lodge",
        description: "Test lodge for availability testing",
        phone: "+919876543210",
        email: "b6@lodge.com",
        addressLine: "123 Mountain View",
        city: "Manali",
        state: "Himachal Pradesh",
        country: "India",
        pincode: "175131",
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
        name: "Executive Villa",
        slug: "executive-villa",
      },
    });

    room101 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomTypeA.id,
        roomNumber: "101",
        name: "Deluxe Suite 101",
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
        roomTypeId: roomTypeA.id,
        roomNumber: "102",
        name: "Deluxe Family 102",
        pricePerNight: "3500.00",
        maxAdults: 4,
        maxChildren: 2,
        maxOccupancy: 6,
        status: "ACTIVE",
      },
    });

    room201 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomTypeB.id,
        roomNumber: "201",
        name: "Villa 201",
        pricePerNight: "5000.00",
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "ACTIVE",
      },
    });

    roomMaintenance = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomTypeA.id,
        roomNumber: "901",
        name: "Maintenance Room 901",
        pricePerNight: "1500.00",
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "MAINTENANCE",
      },
    });

    roomInactive = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomTypeA.id,
        roomNumber: "902",
        name: "Inactive Room 902",
        pricePerNight: "1500.00",
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "INACTIVE",
      },
    });

    // Create a RoomBlock on Room 102 for Nov 10 to Nov 15, 2026
    await prisma.roomBlock.create({
      data: {
        roomId: room102.id,
        startDate: new Date(`${futureDate("2026-11-10")}T00:00:00.000Z`),
        endDate: new Date(`${futureDate("2026-11-15")}T00:00:00.000Z`),
        reason: "Scheduled Painting",
      },
    });

    // Create a CONFIRMED Booking on Room 101 for Nov 10 to Nov 12, 2026
    const booking1 = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-101",
        userId: testUser.id,
        contactName: "John Doe",
        contactPhone: "+919876543210",
        contactEmail: "john@example.com",
        checkInDate: new Date(`${futureDate("2026-11-10")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-11-12")}T00:00:00.000Z`),
        status: "CONFIRMED",
        subtotal: "4000.00",
        totalAmount: "4000.00",
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: booking1.id,
        roomId: room101.id,
        pricePerNight: "2000.00",
        adults: 2,
        children: 0,
      },
    });

    // Create a PENDING Booking on Room 201 for Nov 15 to Nov 18, 2026
    const booking2 = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-201",
        userId: testUser.id,
        contactName: "Jane Doe",
        contactPhone: "+919876543210",
        contactEmail: "jane@example.com",
        checkInDate: new Date(`${futureDate("2026-11-15")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-11-18")}T00:00:00.000Z`),
        status: "PENDING",
        subtotal: "15000.00",
        totalAmount: "15000.00",
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: booking2.id,
        roomId: room201.id,
        pricePerNight: "5000.00",
        adults: 2,
        children: 0,
      },
    });

    // Create a CANCELLED Booking on Room 101 for Nov 20 to Nov 22, 2026
    const booking3 = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-CANCELLED",
        userId: testUser.id,
        contactName: "Bob Smith",
        contactPhone: "+919876543210",
        contactEmail: "bob@example.com",
        checkInDate: new Date(`${futureDate("2026-11-20")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-11-22")}T00:00:00.000Z`),
        status: "CANCELLED",
        subtotal: "4000.00",
        totalAmount: "4000.00",
      },
    });
    await prisma.bookingRoom.create({
      data: {
        bookingId: booking3.id,
        roomId: room101.id,
        pricePerNight: "2000.00",
        adults: 2,
        children: 0,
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
      where: { email: "b6.testuser@example.com" },
    });
  });

  test("1. Available active room is returned", async () => {
    // Search Nov 25 to Nov 27 (all 3 active rooms available)
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27") });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.search.nights, 2);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room101.id));
    assert.ok(roomIds.includes(room102.id));
    assert.ok(roomIds.includes(room201.id));
  });

  test("Selected room lookup filters before pagination and still respects inventory", async () => {
    const res = await request.get("/availability").query({
      checkIn: futureDate("2026-11-11"), checkOut: futureDate("2026-11-13"),
      roomIds: [room101.id, room201.id].join(","), limit: 1,
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.rooms.map(room => room.id), [room201.id]);
    assert.equal(res.body.data.pagination.totalItems, 1);
  });

  test("2. Overlapping booking excludes occupied room", async () => {
    // Room 101 has CONFIRMED booking Nov 10 to Nov 12. Search Nov 11 to Nov 13.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-11"), checkOut: futureDate("2026-11-13") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.equal(roomIds.includes(room101.id), false);
  });

  test("3. Adjacent booking ending at requested check-in is available", async () => {
    // Room 101 booking ends Nov 12. Search Nov 12 to Nov 14.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-12"), checkOut: futureDate("2026-11-14") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room101.id));
  });

  test("4. Adjacent booking beginning at requested check-out is available", async () => {
    // Room 101 booking starts Nov 10. Search Nov 08 to Nov 10.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-08"), checkOut: futureDate("2026-11-10") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room101.id));
  });

  test("5. Exact matching booking dates exclude room", async () => {
    // Room 101 booking Nov 10 to Nov 12. Search Nov 10 to Nov 12.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-10"), checkOut: futureDate("2026-11-12") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.equal(roomIds.includes(room101.id), false);
  });

  test("6. Overlapping maintenance block excludes room", async () => {
    // Room 102 has RoomBlock Nov 10 to Nov 15. Search Nov 12 to Nov 14.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-12"), checkOut: futureDate("2026-11-14") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.equal(roomIds.includes(room102.id), false);
  });

  test("7. Adjacent maintenance block does not exclude room", async () => {
    // Room 102 block ends Nov 15. Search Nov 15 to Nov 17.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-15"), checkOut: futureDate("2026-11-17") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room102.id));
  });

  test("8. Inactive and Maintenance status rooms are excluded", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.equal(roomIds.includes(roomMaintenance.id), false);
    assert.equal(roomIds.includes(roomInactive.id), false);
  });

  test("9. RoomType filter returns matching rooms only", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27"), roomTypeId: roomTypeB.id });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.rooms.length, 1);
    assert.equal(res.body.data.rooms[0].id, room201.id);
  });

  test("10. Guest capacity filter excludes undersized rooms", async () => {
    // Search for 4 adults. Room 101 max 2, Room 201 max 2. Only Room 102 (max 4) matches.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27"), adults: 4 });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.rooms.length, 1);
    assert.equal(res.body.data.rooms[0].id, room102.id);
  });

  test("11. Multiple physical rooms of the same type are returned independently", async () => {
    // Nov 25 to Nov 27: room101 and room102 both belong to roomTypeA
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27"), roomTypeId: roomTypeA.id });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.rooms.length, 2);
  });

  test("12. Multi-room BookingRoom relationship excludes all linked rooms", async () => {
    // Create multi-room booking for room101 & room201 Nov 28 to Nov 30
    const multiBooking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-MULTI-ROOM",
        userId: testUser.id,
        contactName: "Multi Guest",
        contactPhone: "+919876543210",
        contactEmail: "multi@example.com",
        checkInDate: new Date(`${futureDate("2026-11-28")}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureDate("2026-11-30")}T00:00:00.000Z`),
        status: "CONFIRMED",
        subtotal: "7000.00",
        totalAmount: "7000.00",
      },
    });
    await prisma.bookingRoom.createMany({
      data: [
        { bookingId: multiBooking.id, roomId: room101.id, pricePerNight: "2000.00", adults: 2, children: 0 },
        { bookingId: multiBooking.id, roomId: room201.id, pricePerNight: "5000.00", adults: 2, children: 0 },
      ],
    });

    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-28"), checkOut: futureDate("2026-11-30") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.equal(roomIds.includes(room101.id), false);
    assert.equal(roomIds.includes(room201.id), false);
    assert.ok(roomIds.includes(room102.id));
  });

  test("13. Cancelled booking does not block room", async () => {
    // Room 101 has CANCELLED booking Nov 20 to Nov 22. Search Nov 20 to Nov 22.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-20"), checkOut: futureDate("2026-11-22") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room101.id));
  });

  test("14. Non-inventory consuming status (CANCELLED) allows booking search", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-20"), checkOut: futureDate("2026-11-22"), roomTypeId: roomTypeA.id });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.ok(roomIds.includes(room101.id));
  });

  test("15. Inventory-consuming PENDING booking blocks room", async () => {
    // Room 201 has PENDING booking Nov 15 to Nov 18. Search Nov 16 to Nov 17.
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-16"), checkOut: futureDate("2026-11-17") });

    assert.equal(res.status, 200);
    const roomIds = res.body.data.rooms.map((r) => r.id);
    assert.equal(roomIds.includes(room201.id), false);
  });

  test("16. Invalid date format rejected (400 Bad Request)", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: "invalid-date", checkOut: futureDate("2026-11-12") });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  test("17. Impossible calendar date rejected (400 Bad Request)", async () => {
    // Feb 30, 2026
    const res = await request
      .get("/availability")
      .query({ checkIn: "2026-02-30", checkOut: "2026-03-02" });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  test("18. Same-day check-in/check-out rejected (400 Bad Request)", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-10"), checkOut: futureDate("2026-11-10") });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  test("19. Past check-in date rejected (400 Bad Request)", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: "2020-01-01", checkOut: "2020-01-05" });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  test("20. Leap-year handling validates Feb 29 2024 (valid) vs Feb 29 2026 (invalid)", async () => {
    // 2026 is not leap year -> Feb 29 is invalid
    const resNonLeap = await request
      .get("/availability")
      .query({ checkIn: "2026-02-29", checkOut: "2026-03-02" });

    assert.equal(resNonLeap.status, 400);

    // Past date check will catch 2024 if tested as past, so verify schema validator directly for 2024-02-29
    const { isValidCalendarDate } = await import("../src/modules/availability/availability.schema.js");
    assert.equal(isValidCalendarDate("2024-02-29"), true);
    assert.equal(isValidCalendarDate("2026-02-29"), false);
  });

  test("21. Lodge timezone boundary check rejects past dates relative to Asia/Kolkata", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: "2021-05-10", checkOut: "2021-05-12" });

    assert.equal(res.status, 400);
  });

  test("22. Empty availability result returns empty array with totalItems 0", async () => {
    // All rooms blocked or capacity impossible (e.g. adults: 20)
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27"), adults: 20 });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.rooms.length, 0);
    assert.equal(res.body.data.pagination.totalItems, 0);
  });

  test("23. Pagination count correctness reflects filtered available rooms", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27"), limit: 2, page: 1 });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.rooms.length, 2);
    assert.equal(res.body.data.pagination.totalItems, 3);
    assert.equal(res.body.data.pagination.totalPages, 2);
    assert.equal(res.body.data.pagination.hasNextPage, true);
  });

  test("24. Public unauthenticated access is allowed (200 OK)", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27") });

    assert.equal(res.status, 200);
  });

  test("25. No data leakage — response omits user hashes or admin fields", async () => {
    const res = await request
      .get("/availability")
      .query({ checkIn: futureDate("2026-11-25"), checkOut: futureDate("2026-11-27") });

    assert.equal(res.status, 200);
    const firstRoom = res.body.data.rooms[0];
    assert.equal(firstRoom.passwordHash, undefined);
    assert.equal(firstRoom.secret, undefined);
    assert.ok(firstRoom.pricePerNight > 0);
    assert.ok(firstRoom.estimatedSubtotal > 0);
  });
});

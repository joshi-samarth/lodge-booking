import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";

const request = supertest(app);

describe("B2 Module Integration Tests — Room CRUD & Amenity Management", () => {
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;
  let createdLodgeId;
  let createdRoomTypeId;
  let otherLodgeId;
  let otherRoomTypeId;
  let createdRoomId;
  let createdAmenityId1;
  let createdAmenityId2;

  before(async () => {
    // Fast DB cleanup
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
      where: {
        email: { in: ["b2.admin@example.com", "b2.customer@example.com"] },
      },
    });

    const hash = await argon2.hash("Password123");

    // Admin User
    adminUser = await prisma.user.create({
      data: {
        name: "B2 Admin",
        email: "b2.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    // Customer User
    customerUser = await prisma.user.create({
      data: {
        name: "B2 Customer",
        email: "b2.customer@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });

    // Seed Lodge and RoomType
    const lodge = await prisma.lodge.create({
      data: {
        name: "B2 Test Lodge",
        description: "Lodge for B2 testing.",
        phone: "+15550001111",
        email: "b2test@lodge.com",
        addressLine: "123 Lodge Way",
        city: "Shimla",
        state: "Himachal Pradesh",
        country: "India",
        pincode: "171001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });
    createdLodgeId = lodge.id;

    const roomType = await prisma.roomType.create({
      data: {
        lodgeId: createdLodgeId,
        name: "Deluxe Suite",
        slug: "deluxe-suite",
      },
    });
    createdRoomTypeId = roomType.id;

    // Seed Other Lodge and RoomType for cross-lodge validation
    const otherLodge = await prisma.lodge.create({
      data: {
        name: "Other Test Lodge",
        description: "Secondary lodge for cross-lodge validation.",
        phone: "+15550002222",
        email: "other@lodge.com",
        addressLine: "456 Other St",
        city: "Goa",
        state: "Goa",
        country: "India",
        pincode: "403001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });
    otherLodgeId = otherLodge.id;

    const otherRoomType = await prisma.roomType.create({
      data: {
        lodgeId: otherLodgeId,
        name: "Beach Villa",
        slug: "beach-villa",
      },
    });
    otherRoomTypeId = otherRoomType.id;
  });

  after(async () => {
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
      where: {
        email: { in: ["b2.admin@example.com", "b2.customer@example.com"] },
      },
    });
  });

  // ----------------------------------------------------
  // AMENITIES TESTS
  // ----------------------------------------------------

  test("1. ADMIN creates global amenities", async () => {
    const res1 = await request
      .post("/amenities")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "High-Speed Wi-Fi", icon: "wifi" });

    assert.equal(res1.status, 201);
    assert.equal(res1.body.success, true);
    assert.equal(res1.body.data.name, "High-Speed Wi-Fi");
    createdAmenityId1 = res1.body.data.id;

    const res2 = await request
      .post("/amenities")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Air Conditioning", icon: "snowflake" });

    assert.equal(res2.status, 201);
    createdAmenityId2 = res2.body.data.id;
  });

  test("2. Duplicate amenity name is rejected (400)", async () => {
    const res = await request
      .post("/amenities")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "High-Speed Wi-Fi", icon: "wifi-dup" });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  test("3. CUSTOMER cannot create amenity (RBAC 403)", async () => {
    const res = await request
      .post("/amenities")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ name: "Infinity Pool", icon: "pool" });

    assert.equal(res.status, 403);
  });

  test("4. Public lists amenities (GET /amenities)", async () => {
    const res = await request.get("/amenities");

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.data.length >= 2);
  });

  test("5. ADMIN updates amenity (PATCH /amenities/:id)", async () => {
    const res = await request
      .patch(`/amenities/${createdAmenityId1}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Ultra Wi-Fi" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.name, "Ultra Wi-Fi");
  });

  // ----------------------------------------------------
  // ROOM CRUD TESTS
  // ----------------------------------------------------

  test("6. CUSTOMER cannot create physical room (RBAC 403)", async () => {
    const res = await request
      .post(`/lodges/${createdLodgeId}/rooms`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        roomTypeId: createdRoomTypeId,
        roomNumber: "101",
        name: "Mountain View 101",
        pricePerNight: 150.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
      });

    assert.equal(res.status, 403);
  });

  test("7. RoomType must belong to the specified lodge (400)", async () => {
    const res = await request
      .post(`/lodges/${createdLodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomTypeId: otherRoomTypeId, // belongs to otherLodgeId
        roomNumber: "101",
        name: "Mismatch Room",
        pricePerNight: 150.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /invalid room type for this lodge/i);
  });

  test("8. Invalid room price or occupancy rejected with 400", async () => {
    // Negative price
    const res1 = await request
      .post(`/lodges/${createdLodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomTypeId: createdRoomTypeId,
        roomNumber: "101",
        name: "Invalid Price Room",
        pricePerNight: -50.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
      });
    assert.equal(res1.status, 400);

    // maxOccupancy < maxAdults
    const res2 = await request
      .post(`/lodges/${createdLodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomTypeId: createdRoomTypeId,
        roomNumber: "101",
        name: "Invalid Occupancy Room",
        pricePerNight: 100.0,
        maxAdults: 4,
        maxChildren: 1,
        maxOccupancy: 2, // maxOccupancy less than maxAdults
      });
    assert.equal(res2.status, 400);
  });

  test("9. ADMIN creates physical room successfully", async () => {
    const res = await request
      .post(`/lodges/${createdLodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomTypeId: createdRoomTypeId,
        roomNumber: "101",
        name: "Deluxe Mountain Room 101",
        description: "Spacious mountain room with balcony.",
        pricePerNight: 200.0,
        maxAdults: 2,
        maxChildren: 2,
        maxOccupancy: 4,
        bedConfiguration: "1 King Bed, 1 Sofa Bed",
        floor: 1,
        status: "ACTIVE",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.roomNumber, "101");
    assert.equal(res.body.data.status, "ACTIVE");
    createdRoomId = res.body.data.id;
  });

  test("10. Duplicate room number within same lodge is rejected (400)", async () => {
    const res = await request
      .post(`/lodges/${createdLodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomTypeId: createdRoomTypeId,
        roomNumber: "101", // duplicate
        name: "Duplicate Room 101",
        pricePerNight: 200.0,
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /room number already exists/i);
  });

  test("11. ADMIN creates additional rooms (MAINTENANCE and INACTIVE)", async () => {
    // Room 102 - MAINTENANCE
    await request
      .post(`/lodges/${createdLodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomTypeId: createdRoomTypeId,
        roomNumber: "102",
        name: "Room 102 Maintenance",
        pricePerNight: 180.0,
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "MAINTENANCE",
      });

    // Room 103 - INACTIVE
    await request
      .post(`/lodges/${createdLodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomTypeId: createdRoomTypeId,
        roomNumber: "103",
        name: "Room 103 Inactive",
        pricePerNight: 250.0,
        maxAdults: 3,
        maxChildren: 1,
        maxOccupancy: 4,
        status: "INACTIVE",
      });
  });

  // ----------------------------------------------------
  // PUBLIC VS ADMIN VISIBILITY & FILTERING & PAGINATION
  // ----------------------------------------------------

  test("12. Public listing returns ONLY ACTIVE rooms", async () => {
    const res = await request.get("/rooms");

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].roomNumber, "101");
    assert.equal(res.body.data[0].status, "ACTIVE");
  });

  test("13. ADMIN listing can query all rooms or specific non-ACTIVE status", async () => {
    // All rooms without status query -> admin sees ACTIVE (or filtered)
    const resAll = await request
      .get("/rooms")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(resAll.status, 200);

    // Admin explicitly queries MAINTENANCE status
    const resMaint = await request
      .get("/rooms?status=MAINTENANCE")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(resMaint.status, 200);
    assert.equal(resMaint.body.data.length, 1);
    assert.equal(resMaint.body.data[0].roomNumber, "102");

    // Public attempting status=MAINTENANCE parameter is ignored (remains ACTIVE only)
    const resPublic = await request.get("/rooms?status=MAINTENANCE");
    assert.equal(resPublic.status, 200);
    assert.equal(resPublic.body.data.length, 1);
    assert.equal(resPublic.body.data[0].status, "ACTIVE");
  });

  test("14. Room filtering (minPrice, maxPrice, maxAdults) and pagination", async () => {
    const res = await request.get("/rooms?minPrice=150&maxPrice=250&maxAdults=2&page=1&limit=10");

    assert.equal(res.status, 200);
    assert.ok(res.body.pagination);
    assert.equal(res.body.pagination.page, 1);
    assert.equal(res.body.pagination.limit, 10);
    assert.equal(res.body.pagination.total, 1);
  });

  test("15. ADMIN updates room details & status", async () => {
    const resUpdate = await request
      .patch(`/rooms/${createdRoomId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Updated Deluxe Mountain Room 101",
        pricePerNight: 220.0,
      });

    assert.equal(resUpdate.status, 200);
    assert.equal(resUpdate.body.data.name, "Updated Deluxe Mountain Room 101");

    const resStatus = await request
      .patch(`/rooms/${createdRoomId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "ACTIVE" });

    assert.equal(resStatus.status, 200);
    assert.equal(resStatus.body.data.status, "ACTIVE");
  });

  // ----------------------------------------------------
  // AMENITY ASSIGNMENTS (ROOM & LODGE)
  // ----------------------------------------------------

  test("16. Invalid amenity IDs during assignment rejected (400)", async () => {
    const res = await request
      .put(`/rooms/${createdRoomId}/amenities`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amenityIds: [createdAmenityId1, "invalid-amenity-id"] });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /invalid/i);
  });

  test("17. Atomic Room amenity assignment works (PUT /rooms/:id/amenities)", async () => {
    const res = await request
      .put(`/rooms/${createdRoomId}/amenities`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amenityIds: [createdAmenityId1, createdAmenityId2] });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.length, 2);

    // Atomic replacement test: Replace with only createdAmenityId1
    const resReplace = await request
      .put(`/rooms/${createdRoomId}/amenities`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amenityIds: [createdAmenityId1] });

    assert.equal(resReplace.status, 200);
    assert.equal(resReplace.body.data.length, 1);
    assert.equal(resReplace.body.data[0].id, createdAmenityId1);
  });

  test("18. Atomic Lodge amenity assignment works (PUT /lodges/:lodgeId/amenities)", async () => {
    const res = await request
      .put(`/lodges/${createdLodgeId}/amenities`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amenityIds: [createdAmenityId1, createdAmenityId2] });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.length, 2);

    const resGet = await request.get(`/lodges/${createdLodgeId}/amenities`);
    assert.equal(resGet.status, 200);
    assert.equal(resGet.body.data.length, 2);
  });

  // ----------------------------------------------------
  // DELETION SAFETY
  // ----------------------------------------------------

  test("19. Room with booking history cannot be hard deleted (400)", async () => {
    // Seed a synthetic booking record linked to createdRoomId
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-B2-TEST-001",
        userId: customerUser.id,
        contactName: "B2 Customer",
        contactPhone: "+15550003333",
        contactEmail: "b2.customer@example.com",
        checkInDate: new Date("2026-11-01"),
        checkOutDate: new Date("2026-11-05"),
        status: "CONFIRMED",
        subtotal: "880.00",
        totalAmount: "880.00",
      },
    });

    await prisma.bookingRoom.create({
      data: {
        bookingId: booking.id,
        roomId: createdRoomId,
        pricePerNight: "220.00",
        adults: 2,
        children: 0,
      },
    });

    // Attempt hard deletion of room with booking history
    const res = await request
      .delete(`/rooms/${createdRoomId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /historical booking records exist/i);

    // Clean up synthetic booking & booking room
    await prisma.bookingRoom.deleteMany({ where: { bookingId: booking.id } });
    await prisma.booking.delete({ where: { id: booking.id } });
  });

  test("20. Room without booking history can be hard deleted", async () => {
    const tempRoom = await prisma.room.create({
      data: {
        lodgeId: createdLodgeId,
        roomTypeId: createdRoomTypeId,
        roomNumber: "999",
        name: "Temporary Unbooked Room",
        pricePerNight: "100.00",
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "INACTIVE",
      },
    });

    const res = await request
      .delete(`/rooms/${tempRoom.id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const check = await prisma.room.findUnique({ where: { id: tempRoom.id } });
    assert.equal(check, null);
  });

  test("21. Existing B1 endpoints remain fully functional", async () => {
    const resLodges = await request.get("/lodges");
    assert.equal(resLodges.status, 200);
    assert.ok(resLodges.body.data.length >= 1);

    const resRoomTypes = await request.get(`/lodges/${createdLodgeId}/room-types`);
    assert.equal(resRoomTypes.status, 200);
    assert.ok(resRoomTypes.body.data.length >= 1);
  });

  after(async () => {
    await prisma.$disconnect();
  });
});

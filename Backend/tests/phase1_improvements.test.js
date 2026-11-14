import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";

const request = supertest(app);

describe("Phase 1 UI/UX & BugFix Integration Tests", () => {
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;
  let testLodge;
  let testRoomType;
  let testAmenity1;
  let testAmenity2;

  before(async () => {
    // Cleanup existing test records safely
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.review.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.roomBlock.deleteMany();
    await prisma.roomAmenity.deleteMany();
    await prisma.lodgeAmenity.deleteMany();
    await prisma.image.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.cancellationRule.deleteMany();
    await prisma.amenity.deleteMany();
    await prisma.lodge.deleteMany();
    await prisma.user.deleteMany({
      where: {
        email: { in: ["p1.admin@example.com", "p1.customer@example.com"] },
      },
    });

    const hash = await argon2.hash("Password123!");

    adminUser = await prisma.user.create({
      data: {
        name: "Phase1 Admin",
        email: "p1.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });

    customerUser = await prisma.user.create({
      data: {
        name: "Phase1 Customer",
        email: "p1.customer@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });

    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });

    // Create seed amenities
    testAmenity1 = await prisma.amenity.create({
      data: {
        name: "High-Speed Wi-Fi",
        icon: "Wifi",
      },
    });

    testAmenity2 = await prisma.amenity.create({
      data: {
        name: "Private Mountain Balcony",
        icon: "Mountain",
      },
    });

    // Create base lodge with common amenity
    testLodge = await prisma.lodge.create({
      data: {
        name: "Pinecrest Alpine Retreat",
        description: "Luxury eco-lodge nestled in pine forests",
        phone: "+919876543210",
        email: "info@pinecrest-alpine.com",
        addressLine: "42 Cloud Forest Road",
        city: "Munnar",
        state: "Kerala",
        country: "India",
        pincode: "685612",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    // Link testAmenity1 to Lodge
    await prisma.lodgeAmenity.create({
      data: {
        lodgeId: testLodge.id,
        amenityId: testAmenity1.id,
      },
    });

    // Create room type
    testRoomType = await prisma.roomType.create({
      data: {
        lodgeId: testLodge.id,
        name: "Pine Forest Suite",
        slug: "pine-forest-suite",
      },
    });
  });

  after(async () => {
    await prisma.$disconnect();
  });

  test("1. Single-lodge policy rejects creating a second lodge", async () => {
    const res = await request
      .post("/lodges")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Second Lodge Attempt",
        description: "Should be rejected by single-lodge policy",
        phone: "+919876543211",
        email: "second@pinecrest.com",
        addressLine: "100 Other Road",
        city: "Manali",
        state: "Himachal Pradesh",
        country: "India",
        pincode: "175131",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /single lodge/i);
  });

  test("2. Customer is rejected from creating a physical room (403)", async () => {
    const res = await request
      .post(`/lodges/${testLodge.id}/rooms`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        roomNumber: "101",
        name: "Unauthorized Room",
        roomTypeId: testRoomType.id,
        pricePerNight: 4000,
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
      });

    assert.equal(res.status, 403);
  });

  test("3. Backend rejects physical room creation when maxOccupancy != maxAdults + maxChildren (400)", async () => {
    const res = await request
      .post(`/lodges/${testLodge.id}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomNumber: "101",
        name: "Formula Mismatch Room",
        roomTypeId: testRoomType.id,
        pricePerNight: 4000,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 2, // INVALID: 2 !== 2 + 1
      });

    assert.equal(res.status, 400);
    const hasCapacityError = JSON.stringify(res.body).includes("Total max occupancy must equal max adults plus max children");
    assert.ok(hasCapacityError, "Should contain capacity formula mismatch error");
  });

  test("4. Backend successfully creates room when capacity formula is valid (201)", async () => {
    const res = await request
      .post(`/lodges/${testLodge.id}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomNumber: "101",
        name: "Pine Suite 101",
        roomTypeId: testRoomType.id,
        pricePerNight: 4200,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3, // VALID: 3 === 2 + 1
        floor: 1,
        bedConfiguration: "1 King Bed + 1 Daybed",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.roomNumber, "101");
    assert.equal(res.body.data.maxOccupancy, 3);
  });

  test("5. Amenity inheritance: Effective Room Amenities = Lodge Amenities ∪ Room Amenities with deduplication", async () => {
    // Fetch the room created in previous test
    const room = await prisma.room.findFirst({
      where: { roomNumber: "101" },
    });
    assert.ok(room);

    // Assign Room Amenity: both testAmenity1 (duplicate of lodge) and testAmenity2 (room-specific)
    await prisma.roomAmenity.createMany({
      data: [
        { roomId: room.id, amenityId: testAmenity1.id }, // also in Lodge
        { roomId: room.id, amenityId: testAmenity2.id }, // in room only
      ],
    });

    const res = await request.get(`/rooms/${room.id}`);
    assert.equal(res.status, 200);

    const roomDetails = res.body.data;
    assert.ok(roomDetails.lodgeAmenities, "Should return lodgeAmenities");
    assert.ok(roomDetails.roomAmenities, "Should return roomAmenities");
    assert.ok(roomDetails.effectiveAmenities, "Should return effectiveAmenities");

    // Lodge amenities should have High-Speed Wi-Fi
    assert.equal(roomDetails.lodgeAmenities.length, 1);
    assert.equal(roomDetails.lodgeAmenities[0].name, "High-Speed Wi-Fi");

    // Room amenities should have both
    assert.equal(roomDetails.roomAmenities.length, 2);

    // Effective amenities should be deduplicated (2 unique amenities, NOT 3)
    assert.equal(roomDetails.effectiveAmenities.length, 2);
    const names = roomDetails.effectiveAmenities.map((a) => a.name);
    assert.ok(names.includes("High-Speed Wi-Fi"));
    assert.ok(names.includes("Private Mountain Balcony"));
  });

  test("6. Image limit enforcement: Enforces maximum 5 images per room", async () => {
    const room = await prisma.room.findFirst({
      where: { roomNumber: "101" },
    });
    assert.ok(room);

    // Insert 5 images into database directly for this room
    for (let i = 1; i <= 5; i++) {
      await prisma.image.create({
        data: {
          roomId: room.id,
          url: `https://res.cloudinary.com/demo/image/upload/sample_room_${i}.jpg`,
          publicId: `sample_room_${i}`,
          isPrimary: i === 1,
          sortOrder: i,
        },
      });
    }

    // Attempt to upload another image via API — service checks total limit of 5
    // Create valid 1x1 dummy PNG buffer
    const pngBuffer = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
      0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
      0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
      0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
      0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
      0x42, 0x60, 0x82
    ]);

    const res = await request
      .post(`/rooms/${room.id}/images`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("images", pngBuffer, "test-6.png");

    assert.equal(res.status, 400);
    assert.match(res.body.message, /maximum of 5 images/i);
  });

  test("7. GET /api/v1/lodges includes room counts and physical rooms", async () => {
    const res = await request.get("/lodges");
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 1);

    const lodge = res.body.data[0];
    assert.ok(lodge._count);
    assert.equal(lodge._count.roomTypes, 1);
    assert.equal(lodge._count.rooms, 1);
  });
});

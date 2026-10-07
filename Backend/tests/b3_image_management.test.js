import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";

const request = supertest(app);

// Valid 1x1 pixel PNG buffer
const validPngBuffer = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
  0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f,
  0x15, 0xc4, 0x89,
]);

// Valid minimal JPEG buffer
const validJpegBuffer = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00,
  0x60, 0x00, 0x60, 0x00, 0x00, 0xff, 0xd9,
]);

// Invalid fake file buffer (txt/raw binary)
const invalidFileBuffer = Buffer.from("THIS_IS_NOT_AN_IMAGE_FILE_BUFFER");

describe("B3 Module Integration Tests — Cloudinary Image Management", () => {
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;
  let lodgeId;
  let activeRoomId;
  let inactiveRoomId;
  let lodgeImageId1;
  let lodgeImageId2;
  let roomImageId1;

  before(async () => {
    // Cleanup DB tables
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
      where: {
        email: { in: ["b3.admin@example.com", "b3.customer@example.com"] },
      },
    });

    const hash = await argon2.hash("Password123");

    adminUser = await prisma.user.create({
      data: {
        name: "B3 Admin",
        email: "b3.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customerUser = await prisma.user.create({
      data: {
        name: "B3 Customer",
        email: "b3.customer@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });

    const lodge = await prisma.lodge.create({
      data: {
        name: "B3 Grand Mountain Lodge",
        description: "Luxury mountain resort for B3 testing.",
        phone: "+15559990000",
        email: "b3grand@lodge.com",
        addressLine: "789 Peak Blvd",
        city: "Manali",
        state: "Himachal Pradesh",
        country: "India",
        pincode: "175131",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });
    lodgeId = lodge.id;

    const roomType = await prisma.roomType.create({
      data: {
        lodgeId,
        name: "Royal Suite",
        slug: "royal-suite",
      },
    });

    const activeRoom = await prisma.room.create({
      data: {
        lodgeId,
        roomTypeId: roomType.id,
        roomNumber: "301",
        name: "Active Royal Room 301",
        pricePerNight: "300.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });
    activeRoomId = activeRoom.id;

    const inactiveRoom = await prisma.room.create({
      data: {
        lodgeId,
        roomTypeId: roomType.id,
        roomNumber: "302",
        name: "Inactive Maintenance Room 302",
        pricePerNight: "280.00",
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
        status: "INACTIVE",
      },
    });
    inactiveRoomId = inactiveRoom.id;
  });

  after(async () => {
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
      where: {
        email: { in: ["b3.admin@example.com", "b3.customer@example.com"] },
      },
    });
  });

  // ----------------------------------------------------
  // UPLOAD & AUTHORIZATION TESTS
  // ----------------------------------------------------

  test("1. CUSTOMER cannot upload lodge image (RBAC 403)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/images`)
      .set("Authorization", `Bearer ${customerToken}`)
      .attach("images", validPngBuffer, "test.png");

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  test("2. Upload with invalid file buffer header rejected (400)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/images`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("images", invalidFileBuffer, "fake_image.png");

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /invalid or corrupted image/i);
  });

  test("3. Upload to non-existent lodge rejected (404)", async () => {
    const res = await request
      .post("/lodges/non-existent-lodge-id/images")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("images", validPngBuffer, "test.png");

    assert.equal(res.status, 404);
  });

  test("4. ADMIN uploads first image for Lodge (automatically set as primary)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/images`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("images", validPngBuffer, "lodge_view.png");

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 1);

    const img = res.body.data[0];
    assert.equal(img.lodgeId, lodgeId);
    assert.equal(img.roomId, null); // Ownership rule: roomId strictly null
    assert.equal(img.isPrimary, true); // First image automatically primary
    assert.equal(img.sortOrder, 0);

    lodgeImageId1 = img.id;
  });

  test("5. ADMIN uploads second image for Lodge (not primary by default)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/images`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("images", validJpegBuffer, "lodge_lobby.jpg");

    assert.equal(res.status, 201);
    const img = res.body.data[0];
    assert.equal(img.lodgeId, lodgeId);
    assert.equal(img.roomId, null);
    assert.equal(img.isPrimary, false); // second image is not primary
    assert.equal(img.sortOrder, 1);

    lodgeImageId2 = img.id;
  });

  test("6. ADMIN uploads image for Room (ownership rule: roomId set, lodgeId null)", async () => {
    const res = await request
      .post(`/rooms/${activeRoomId}/images`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("images", validPngBuffer, "room_bed.png");

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);

    const img = res.body.data[0];
    assert.equal(img.roomId, activeRoomId);
    assert.equal(img.lodgeId, null); // Ownership rule: lodgeId strictly null
    assert.equal(img.isPrimary, true); // First image for room is primary

    roomImageId1 = img.id;
  });

  // ----------------------------------------------------
  // PUBLIC GALLERY RETRIEVAL & VISIBILITY
  // ----------------------------------------------------

  test("7. Public retrieves lodge images sorted with primary first", async () => {
    const res = await request.get(`/lodges/${lodgeId}/images`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.length, 2);
    assert.equal(res.body.data[0].id, lodgeImageId1);
    assert.equal(res.body.data[0].isPrimary, true);
    assert.equal(res.body.data[1].id, lodgeImageId2);
    assert.equal(res.body.data[1].isPrimary, false);
  });

  test("8. Public retrieves active room images", async () => {
    const res = await request.get(`/rooms/${activeRoomId}/images`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].id, roomImageId1);
  });

  test("9. Public user cannot retrieve images for inactive/hidden room (404)", async () => {
    const res = await request.get(`/rooms/${inactiveRoomId}/images`);

    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });

  test("10. Admin can retrieve images for inactive room", async () => {
    const res = await request
      .get(`/rooms/${inactiveRoomId}/images`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  // ----------------------------------------------------
  // PRIMARY SELECTION & REORDERING
  // ----------------------------------------------------

  test("11. ADMIN changes primary image for Lodge (atomic clear + set)", async () => {
    const res = await request
      .patch(`/images/${lodgeImageId2}/primary`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.id, lodgeImageId2);
    assert.equal(res.body.data.isPrimary, true);

    // Verify previous primary (lodgeImageId1) is now isPrimary: false
    const check1 = await prisma.image.findUnique({ where: { id: lodgeImageId1 } });
    assert.equal(check1.isPrimary, false);
  });

  test("12. ADMIN reorders lodge images atomically", async () => {
    const res = await request
      .put("/images/reorder")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ownerType: "LODGE",
        ownerId: lodgeId,
        imageIds: [lodgeImageId2, lodgeImageId1],
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const img2 = res.body.data.find((i) => i.id === lodgeImageId2);
    const img1 = res.body.data.find((i) => i.id === lodgeImageId1);

    assert.equal(img2.sortOrder, 0);
    assert.equal(img1.sortOrder, 1);
  });

  test("13. Cross-owner reorder attempt is rejected (400)", async () => {
    const res = await request
      .put("/images/reorder")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ownerType: "LODGE",
        ownerId: lodgeId,
        imageIds: [lodgeImageId2, roomImageId1], // roomImageId1 belongs to Room, not Lodge!
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /does not belong/i);
  });

  // ----------------------------------------------------
  // DELETION & PRIMARY AUTO-ASSIGNMENT COMPENSATION
  // ----------------------------------------------------

  test("14. ADMIN deletes primary lodge image and auto-assigns next primary", async () => {
    // Current primary is lodgeImageId2
    const resDelete = await request
      .delete(`/images/${lodgeImageId2}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(resDelete.status, 200);
    assert.equal(resDelete.body.success, true);

    // Check deleted image is gone from DB
    const checkDeleted = await prisma.image.findUnique({ where: { id: lodgeImageId2 } });
    assert.equal(checkDeleted, null);

    // Check that remaining image (lodgeImageId1) automatically became primary!
    const check1 = await prisma.image.findUnique({ where: { id: lodgeImageId1 } });
    assert.equal(check1.isPrimary, true);
  });

  test("15. Existing B1 and B2 endpoints remain fully functional", async () => {
    const resLodges = await request.get("/lodges");
    assert.equal(resLodges.status, 200);

    const resRooms = await request.get("/rooms");
    assert.equal(resRooms.status, 200);

    const resAmenities = await request.get("/amenities");
    assert.equal(resAmenities.status, 200);
  });
});

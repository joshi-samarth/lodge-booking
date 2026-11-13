import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";

const request = supertest(app);

describe("B1 Module Integration Tests — Lodge & Room Types", () => {
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;
  let createdLodgeId;
  let createdRoomTypeId;

  const testLodgeData = {
    name: "Pinecrest Mountain Lodge",
    description: "A cozy luxury lodge in the pine mountains.",
    phone: "+15551234567",
    email: "info@pinecrestlodge.com",
    addressLine: "100 Mountain View Trail",
    city: "Manali",
    state: "Himachal Pradesh",
    country: "India",
    pincode: "175131",
    checkInTime: "14:00",
    checkOutTime: "11:00",
    houseRules: "No smoking inside rooms. Quiet hours after 10 PM.",
  };

  before(async () => {
    // Cleanup existing test data
    await prisma.roomBlock.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.lodgeAmenity.deleteMany();
    await prisma.image.deleteMany();
    await prisma.cancellationRule.deleteMany();
    await prisma.lodge.deleteMany();

    await prisma.user.deleteMany({
      where: {
        email: { in: ["b1.admin@example.com", "b1.customer@example.com"] },
      },
    });

    const hash = await argon2.hash("Password123");

    // Create Admin User
    adminUser = await prisma.user.create({
      data: {
        name: "B1 Admin",
        email: "b1.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    // Create Customer User
    customerUser = await prisma.user.create({
      data: {
        name: "B1 Customer",
        email: "b1.customer@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });
  });

  after(async () => {
    await prisma.roomBlock.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.lodgeAmenity.deleteMany();
    await prisma.image.deleteMany();
    await prisma.cancellationRule.deleteMany();
    await prisma.lodge.deleteMany();

    await prisma.user.deleteMany({
      where: {
        email: { in: ["b1.admin@example.com", "b1.customer@example.com"] },
      },
    });
  });

  test("1. Customer cannot create a lodge (RBAC 403)", async () => {
    const res = await request
      .post("/lodges")
      .set("Authorization", `Bearer ${customerToken}`)
      .send(testLodgeData);

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  test("2. Admin creates initial Lodge successfully", async () => {
    const res = await request
      .post("/lodges")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(testLodgeData);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.name, testLodgeData.name);
    assert.equal(res.body.data.city, testLodgeData.city);

    createdLodgeId = res.body.data.id;
  });

  test("3. Single-lodge policy: Second lodge creation attempt is rejected", async () => {
    const res = await request
      .post("/lodges")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        ...testLodgeData,
        name: "Second Lodge Attempt",
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /single lodge/i);
  });

  test("4. Invalid lodge payload is rejected with 400 Validation Error", async () => {
    const res = await request
      .post("/lodges")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Incomplete Lodge",
        // missing required fields: phone, email, addressLine, etc.
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  test("5. Public fetches list of lodges (GET /lodges)", async () => {
    const res = await request.get("/lodges");

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].id, createdLodgeId);
  });

  test("6. Public fetches single lodge details (GET /lodges/:id)", async () => {
    const res = await request.get(`/lodges/${createdLodgeId}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.id, createdLodgeId);
    assert.equal(res.body.data.email, testLodgeData.email);
  });

  test("7. Customer cannot update lodge (RBAC 403)", async () => {
    const res = await request
      .patch(`/lodges/${createdLodgeId}`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ phone: "+15559998888" });

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  test("8. Admin updates lodge details (PATCH /lodges/:id)", async () => {
    const res = await request
      .patch(`/lodges/${createdLodgeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        phone: "+15559998888",
        houseRules: "Updated quiet hours after 11 PM.",
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.phone, "+15559998888");
    assert.equal(res.body.data.houseRules, "Updated quiet hours after 11 PM.");
  });

  test("9. Admin creates Room Type with automatic clean slug", async () => {
    const res = await request
      .post(`/lodges/${createdLodgeId}/room-types`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Deluxe Mountain View Suite",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.name, "Deluxe Mountain View Suite");
    assert.equal(res.body.data.slug, "deluxe-mountain-view-suite");

    createdRoomTypeId = res.body.data.id;
  });

  test("10. Duplicate Room Type name or slug rejected with 400", async () => {
    const res = await request
      .post(`/lodges/${createdLodgeId}/room-types`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Deluxe Mountain View Suite", // duplicate name
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  test("11. Public lists Room Types for lodge (GET /lodges/:lodgeId/room-types)", async () => {
    const res = await request.get(`/lodges/${createdLodgeId}/room-types`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].id, createdRoomTypeId);
  });

  test("12. Admin updates Room Type (PATCH /room-types/:id)", async () => {
    const res = await request
      .patch(`/room-types/${createdRoomTypeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Executive Mountain Suite",
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.name, "Executive Mountain Suite");
    assert.equal(res.body.data.slug, "executive-mountain-suite");
  });

  test("13. Room Type with associated physical Room cannot be deleted (400)", async () => {
    // Create a physical Room linked to this room type
    const room = await prisma.room.create({
      data: {
        lodgeId: createdLodgeId,
        roomTypeId: createdRoomTypeId,
        roomNumber: "101",
        name: "Room 101",
        pricePerNight: "150.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    // Attempt to delete room type
    const res = await request
      .delete(`/room-types/${createdRoomTypeId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /associated rooms exist/i);

    // Clean up physical room
    await prisma.room.delete({ where: { id: room.id } });
  });

  test("14. Unassociated Room Type can be deleted by Admin", async () => {
    // Create temporary room type
    const tempRt = await prisma.roomType.create({
      data: {
        lodgeId: createdLodgeId,
        name: "Standard Double",
        slug: "standard-double",
      },
    });

    const res = await request
      .delete(`/room-types/${tempRt.id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const check = await prisma.roomType.findUnique({ where: { id: tempRt.id } });
    assert.equal(check, null);
  });

  test("15. Non-existent lodge or room type returns 404", async () => {
    const res1 = await request.get("/lodges/non-existent-lodge-id");
    assert.equal(res1.status, 404);

    const res2 = await request.get("/lodges/non-existent-lodge-id/room-types");
    assert.equal(res2.status, 404);

    const res3 = await request
      .patch("/room-types/non-existent-rt-id")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Updated Name" });
    assert.equal(res3.status, 404);

    const res4 = await request
      .delete("/room-types/non-existent-rt-id")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(res4.status, 404);
  });
});

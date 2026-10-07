import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { isValidGoogleMapsUrl, isValidPhone, normalizePhone } from "../src/utils/validators.js";

const request = supertest(app);

describe("B5 Integration Fixes & Regression Tests", () => {
  let adminUser;
  let adminToken;
  let lodgeId;
  let roomTypeId;
  let createdRoomId;

  before(async () => {
    // Fast DB cleanup
    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE room_blocks;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE room_amenities;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE lodge_amenities;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE images;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE rooms;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE room_types;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE cancellation_rules;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE lodges;');
    await prisma.$executeRawUnsafe('TRUNCATE TABLE amenities;');
    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1;');

    await prisma.user.deleteMany({
      where: {
        email: "b5.admin@example.com",
      },
    });

    const hash = await argon2.hash("Password123");

    adminUser = await prisma.user.create({
      data: {
        name: "B5 Admin",
        email: "b5.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });

    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });
  });

  after(async () => {
    await prisma.$disconnect();
  });

  // -------------------------------------------------------------
  // Unit tests for validators
  // -------------------------------------------------------------
  test("1. Google Maps URL validator accepts valid URLs and rejects malicious/invalid ones", () => {
    assert.equal(isValidGoogleMapsUrl("https://maps.app.goo.gl/xyz123"), true);
    assert.equal(isValidGoogleMapsUrl("https://goo.gl/maps/xyz123"), true);
    assert.equal(isValidGoogleMapsUrl("https://maps.google.com/?q=18.5,73.8"), true);
    assert.equal(isValidGoogleMapsUrl("https://www.google.com/maps/place/Manali"), true);
    assert.equal(isValidGoogleMapsUrl(""), true);
    assert.equal(isValidGoogleMapsUrl(null), true);

    // Invalid & malicious
    assert.equal(isValidGoogleMapsUrl("http://maps.google.com/"), false); // HTTP rejected
    assert.equal(isValidGoogleMapsUrl("javascript:alert(1)"), false);
    assert.equal(isValidGoogleMapsUrl("https://google.com.malicious.net/maps"), false);
    assert.equal(isValidGoogleMapsUrl("https://phishing.com"), false);
  });

  test("2. Phone validator checks 10-digit mobile numbers and international numbers", () => {
    assert.equal(isValidPhone("9876543210"), true);
    assert.equal(isValidPhone("+91 9876543210"), true);
    assert.equal(isValidPhone("919876543210"), true);
    assert.equal(isValidPhone("+15551234567"), true);
    assert.equal(isValidPhone("98765"), false); // Too short
    assert.equal(normalizePhone("9876543210"), "+91 9876543210");
  });

  // -------------------------------------------------------------
  // Integration tests: Lodge & Google Maps
  // -------------------------------------------------------------
  test("3. ADMIN creates initial lodge with Google Maps link and valid coordinates", async () => {
    const payload = {
      name: "Pinecrest Resort",
      description: "Luxury mountain lodge in Himachal",
      phone: "+91 9876543210",
      email: "contact@pinecrest.com",
      addressLine: "100 View Trail",
      city: "Manali",
      state: "Himachal Pradesh",
      country: "India",
      pincode: "175131",
      latitude: "32.2396",
      longitude: "77.1887",
      googleMapsUrl: "https://maps.app.goo.gl/demo123",
      checkInTime: "14:00",
      checkOutTime: "11:00",
    };

    const res = await request
      .post("/lodges")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.id);
    assert.equal(res.body.data.googleMapsUrl, "https://maps.app.goo.gl/demo123");
    lodgeId = res.body.data.id;
  });

  test("4. ADMIN updates lodge with blank coordinates (converts to null)", async () => {
    const res = await request
      .patch(`/lodges/${lodgeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        latitude: "",
        longitude: "",
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.latitude, null);
    assert.equal(res.body.data.longitude, null);
  });

  test("5. Out-of-range latitude (> 90) is rejected with 400 validation error (no 500)", async () => {
    const res = await request
      .patch(`/lodges/${lodgeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        latitude: "150.00",
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.ok(JSON.stringify(res.body).includes("latitude") || JSON.stringify(res.body).includes("Latitude"));
  });

  test("6. Invalid Google Maps URL (HTTP or fake domain) is rejected with 400", async () => {
    const res = await request
      .patch(`/lodges/${lodgeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        googleMapsUrl: "https://malicious-site.com/fake-map",
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.ok(JSON.stringify(res.body).includes("googleMapsUrl") || JSON.stringify(res.body).includes("Google Maps"));
  });

  test("7. ADMIN updates Google Maps share URL successfully", async () => {
    const res = await request
      .patch(`/lodges/${lodgeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        googleMapsUrl: "https://maps.google.com/?q=32.2396,77.1887",
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.googleMapsUrl, "https://maps.google.com/?q=32.2396,77.1887");
  });

  // -------------------------------------------------------------
  // Integration tests: Room & RoomType
  // -------------------------------------------------------------
  test("8. ADMIN creates RoomType for room testing", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/room-types`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Deluxe Suite",
        slug: "deluxe-suite",
      });

    assert.equal(res.status, 201);
    roomTypeId = res.body.data.id;
  });

  test("9. ADMIN creates Room with valid payload", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomNumber: "101",
        name: "Deluxe Mountain Room 101",
        description: "Balcony room with Himalayan views",
        roomTypeId,
        pricePerNight: "3500.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        bedConfiguration: "1 King Bed",
        floor: 1,
        status: "ACTIVE",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.roomNumber, "101");
    createdRoomId = res.body.data.id;
  });

  test("10. Room creation with invalid price (<=0 or empty string) is rejected (400)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomNumber: "102",
        name: "Test Room 102",
        roomTypeId,
        pricePerNight: "0",
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.ok(JSON.stringify(res.body).includes("pricePerNight") || JSON.stringify(res.body).includes("Price"));
  });

  test("11. Room creation with maxOccupancy < maxAdults is rejected (400)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomNumber: "103",
        name: "Test Room 103",
        roomTypeId,
        pricePerNight: "2000",
        maxAdults: 3,
        maxChildren: 0,
        maxOccupancy: 2, // 2 < 3
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.ok(JSON.stringify(res.body).includes("maxOccupancy"));
  });

  test("12. Duplicate room number within same lodge is rejected (400)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/rooms`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomNumber: "101", // Duplicate of 101
        name: "Duplicate 101",
        roomTypeId,
        pricePerNight: "2500",
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
      });

    assert.equal(res.status, 400);
    assert.match(res.body.message, /room number/i);
  });

  test("13. ADMIN updates room successfully", async () => {
    const res = await request
      .patch(`/rooms/${createdRoomId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Updated Deluxe Room 101",
        pricePerNight: "3800.50",
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.name, "Updated Deluxe Room 101");
  });
});

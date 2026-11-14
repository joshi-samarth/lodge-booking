import { randomUUID } from "node:crypto";
import test, { describe } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import app from "../src/app.js";
import { generateAccessToken } from "../src/utils/token.js";

// Well-formed ids (the database uses UUIDs; the old MySQL-era string ids were rejected as malformed)
const CUSTOMER_ID = randomUUID();
const ADMIN_ID = randomUUID();
const LODGE_ID = randomUUID();

describe("Day 4 — Backend B3: Verified Guest Reviews & Moderation Test Suite", () => {
  const customerToken = generateAccessToken({ sub: CUSTOMER_ID, role: "CUSTOMER" });
  const adminToken = generateAccessToken({ sub: ADMIN_ID, role: "ADMIN" });

  test("1. Reject review for unauthenticated user (401)", async () => {
    const res = await request(app).post("/reviews").send({
      bookingId: "fake-booking-id",
      rating: 5,
      comment: "Unauthenticated review attempt",
    });

    assert.equal(res.status, 401);
  });

  test("2. Reject review validation errors (400)", async () => {
    const res = await request(app)
      .post("/reviews")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        bookingId: "test-booking-id",
        rating: 10, // Invalid > 5
        comment: "Hi", // Too short < 3
      });

    assert.equal(res.status, 400);
  });

  test("3. Get user own reviews (GET /reviews/me)", async () => {
    const res = await request(app)
      .get("/reviews/me")
      .set("Authorization", `Bearer ${customerToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "success");
    assert.ok(Array.isArray(res.body.data));
  });

  test("4. Get public lodge rating summary (GET /reviews/lodges/:lodgeId/reviews/summary)", async () => {
    const res = await request(app).get(`/reviews/lodges/${LODGE_ID}/reviews/summary`);
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "success");
    assert.ok(res.body.data !== undefined);
  });

  test("5. Get public published reviews (GET /reviews/lodges/:lodgeId/reviews)", async () => {
    const res = await request(app).get(`/reviews/lodges/${LODGE_ID}/reviews`);
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "success");
    assert.ok(Array.isArray(res.body.data.reviews));
  });

  test("6. Admin get reviews list (GET /admin/reviews)", async () => {
    const res = await request(app)
      .get("/admin/reviews")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "success");
    assert.ok(Array.isArray(res.body.data.reviews));
  });

  test("7. Non-admin forbidden from admin reviews (403)", async () => {
    const res = await request(app)
      .get("/admin/reviews")
      .set("Authorization", `Bearer ${customerToken}`);

    assert.equal(res.status, 403);
  });
});

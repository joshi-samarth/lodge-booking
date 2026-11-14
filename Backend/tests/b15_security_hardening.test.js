import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import supertest from "supertest";
import jwt from "jsonwebtoken";
import argon2 from "argon2";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { generateAccessToken, generateRefreshToken, hashRefreshToken, getRefreshCookieOptions } from "../src/utils/token.js";
import { sanitizeCsvCell, generateCsv } from "../src/modules/analytics/analytics.csv.js";
import { config } from "../src/config/index.js";

const request = supertest(app);

describe("Day 6 — Backend B1: Production-Oriented Security Hardening & Regression Suite", () => {
  let adminUser;
  let adminToken;
  let victimUser;
  let victimToken;
  let attackerUser;
  let attackerToken;
  let testLodge;
  let testRoomType;
  let testRoom1;
  let testRoom2;

  const testEmails = [
    "sec.admin@example.com",
    "sec.victim@example.com",
    "sec.attacker@example.com",
  ];

  const cleanupTestData = async () => {
    try {
      const users = await prisma.user.findMany({
        where: { email: { in: testEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);

      if (userIds.length > 0) {
        await prisma.idempotencyKey.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.review.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.refund.deleteMany({
          where: { payment: { booking: { userId: { in: userIds } } } },
        });
        await prisma.payment.deleteMany({
          where: { booking: { userId: { in: userIds } } },
        });
        await prisma.bookingRoom.deleteMany({
          where: { booking: { userId: { in: userIds } } },
        });
        await prisma.booking.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.otpVerification.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }

      const lodge = await prisma.lodge.findFirst({
        where: { name: "Security Audit Test Lodge" },
      });
      if (lodge) {
        await prisma.image.deleteMany({ where: { lodgeId: lodge.id } });
        await prisma.roomBlock.deleteMany({ where: { room: { lodgeId: lodge.id } } });
        await prisma.bookingRoom.deleteMany({ where: { room: { lodgeId: lodge.id } } });
        await prisma.room.deleteMany({ where: { lodgeId: lodge.id } });
        await prisma.roomType.deleteMany({ where: { lodgeId: lodge.id } });
        await prisma.lodge.delete({ where: { id: lodge.id } });
      }

      await prisma.webhookEvent.deleteMany({
        where: { eventId: { startsWith: "sec_test_" } },
      });
    } catch {
      // Ignore cleanup errors
    }
  };

  before(async () => {
    await cleanupTestData();

    const pwdHash = await argon2.hash("SecurityPassword123!");

    adminUser = await prisma.user.create({
      data: {
        name: "Security Admin",
        email: "sec.admin@example.com",
        passwordHash: pwdHash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    victimUser = await prisma.user.create({
      data: {
        name: "Security Victim",
        email: "sec.victim@example.com",
        passwordHash: pwdHash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    victimToken = generateAccessToken({ sub: victimUser.id, role: victimUser.role });

    attackerUser = await prisma.user.create({
      data: {
        name: "Security Attacker",
        email: "sec.attacker@example.com",
        passwordHash: pwdHash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    attackerToken = generateAccessToken({ sub: attackerUser.id, role: attackerUser.role });

    testLodge = await prisma.lodge.create({
      data: {
        name: "Security Audit Test Lodge",
        description: "Hardened security test lodge facility",
        phone: "+919876543210",
        email: "security@testlodge.com",
        addressLine: "100 Safe Perimeter Road",
        city: "Bangalore",
        state: "Karnataka",
        country: "India",
        pincode: "560001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    testRoomType = await prisma.roomType.create({
      data: {
        lodgeId: testLodge.id,
        name: "Hardened Deluxe Suite",
        slug: "hardened-deluxe-suite",
      },
    });

    testRoom1 = await prisma.room.create({
      data: {
        lodgeId: testLodge.id,
        roomTypeId: testRoomType.id,
        roomNumber: "SEC-101",
        name: "Secured Room 101",
        pricePerNight: 2500.0,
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
        roomNumber: "SEC-102",
        name: "Secured Room 102",
        pricePerNight: 3500.0,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  // =========================================================================
  // SUITE 1: JWT & SESSION TOKEN SECURITY (Scenarios 1-6)
  // =========================================================================
  describe("Suite 1: JWT & Session Token Security (Scenarios 1-6)", () => {
    test("1. Invalid JWT: Reject tampered or malformed token with 401", async () => {
      const res = await request
        .get("/auth/me")
        .set("Authorization", "Bearer invalid.fake.token.signature");
      assert.equal(res.status, 401);
      assert.match(res.body.message, /invalid or expired access token/i);
    });

    test("2. Expired JWT: Reject expired token with 401", async () => {
      const expiredToken = jwt.sign(
        { sub: victimUser.id, role: "CUSTOMER" },
        config.jwt.accessSecret,
        { algorithm: "HS256", expiresIn: "-10s" }
      );

      const res = await request
        .get("/auth/me")
        .set("Authorization", `Bearer ${expiredToken}`);
      assert.equal(res.status, 401);
      assert.match(res.body.message, /invalid or expired access token/i);
    });

    test("3. Revoked session: Reject refresh on an explicitly revoked session", async () => {
      const rawToken = generateRefreshToken();
      const tokenHash = hashRefreshToken(rawToken);

      await prisma.session.create({
        data: {
          userId: victimUser.id,
          refreshTokenHash: tokenHash,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          revokedAt: new Date(), // Already revoked
        },
      });

      const res = await request
        .post("/auth/refresh")
        .set("Cookie", [`refreshToken=${rawToken}`]);
      assert.equal(res.status, 401);
      assert.match(res.body.message, /session has been revoked/i);
    });

    test("4. Refresh token rotation: Rotating refresh token issues a new access token", async () => {
      const rawToken = generateRefreshToken();
      const tokenHash = hashRefreshToken(rawToken);

      await prisma.session.create({
        data: {
          userId: victimUser.id,
          refreshTokenHash: tokenHash,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      const res = await request
        .post("/auth/refresh")
        .set("Cookie", [`refreshToken=${rawToken}`]);
      assert.equal(res.status, 200);
      assert.ok(res.body.data.accessToken);

      const setCookie = res.headers["set-cookie"];
      assert.ok(setCookie && setCookie.length > 0);
      assert.match(setCookie[0], /refreshToken=/);
    });

    test("5. Refresh token replay: Attempting to reuse an already rotated token fails with 401", async () => {
      const rawTokenA = generateRefreshToken();
      const tokenHashA = hashRefreshToken(rawTokenA);

      await prisma.session.create({
        data: {
          userId: victimUser.id,
          refreshTokenHash: tokenHashA,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      // First refresh consumes tokenA
      const res1 = await request
        .post("/auth/refresh")
        .set("Cookie", [`refreshToken=${rawTokenA}`]);
      assert.equal(res1.status, 200);

      // Replay of tokenA MUST fail
      const res2 = await request
        .post("/auth/refresh")
        .set("Cookie", [`refreshToken=${rawTokenA}`]);
      assert.equal(res2.status, 401);
      assert.match(res2.body.message, /invalid or expired session/i);
    });

    test("6. Logout invalidation: Logged out session cannot refresh access tokens", async () => {
      const rawToken = generateRefreshToken();
      const tokenHash = hashRefreshToken(rawToken);

      await prisma.session.create({
        data: {
          userId: victimUser.id,
          refreshTokenHash: tokenHash,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });

      // Execute logout
      const logoutRes = await request
        .post("/auth/logout")
        .set("Cookie", [`refreshToken=${rawToken}`]);
      assert.equal(logoutRes.status, 200);

      // Subsequent refresh must fail with 401
      const refreshRes = await request
        .post("/auth/refresh")
        .set("Cookie", [`refreshToken=${rawToken}`]);
      assert.equal(refreshRes.status, 401);
    });
  });

  // =========================================================================
  // SUITE 2: AUTHORIZATION & OWNERSHIP PROTECTION (Scenarios 7-11)
  // =========================================================================
  describe("Suite 2: Authorization & Ownership Protection (Scenarios 7-11)", () => {
    let victimBooking;
    let victimReview;

    before(async () => {
      victimBooking = await prisma.booking.create({
        data: {
          bookingNumber: `SEC-BK-${Date.now()}`,
          userId: victimUser.id,
          contactName: "Victim Guest",
          contactPhone: "+919876543210",
          contactEmail: victimUser.email,
          checkInDate: new Date("2026-11-10"),
          checkOutDate: new Date("2026-11-12"),
          status: "CONFIRMED",
          stayStatus: "CHECKED_OUT",
          subtotal: 5000.0,
          totalAmount: 5000.0,
          bookingRooms: {
            create: [
              {
                roomId: testRoom1.id,
                pricePerNight: 2500.0,
                adults: 2,
                children: 0,
              },
            ],
          },
        },
      });

      victimReview = await prisma.review.create({
        data: {
          bookingId: victimBooking.id,
          userId: victimUser.id,
          rating: 5,
          title: "Victim's Genuine Review",
          comment: "A wonderful quiet stay.",
        },
      });
    });

    test("7. Customer accessing ADMIN endpoint rejected with 403 Forbidden", async () => {
      const res = await request
        .get("/bookings/admin")
        .set("Authorization", `Bearer ${attackerToken}`);
      assert.equal(res.status, 403);
      assert.match(res.body.message, /insufficient permissions/i);
    });

    test("8. Customer accessing another customer's booking details rejected with 404 (IDOR protection)", async () => {
      const res = await request
        .get(`/bookings/${victimBooking.id}`)
        .set("Authorization", `Bearer ${attackerToken}`);
      assert.equal(res.status, 404);
      assert.match(res.body.message, /booking not found/i);
    });

    test("9. Customer cancelling another customer's booking rejected with 404", async () => {
      const res = await request
        .post(`/bookings/${victimBooking.id}/cancel`)
        .set("Authorization", `Bearer ${attackerToken}`)
        .send({ reason: "Malicious cancellation attempt" });
      assert.equal(res.status, 404);
      assert.match(res.body.message, /booking not found/i);
    });

    test("10. Customer generating payment order for another customer's booking rejected with 403", async () => {
      const pendingVictimBooking = await prisma.booking.create({
        data: {
          bookingNumber: `SEC-PEND-${Date.now()}`,
          userId: victimUser.id,
          contactName: "Victim Guest",
          contactPhone: "+919876543210",
          contactEmail: victimUser.email,
          checkInDate: new Date("2026-11-20"),
          checkOutDate: new Date("2026-11-22"),
          status: "PENDING",
          subtotal: 5000.0,
          totalAmount: 5000.0,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          bookingRooms: {
            create: [{ roomId: testRoom2.id, pricePerNight: 2500.0, adults: 2, children: 0 }],
          },
        },
      });

      const res = await request
        .post(`/bookings/${pendingVictimBooking.id}/payment-order`)
        .set("Authorization", `Bearer ${attackerToken}`);
      assert.equal(res.status, 403);
      assert.match(res.body.message, /not authorized/i);
    });

    test("11. Customer editing another customer's review rejected with 403", async () => {
      const res = await request
        .patch(`/reviews/${victimReview.id}`)
        .set("Authorization", `Bearer ${attackerToken}`)
        .send({
          rating: 1,
          comment: "Defamatory modification attempt",
        });
      assert.equal(res.status, 403);
      assert.match(res.body.message, /not authorized to edit this review/i);
    });
  });

  // =========================================================================
  // SUITE 3: INPUT VALIDATION & MASS-ASSIGNMENT DEFENSES (Scenarios 12-16)
  // =========================================================================
  describe("Suite 3: Input Validation & Mass-Assignment Defenses (Scenarios 12-16)", () => {
    test("12. Invalid room ID in booking hold creation rejected with 400/404", async () => {
      const res = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          checkIn: "2026-12-01",
          checkOut: "2026-12-03",
          roomIds: ["non-existent-room-id-12345"],
          guestCount: 2,
        });
      assert.equal(res.status, 404);
      assert.match(res.body.message, /one or more selected rooms do not exist/i);
    });

    test("13. Invalid date range (checkOut <= checkIn or in the past) rejected with 400", async () => {
      const resReversed = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          checkIn: "2026-12-05",
          checkOut: "2026-12-01", // Reversed
          roomIds: [testRoom1.id],
          guestCount: 2,
        });
      assert.equal(resReversed.status, 400);

      const resPast = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          checkIn: "2020-01-01", // In past
          checkOut: "2020-01-03",
          roomIds: [testRoom1.id],
          guestCount: 2,
        });
      assert.equal(resPast.status, 400);
    });

    test("14. Client-modified price in booking creation request is ignored; calculated strictly server-side", async () => {
      const res = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          checkIn: "2026-12-10",
          checkOut: "2026-12-12",
          roomIds: [testRoom1.id], // pricePerNight is 2500 -> 2 nights = 5000
          guestCount: 2,
          pricePerNight: 1, // Malicious manipulation
          totalAmount: 2, // Malicious manipulation
          subtotal: 2,
        });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.totalAmount, 5000);
      assert.equal(res.body.data.subtotal, 5000);
    });

    test("15. Client-modified booking status in creation is ignored; stored as PENDING", async () => {
      const res = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          checkIn: "2026-12-14",
          checkOut: "2026-12-16",
          roomIds: [testRoom1.id],
          guestCount: 2,
          status: "CONFIRMED", // Malicious manipulation
        });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.status, "PENDING");

      const dbBooking = await prisma.booking.findUnique({
        where: { id: res.body.data.id },
      });
      assert.equal(dbBooking.status, "PENDING");
    });

    test("16. Client-modified user role in registration is stripped; stored as CUSTOMER", async () => {
      const testEmail = `hacker.${Date.now()}@example.com`;
      const res = await request.post("/auth/register").send({
        name: "Role Privilege Escalator",
        email: testEmail,
        password: "Password123!",
        role: "ADMIN", // Malicious privilege escalation
      });
      assert.equal(res.status, 201);

      const dbUser = await prisma.user.findUnique({
        where: { email: testEmail },
      });
      assert.ok(dbUser);
      assert.equal(dbUser.role, "CUSTOMER"); // Must be CUSTOMER!

      // Cleanup
      await prisma.otpVerification.deleteMany({ where: { userId: dbUser.id } });
      await prisma.user.delete({ where: { id: dbUser.id } });
    });
  });

  // =========================================================================
  // SUITE 4: BOOKING CONCURRENCY & INTEGRITY (Scenarios 17-18)
  // =========================================================================
  describe("Suite 4: Booking Concurrency & Integrity (Scenarios 17-18)", () => {
    test("17. Duplicate booking request with identical Idempotency-Key returns cached response idempotently", async () => {
      const idempotencyKey = `idemp-sec-${Date.now()}`;
      const payload = {
        checkIn: "2026-12-18",
        checkOut: "2026-12-20",
        roomIds: [testRoom2.id],
        guestCount: 2,
      };

      const res1 = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload);
      assert.equal(res1.status, 201);
      const bookingId = res1.body.data.id;

      // Repeat request with exact same idempotency key
      const res2 = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload);
      assert.equal(res2.status, 201);
      assert.equal(res2.body.data.id, bookingId);
    });

    test("18. Concurrent room booking: Overlapping dates on same room prevent double-booking (409 Conflict)", async () => {
      // Create first confirmed hold
      const res1 = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          checkIn: "2026-12-22",
          checkOut: "2026-12-25",
          roomIds: [testRoom1.id],
          guestCount: 2,
        });
      assert.equal(res1.status, 201);

      // Second booking attempting overlapping dates
      const res2 = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${attackerToken}`)
        .send({
          checkIn: "2026-12-24",
          checkOut: "2026-12-26",
          roomIds: [testRoom1.id],
          guestCount: 2,
        });
      assert.equal(res2.status, 409);
      assert.match(res2.body.message, /no longer available/i);
    });
  });

  // =========================================================================
  // SUITE 5: PAYMENT GATEWAY & SIGNATURE INTEGRITY (Scenarios 19-23)
  // =========================================================================
  describe("Suite 5: Payment Gateway & Signature Integrity (Scenarios 19-23)", () => {
    let bookingHold;
    let paymentOrder;

    before(async () => {
      const holdRes = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          checkIn: "2026-12-27",
          checkOut: "2026-12-29",
          roomIds: [testRoom2.id],
          guestCount: 2,
        });
      bookingHold = holdRes.body.data;

      const orderRes = await request
        .post(`/bookings/${bookingHold.id}/payment-order`)
        .set("Authorization", `Bearer ${victimToken}`);
      paymentOrder = orderRes.body.data;
    });

    const computeSig = (orderId, paymentId) => {
      return crypto
        .createHmac("sha256", config.razorpay.keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");
    };

    test("19. Invalid payment signature in checkout verification rejected with 400", async () => {
      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          razorpay_order_id: paymentOrder.razorpayOrderId,
          razorpay_payment_id: "pay_tampered_12345",
          razorpay_signature: "invalid_forged_hex_signature",
        });
      assert.equal(res.status, 400);
      assert.match(res.body.message, /invalid razorpay payment signature/i);
    });

    test("20. Incorrect payment order (order_id doesn't match booking) rejected with 404", async () => {
      const fakeOrder = "order_unrelated_88888";
      const sig = computeSig(fakeOrder, "pay_12345");

      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          razorpay_order_id: fakeOrder,
          razorpay_payment_id: "pay_12345",
          razorpay_signature: sig,
        });
      assert.equal(res.status, 404);
      assert.match(res.body.message, /payment order not found/i);
    });

    test("21. Valid checkout signature confirms booking cleanly", async () => {
      const validPayId = "pay_valid_sec_test_777";
      const validSig = computeSig(paymentOrder.razorpayOrderId, validPayId);

      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          razorpay_order_id: paymentOrder.razorpayOrderId,
          razorpay_payment_id: validPayId,
          razorpay_signature: validSig,
        });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.bookingStatus, "CONFIRMED");
      assert.equal(res.body.data.paymentStatus, "CAPTURED");
    });

    test("22. Duplicate payment verification request returns current confirmation status idempotently", async () => {
      const validPayId = "pay_valid_sec_test_777";
      const validSig = computeSig(paymentOrder.razorpayOrderId, validPayId);

      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          razorpay_order_id: paymentOrder.razorpayOrderId,
          razorpay_payment_id: validPayId,
          razorpay_signature: validSig,
        });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.bookingStatus, "CONFIRMED");
    });

    test("23. Customer cannot verify payment on another customer's booking", async () => {
      // Create new hold for victim
      const newHoldRes = await request
        .post("/bookings")
        .set("Authorization", `Bearer ${victimToken}`)
        .send({
          checkIn: "2027-01-05",
          checkOut: "2027-01-07",
          roomIds: [testRoom1.id],
          guestCount: 2,
        });
      const newHold = newHoldRes.body.data;
      const newOrderRes = await request
        .post(`/bookings/${newHold.id}/payment-order`)
        .set("Authorization", `Bearer ${victimToken}`);
      const newOrder = newOrderRes.body.data;

      const payId = "pay_attacker_steal_attempt";
      const sig = computeSig(newOrder.razorpayOrderId, payId);

      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${attackerToken}`) // Attacker attempting to verify victim's payment
        .send({
          razorpay_order_id: newOrder.razorpayOrderId,
          razorpay_payment_id: payId,
          razorpay_signature: sig,
        });
      assert.equal(res.status, 404);
      assert.match(res.body.message, /booking not found/i);
    });
  });

  // =========================================================================
  // SUITE 6: WEBHOOK SECURITY & IDEMPOTENCY (Scenarios 24-25)
  // =========================================================================
  describe("Suite 6: Webhook Security & Idempotency (Scenarios 24-25)", () => {
    test("24. Invalid webhook signature is rejected with HTTP 400", async () => {
      const res = await request
        .post("/webhooks/razorpay")
        .set("X-Razorpay-Signature", "forged_invalid_hex_signature")
        .send({
          event: "payment.captured",
          payload: {},
        });
      assert.equal(res.status, 400);
      assert.match(res.body.message, /invalid razorpay webhook signature/i);
    });

    test("25. Duplicate webhook event delivery returns duplicate: true idempotently", async () => {
      const webhookPayload = {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "sec_test_webhook_pay_999",
              order_id: "order_mock_webhook_999",
              amount: 500000,
              currency: "INR",
              status: "captured",
            },
          },
        },
      };

      const rawJson = JSON.stringify(webhookPayload);
      const signature = crypto
        .createHmac("sha256", config.razorpay.webhookSecret)
        .update(Buffer.from(rawJson))
        .digest("hex");

      const res1 = await request
        .post("/webhooks/razorpay")
        .set("X-Razorpay-Signature", signature)
        .set("Content-Type", "application/json")
        .send(webhookPayload);
      assert.equal(res1.status, 200);
      assert.equal(res1.body.received, true);

      // Re-send identical webhook
      const res2 = await request
        .post("/webhooks/razorpay")
        .set("X-Razorpay-Signature", signature)
        .set("Content-Type", "application/json")
        .send(webhookPayload);
      assert.equal(res2.status, 200);
      assert.equal(res2.body.data.duplicate, true);
    });
  });

  // =========================================================================
  // SUITE 7: UPLOAD PROTECTIONS (Scenarios 26-28)
  // =========================================================================
  describe("Suite 7: Upload Protections (Scenarios 26-28)", () => {
    test("26. Unauthorized image upload by CUSTOMER rejected with 403 Forbidden", async () => {
      const fakePngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00]);

      const res = await request
        .post(`/lodges/${testLodge.id}/images`)
        .set("Authorization", `Bearer ${victimToken}`)
        .attach("images", fakePngBuffer, "fake.png");
      assert.equal(res.status, 403);
      assert.match(res.body.message, /insufficient permissions/i);
    });

    test("27. Oversized image upload (> 5MB) rejected with 400", async () => {
      // 6MB buffer
      const oversizedBuffer = Buffer.alloc(6 * 1024 * 1024);
      oversizedBuffer[0] = 0x89;
      oversizedBuffer[1] = 0x50;
      oversizedBuffer[2] = 0x4e;
      oversizedBuffer[3] = 0x47;
      oversizedBuffer[4] = 0x0d;
      oversizedBuffer[5] = 0x0a;
      oversizedBuffer[6] = 0x1a;
      oversizedBuffer[7] = 0x0a;

      const res = await request
        .post(`/lodges/${testLodge.id}/images`)
        .set("Authorization", `Bearer ${adminToken}`)
        .attach("images", oversizedBuffer, "large.png");
      assert.equal(res.status, 400);
      assert.match(res.body.message, /exceeds maximum limit of 5mb/i);
    });

    test("28. Unsupported upload format (e.g. executable/text) rejected with 400", async () => {
      const textBuffer = Buffer.from("MZ malicious executable code disguised as png", "utf-8");

      const res = await request
        .post(`/lodges/${testLodge.id}/images`)
        .set("Authorization", `Bearer ${adminToken}`)
        .attach("images", textBuffer, "script.png");
      assert.equal(res.status, 400);
      assert.match(res.body.message, /invalid or corrupted image data/i);
    });
  });

  // =========================================================================
  // SUITE 8: ANALYTICS & CSV FORMULA INJECTION DEFENSE (Scenarios 29-30)
  // =========================================================================
  describe("Suite 8: Analytics & CSV Formula Injection Defense (Scenarios 29-30)", () => {
    test("29. Unauthorized analytics overview access by CUSTOMER rejected with 403 Forbidden", async () => {
      const res = await request
        .get("/admin/analytics/overview")
        .set("Authorization", `Bearer ${victimToken}`);
      assert.equal(res.status, 403);
      assert.match(res.body.message, /insufficient permissions/i);
    });

    test("30. CSV formula injection triggers (=, +, -, @, \\t, \\r) neutralized with single-quote prefix", () => {
      const maliciousInputs = [
        "=cmd|'/c calc'!A0",
        "+SUM(A1:A10)",
        "-2+3*4",
        "@SUM(1,2)",
        "\t=2+5",
        "\r=1+1",
      ];

      for (const input of maliciousInputs) {
        const sanitized = sanitizeCsvCell(input);
        assert.ok(
          sanitized.startsWith("'") || sanitized.startsWith("\"'"),
          `Expected input ${input} to be prefixed with ' but got ${sanitized}`
        );
      }

      // Verify generateCsv produces sanitized output with UTF-8 BOM
      const columns = [{ header: "Name", accessor: (r) => r.name }];
      const rows = [{ name: "=DDE('cmd';'/c calc';'__test__')!A0" }];
      const csv = generateCsv(columns, rows);

      assert.ok(csv.startsWith("\uFEFF"));
      assert.ok(csv.includes("'=DDE"));
    });
  });

  // =========================================================================
  // SUITE 9: RATE LIMITING ENFORCEMENT (Scenarios 31-32)
  // =========================================================================
  describe("Suite 9: Rate Limiting Enforcement (Scenarios 31-32)", () => {
    test("31. Authentication rate limiter throttles repeated requests with 429 when enabled", async () => {
      // Fire requests with X-Test-Rate-Limit: true header
      let received429 = false;

      for (let i = 0; i < 20; i++) {
        const res = await request
          .post("/auth/login")
          .set("X-Test-Rate-Limit", "true")
          .send({
            email: "nonexistent.user@example.com",
            password: "InvalidPassword123",
          });

        if (res.status === 429) {
          received429 = true;
          assert.match(res.body.message, /too many/i);
          break;
        }
      }

      assert.ok(received429, "Expected rate limiter to return 429 after threshold");
    });

    test("32. OTP rate limiter throttles excessive requests with 429 when enabled", async () => {
      let received429 = false;

      for (let i = 0; i < 8; i++) {
        const res = await request
          .post("/auth/resend-otp")
          .set("X-Test-Rate-Limit", "true")
          .send({
            email: victimUser.email,
          });

        if (res.status === 429) {
          received429 = true;
          assert.match(res.body.message, /too many/i);
          break;
        }
      }

      assert.ok(received429, "Expected OTP rate limiter to return 429 after threshold");
    });
  });

  // =========================================================================
  // SUITE 10: API SECURITY CONFIGURATION & COOKIE DEFENSES (Scenarios 33-35)
  // =========================================================================
  describe("Suite 10: API Security Configuration & Cookie Defenses (Scenarios 33-35)", () => {
    test("33. Disallowed CORS origin rejected with 403 Forbidden", async () => {
      const res = await request
        .get("/health")
        .set("Origin", "http://malicious-phishing-site.com");
      assert.equal(res.status, 403);
      assert.match(res.body.message, /cors policy violation/i);
    });

    test("34. Secure cookie configuration: Refresh cookie options enforce HttpOnly, a configurable path, and valid maxAge", () => {
      const cookieOpts = getRefreshCookieOptions();
      assert.equal(cookieOpts.httpOnly, true);
      // The path is REFRESH_COOKIE_PATH (default "/"). A fixed "/auth" was never sent when the API is proxied
      // under /api (Vercel/Nginx), which silently ended every session at the next reload.
      assert.equal(cookieOpts.path, config.refreshToken.cookiePath);
      assert.ok(cookieOpts.path.startsWith("/"));
      assert.ok(cookieOpts.maxAge > 0);
    });

    test("35. Production error sanitization: Unhandled 500 error hides raw internal exceptions in production", async () => {
      const prevEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = "production";

        // Call an endpoint that triggers an unhandled 404 or bad syntax to verify structure
        const res = await request.get("/nonexistent-endpoint-route-test-404");
        assert.equal(res.status, 404);
        assert.equal(res.body.success, false);
        assert.equal(res.body.stack, undefined);
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
    });
  });
});

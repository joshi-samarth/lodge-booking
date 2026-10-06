import { test, describe, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { hashOtp } from "../src/utils/otp.js";
import { hashRefreshToken, generateAccessToken } from "../src/utils/token.js";
import { authorizeRoles } from "../src/middlewares/auth.middleware.js";
import argon2 from "argon2";

const request = supertest(app);

describe("Auth Module Integration & Unit Tests", () => {
  const testUser = {
    name: "Test User",
    email: "test.auth2@example.com",
    password: "Password123",
    phone: "+12345678901",
  };

  const adminUser = {
    name: "Admin User",
    email: "admin.auth2@example.com",
    password: "Password123",
    phone: "+12345678902",
  };

  // Helper cleanup function
  const cleanupUser = async (email) => {
    try {
      const user = await prisma.user.findUnique({ where: { email } });
      if (user) {
        await prisma.session.deleteMany({ where: { userId: user.id } });
        await prisma.otpVerification.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { id: user.id } });
      }
    } catch {
      // ignore
    }
  };

  // Helper function to create and verify a user directly
  const createVerifiedUser = async (userObj, role = "CUSTOMER") => {
    await cleanupUser(userObj.email);
    const passwordHash = await argon2.hash(userObj.password);
    return await prisma.user.create({
      data: {
        name: userObj.name,
        email: userObj.email.toLowerCase().trim(),
        passwordHash,
        phone: userObj.phone,
        role,
        emailVerified: true,
        authProvider: "LOCAL",
      },
    });
  };

  beforeEach(async () => {
    await cleanupUser(testUser.email);
    await cleanupUser(adminUser.email);
  });

  after(async () => {
    await cleanupUser(testUser.email);
    await cleanupUser(adminUser.email);
    await prisma.$disconnect();
  });

  // ======================================================
  // AUTH GROUP 1: REGISTRATION & VERIFICATION
  // ======================================================
  describe("Auth Group 1: Registration + Email OTP", () => {
    test("✓ Valid registration creates user & OTP, returns safe response", async () => {
      const res = await request.post("/auth/register").send(testUser);

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.email, testUser.email);
      assert.ok(res.body.data.userId);

      assert.equal(res.body.data.passwordHash, undefined);
      assert.equal(res.body.data.otpHash, undefined);
      assert.equal(res.body.data.otp, undefined);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      assert.ok(user);
      assert.equal(user.emailVerified, false);
      assert.notEqual(user.passwordHash, testUser.password);
    });

    test("✓ Password stored hashed (argon2)", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      assert.ok(user.passwordHash);
      const isArgon2Match = await argon2.verify(user.passwordHash, testUser.password);
      assert.equal(isArgon2Match, true);
    });

    test("✓ OTP stored hashed (not plaintext)", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      const otpRecord = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
      });

      assert.ok(otpRecord.otpHash);
      assert.notEqual(otpRecord.otpHash.length, 6);
    });

    test("✓ Duplicate email rejected", async () => {
      await request.post("/auth/register").send(testUser);

      const res = await request.post("/auth/register").send(testUser);
      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /already exists/i);
    });

    test("✓ Invalid email rejected by Zod", async () => {
      const res = await request.post("/auth/register").send({
        ...testUser,
        email: "not-an-email",
      });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
    });

    test("✓ Correct OTP verifies email correctly", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      const testOtpCode = "123456";
      const knownHash = hashOtp(testOtpCode);

      const latestOtp = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
        orderBy: { createdAt: "desc" },
      });

      await prisma.otpVerification.update({
        where: { id: latestOtp.id },
        data: { otpHash: knownHash },
      });

      const res = await request.post("/auth/verify-email").send({
        email: testUser.email,
        otp: testOtpCode,
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);

      const updatedUser = await prisma.user.findUnique({ where: { email: testUser.email } });
      assert.equal(updatedUser.emailVerified, true);
    });
  });

  // ======================================================
  // AUTH GROUP 2: LOGIN, TOKENS, SESSIONS, RBAC, LOGOUT
  // ======================================================
  describe("Auth Group 2: Login", () => {
    test("✓ Valid verified user can login, creates session & sets HttpOnly cookie", async () => {
      await createVerifiedUser(testUser);

      const res = await request.post("/auth/login").send({
        email: testUser.email,
        password: testUser.password,
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.data.accessToken);
      assert.equal(res.body.data.user.email, testUser.email);
      assert.equal(res.body.data.user.passwordHash, undefined);

      // Check HttpOnly Cookie is set
      const cookies = res.headers["set-cookie"];
      assert.ok(cookies);
      const refreshCookie = cookies.find((c) => c.startsWith("refreshToken="));
      assert.ok(refreshCookie);
      assert.match(refreshCookie, /HttpOnly/i);

      // Verify Session record in DB
      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      const session = await prisma.session.findFirst({ where: { userId: user.id } });
      assert.ok(session);
      assert.equal(session.revokedAt, null);
      assert.notEqual(session.refreshTokenHash, undefined);
    });

    test("✓ Unverified user cannot login", async () => {
      await request.post("/auth/register").send(testUser);

      const res = await request.post("/auth/login").send({
        email: testUser.email,
        password: testUser.password,
      });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /not verified/i);
    });

    test("✓ Wrong password rejected with 401 generic error", async () => {
      await createVerifiedUser(testUser);

      const res = await request.post("/auth/login").send({
        email: testUser.email,
        password: "WrongPassword123",
      });

      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /invalid email or password/i);
    });

    test("✓ Unknown email handled safely with 401 generic error", async () => {
      const res = await request.post("/auth/login").send({
        email: "nonexistent@example.com",
        password: "Password123",
      });

      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
      assert.match(res.body.message, /invalid email or password/i);
    });
  });

  describe("Auth Group 2: Refresh Token & Rotation", () => {
    test("✓ Valid refresh succeeds, rotates token & issues new access token", async () => {
      await createVerifiedUser(testUser);

      const loginRes = await request.post("/auth/login").send({
        email: testUser.email,
        password: testUser.password,
      });

      const cookies = loginRes.headers["set-cookie"];
      const refreshCookieHeader = cookies.find((c) => c.startsWith("refreshToken="));
      const rawCookieValue = refreshCookieHeader.split(";")[0];

      // Request refresh
      const refreshRes = await request
        .post("/auth/refresh")
        .set("Cookie", [rawCookieValue]);

      assert.equal(refreshRes.status, 200);
      assert.equal(refreshRes.body.success, true);
      assert.ok(refreshRes.body.data.accessToken);

      // Verify new cookie is issued
      const newCookies = refreshRes.headers["set-cookie"];
      assert.ok(newCookies);
      const newCookieHeader = newCookies.find((c) => c.startsWith("refreshToken="));
      assert.ok(newCookieHeader);
      assert.notEqual(newCookieHeader, refreshCookieHeader);

      // Verify old refresh token NO LONGER works (Rotation enforcement)
      const oldRefreshRes = await request
        .post("/auth/refresh")
        .set("Cookie", [rawCookieValue]);

      assert.equal(oldRefreshRes.status, 401);
    });

    test("✓ Missing refresh cookie rejected", async () => {
      const res = await request.post("/auth/refresh");
      assert.equal(res.status, 401);
      assert.match(res.body.message, /refresh token missing/i);
    });

    test("✓ Revoked session rejected", async () => {
      const user = await createVerifiedUser(testUser);

      const rawToken = "test_raw_token_revoked";
      const tokenHash = hashRefreshToken(rawToken);

      await prisma.session.create({
        data: {
          userId: user.id,
          refreshTokenHash: tokenHash,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
          revokedAt: new Date(), // Revoked
        },
      });

      const res = await request
        .post("/auth/refresh")
        .set("Cookie", [`refreshToken=${rawToken}`]);

      assert.equal(res.status, 401);
      assert.match(res.body.message, /revoked/i);
    });

    test("✓ Expired session rejected", async () => {
      const user = await createVerifiedUser(testUser);

      const rawToken = "test_raw_token_expired";
      const tokenHash = hashRefreshToken(rawToken);

      await prisma.session.create({
        data: {
          userId: user.id,
          refreshTokenHash: tokenHash,
          expiresAt: new Date(Date.now() - 1000 * 60), // Expired in past
        },
      });

      const res = await request
        .post("/auth/refresh")
        .set("Cookie", [`refreshToken=${rawToken}`]);

      assert.equal(res.status, 401);
      assert.match(res.body.message, /expired/i);
    });
  });

  describe("Auth Group 2: Protected Routes & GET /auth/me", () => {
    test("✓ GET /auth/me returns authenticated user profile", async () => {
      const dbUser = await createVerifiedUser(testUser);
      const accessToken = generateAccessToken({ sub: dbUser.id, role: dbUser.role });

      const res = await request
        .get("/auth/me")
        .set("Authorization", `Bearer ${accessToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.user.email, testUser.email);
      assert.equal(res.body.data.user.role, "CUSTOMER");
      assert.equal(res.body.data.user.passwordHash, undefined);
    });

    test("✓ GET /auth/me rejects unauthenticated request", async () => {
      const res = await request.get("/auth/me");
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });

    test("✓ GET /auth/me rejects invalid token", async () => {
      const res = await request
        .get("/auth/me")
        .set("Authorization", "Bearer invalid.jwt.token");

      assert.equal(res.status, 401);
    });
  });

  describe("Auth Group 2: RBAC Authorization", () => {
    test("✓ authorizeRoles permits allowed role and blocks forbidden role", () => {
      const adminMiddleware = authorizeRoles("ADMIN");

      // Allowed role (ADMIN)
      let nextCalled = false;
      let passedError = null;
      const reqAdmin = { user: { id: "1", role: "ADMIN" } };
      adminMiddleware(reqAdmin, {}, (err) => {
        nextCalled = true;
        passedError = err;
      });
      assert.equal(nextCalled, true);
      assert.equal(passedError, undefined);

      // Forbidden role (CUSTOMER)
      let customerNextCalled = false;
      let customerError = null;
      const reqCustomer = { user: { id: "2", role: "CUSTOMER" } };
      adminMiddleware(reqCustomer, {}, (err) => {
        customerNextCalled = true;
        customerError = err;
      });
      assert.equal(customerNextCalled, true);
      assert.ok(customerError);
      assert.equal(customerError.statusCode, 403);
      assert.match(customerError.message, /Access denied/i);
    });
  });

  describe("Auth Group 2: Logout", () => {
    test("✓ Logout revokes current session and clears cookie", async () => {
      await createVerifiedUser(testUser);

      const loginRes = await request.post("/auth/login").send({
        email: testUser.email,
        password: testUser.password,
      });

      const cookies = loginRes.headers["set-cookie"];
      const refreshCookieHeader = cookies.find((c) => c.startsWith("refreshToken="));
      const rawCookieValue = refreshCookieHeader.split(";")[0];

      const logoutRes = await request
        .post("/auth/logout")
        .set("Cookie", [rawCookieValue]);

      assert.equal(logoutRes.status, 200);
      assert.equal(logoutRes.body.success, true);

      const logoutCookies = logoutRes.headers["set-cookie"];
      assert.ok(logoutCookies);
      const clearedCookie = logoutCookies.find((c) => c.startsWith("refreshToken="));
      assert.ok(clearedCookie);

      const refreshAttempt = await request
        .post("/auth/refresh")
        .set("Cookie", [rawCookieValue]);

      assert.equal(refreshAttempt.status, 401);
    });

    test("✓ Multi-session safety: logout revokes current session only, keeping other session valid", async () => {
      await createVerifiedUser(testUser);

      const login1 = await request.post("/auth/login").send({
        email: testUser.email,
        password: testUser.password,
      });

      const login2 = await request.post("/auth/login").send({
        email: testUser.email,
        password: testUser.password,
      });

      const cookie1 = login1.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];
      const cookie2 = login2.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];

      await request.post("/auth/logout").set("Cookie", [cookie1]);

      const refresh1 = await request.post("/auth/refresh").set("Cookie", [cookie1]);
      assert.equal(refresh1.status, 401);

      const refresh2 = await request.post("/auth/refresh").set("Cookie", [cookie2]);
      assert.equal(refresh2.status, 200);
      assert.ok(refresh2.body.data.accessToken);
    });
  });
});

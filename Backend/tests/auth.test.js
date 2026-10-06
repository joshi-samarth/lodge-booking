import { test, describe, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { hashOtp } from "../src/utils/otp.js";
import { generateAccessToken } from "../src/utils/token.js";
import { authorizeRoles } from "../src/middlewares/auth.middleware.js";
import argon2 from "argon2";

const request = supertest(app);

describe("Auth Module Integration & Unit Tests", () => {
  const testUser = {
    name: "Test User",
    email: "test.auth3@example.com",
    password: "Password123",
    phone: "+12345678901",
  };

  const adminUser = {
    name: "Admin User",
    email: "admin.auth3@example.com",
    password: "Password123",
    phone: "+12345678902",
  };

  const googleUser = {
    name: "Google User",
    email: "google.auth3@example.com",
    googleId: "google-123456",
    authProvider: "GOOGLE",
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
    await cleanupUser(googleUser.email);
  });

  after(async () => {
    await cleanupUser(testUser.email);
    await cleanupUser(adminUser.email);
    await cleanupUser(googleUser.email);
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
  describe("Auth Group 2: Login & Sessions", () => {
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

      const cookies = res.headers["set-cookie"];
      assert.ok(cookies);
      const refreshCookie = cookies.find((c) => c.startsWith("refreshToken="));
      assert.ok(refreshCookie);
      assert.match(refreshCookie, /HttpOnly/i);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      const session = await prisma.session.findFirst({ where: { userId: user.id } });
      assert.ok(session);
      assert.equal(session.revokedAt, null);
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

      const refreshRes = await request
        .post("/auth/refresh")
        .set("Cookie", [rawCookieValue]);

      assert.equal(refreshRes.status, 200);
      assert.equal(refreshRes.body.success, true);
      assert.ok(refreshRes.body.data.accessToken);

      const oldRefreshRes = await request
        .post("/auth/refresh")
        .set("Cookie", [rawCookieValue]);

      assert.equal(oldRefreshRes.status, 401);
    });
  });

  describe("Auth Group 2: Protected Routes & RBAC", () => {
    test("✓ GET /auth/me returns authenticated user profile", async () => {
      const dbUser = await createVerifiedUser(testUser);
      const accessToken = generateAccessToken({ sub: dbUser.id, role: dbUser.role });

      const res = await request
        .get("/auth/me")
        .set("Authorization", `Bearer ${accessToken}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.user.email, testUser.email);
    });

    test("✓ authorizeRoles permits allowed role and blocks forbidden role", () => {
      const adminMiddleware = authorizeRoles("ADMIN");

      let nextCalled = false;
      const reqAdmin = { user: { id: "1", role: "ADMIN" } };
      adminMiddleware(reqAdmin, {}, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);

      let customerError = null;
      const reqCustomer = { user: { id: "2", role: "CUSTOMER" } };
      adminMiddleware(reqCustomer, {}, (err) => {
        customerError = err;
      });
      assert.ok(customerError);
      assert.equal(customerError.statusCode, 403);
    });
  });

  // ======================================================
  // AUTH GROUP 3: FORGOT PASSWORD + RESET PASSWORD
  // ======================================================
  describe("Auth Group 3: Forgot Password", () => {
    test("✓ Existing eligible user creates PASSWORD_RESET OTP and returns generic response", async () => {
      const user = await createVerifiedUser(testUser);

      const res = await request.post("/auth/forgot-password").send({
        email: testUser.email,
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.match(res.body.data.message, /instructions have been sent/i);

      // Verify OTP in DB
      const otpRecord = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "PASSWORD_RESET" },
      });

      assert.ok(otpRecord);
      assert.equal(otpRecord.purpose, "PASSWORD_RESET");
      assert.equal(otpRecord.attempts, 0);
      assert.equal(otpRecord.usedAt, null);
    });

    test("✓ Non-existent email returns same generic response (account enumeration protection)", async () => {
      const res = await request.post("/auth/forgot-password").send({
        email: "nonexistent.user@example.com",
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.match(res.body.data.message, /instructions have been sent/i);
    });

    test("✓ Google-only user returns same generic response without creating password reset OTP", async () => {
      await cleanupUser(googleUser.email);
      await prisma.user.create({
        data: {
          name: googleUser.name,
          email: googleUser.email,
          googleId: googleUser.googleId,
          authProvider: "GOOGLE",
          emailVerified: true,
        },
      });

      const res = await request.post("/auth/forgot-password").send({
        email: googleUser.email,
      });

      assert.equal(res.status, 200);
      assert.match(res.body.data.message, /instructions have been sent/i);

      const gUser = await prisma.user.findUnique({ where: { email: googleUser.email } });
      const otpRecord = await prisma.otpVerification.findFirst({
        where: { userId: gUser.id, purpose: "PASSWORD_RESET" },
      });
      assert.equal(otpRecord, null);
    });

    test("✓ Cooldown rate-limiting rejects rapid forgot-password requests", async () => {
      await createVerifiedUser(testUser);

      await request.post("/auth/forgot-password").send({ email: testUser.email });

      // Immediate second request within 60s
      const res = await request.post("/auth/forgot-password").send({ email: testUser.email });

      assert.equal(res.status, 429);
      assert.match(res.body.message, /please wait/i);
    });
  });

  describe("Auth Group 3: Reset Password", () => {
    test("✓ Correct OTP resets password, revokes all active sessions & allows login with new password", async () => {
      const user = await createVerifiedUser(testUser);

      // Create 2 active sessions (Session A & Session B)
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

      // Simulate forgot password to create OTP
      const testResetCode = "654321";
      await prisma.otpVerification.create({
        data: {
          userId: user.id,
          otpHash: hashOtp(testResetCode),
          purpose: "PASSWORD_RESET",
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          attempts: 0,
        },
      });

      const newPassword = "NewPassword456";
      const resetRes = await request.post("/auth/reset-password").send({
        email: testUser.email,
        otp: testResetCode,
        newPassword,
      });

      assert.equal(resetRes.status, 200);
      assert.equal(resetRes.body.success, true);

      // Verify OTP is marked as used
      const usedOtp = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "PASSWORD_RESET" },
      });
      assert.ok(usedOtp.usedAt);

      // Verify BOTH Session A and Session B are REVOKED
      const refresh1 = await request.post("/auth/refresh").set("Cookie", [cookie1]);
      assert.equal(refresh1.status, 401);

      const refresh2 = await request.post("/auth/refresh").set("Cookie", [cookie2]);
      assert.equal(refresh2.status, 401);

      // Verify old password no longer works
      const oldLogin = await request.post("/auth/login").send({
        email: testUser.email,
        password: testUser.password,
      });
      assert.equal(oldLogin.status, 401);

      // Verify new password works
      const newLogin = await request.post("/auth/login").send({
        email: testUser.email,
        password: newPassword,
      });
      assert.equal(newLogin.status, 200);
      assert.ok(newLogin.body.data.accessToken);
    });

    test("✓ Incorrect reset OTP rejected & attempts incremented", async () => {
      const user = await createVerifiedUser(testUser);

      await prisma.otpVerification.create({
        data: {
          userId: user.id,
          otpHash: hashOtp("999999"),
          purpose: "PASSWORD_RESET",
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          attempts: 0,
        },
      });

      const res = await request.post("/auth/reset-password").send({
        email: testUser.email,
        otp: "000000",
        newPassword: "NewPassword456",
      });

      assert.equal(res.status, 400);

      const otpRecord = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "PASSWORD_RESET" },
      });
      assert.equal(otpRecord.attempts, 1);
    });

    test("✓ Expired reset OTP rejected", async () => {
      const user = await createVerifiedUser(testUser);

      await prisma.otpVerification.create({
        data: {
          userId: user.id,
          otpHash: hashOtp("123456"),
          purpose: "PASSWORD_RESET",
          expiresAt: new Date(Date.now() - 1000 * 60), // Expired
          attempts: 0,
        },
      });

      const res = await request.post("/auth/reset-password").send({
        email: testUser.email,
        otp: "123456",
        newPassword: "NewPassword456",
      });

      assert.equal(res.status, 400);
      assert.match(res.body.message, /expired/i);
    });

    test("✓ Max attempts (5) enforced on reset OTP", async () => {
      const user = await createVerifiedUser(testUser);

      await prisma.otpVerification.create({
        data: {
          userId: user.id,
          otpHash: hashOtp("123456"),
          purpose: "PASSWORD_RESET",
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          attempts: 5,
        },
      });

      const res = await request.post("/auth/reset-password").send({
        email: testUser.email,
        otp: "123456",
        newPassword: "NewPassword456",
      });

      assert.equal(res.status, 400);
      assert.match(res.body.message, /maximum reset attempts/i);
    });
  });

  describe("Auth Group 3: OTP Purpose Isolation", () => {
    test("✓ EMAIL_VERIFICATION OTP cannot reset password", async () => {
      const user = await createVerifiedUser(testUser);
      const testCode = "888888";

      // Create an EMAIL_VERIFICATION OTP
      await prisma.otpVerification.create({
        data: {
          userId: user.id,
          otpHash: hashOtp(testCode),
          purpose: "EMAIL_VERIFICATION",
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          attempts: 0,
        },
      });

      const res = await request.post("/auth/reset-password").send({
        email: testUser.email,
        otp: testCode,
        newPassword: "NewPassword456",
      });

      assert.equal(res.status, 400);
      assert.match(res.body.message, /invalid or expired/i);
    });

    test("✓ PASSWORD_RESET OTP cannot verify email", async () => {
      await request.post("/auth/register").send(testUser);
      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      const testCode = "777777";

      // Create a PASSWORD_RESET OTP for unverified user
      await prisma.otpVerification.create({
        data: {
          userId: user.id,
          otpHash: hashOtp(testCode),
          purpose: "PASSWORD_RESET",
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          attempts: 0,
        },
      });

      const res = await request.post("/auth/verify-email").send({
        email: testUser.email,
        otp: testCode,
      });

      assert.equal(res.status, 400);
      assert.match(res.body.message, /invalid/i);
    });
  });
});

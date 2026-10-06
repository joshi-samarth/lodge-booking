import { test, describe, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { hashOtp } from "../src/utils/otp.js";
import argon2 from "argon2";

const request = supertest(app);

describe("Auth Group 1: Registration + Email OTP Verification", () => {
  const testUser = {
    name: "Test User",
    email: "test.auth1@example.com",
    password: "Password123",
    phone: "+12345678901",
  };

  // Helper cleanup function
  const cleanupUser = async (email) => {
    try {
      const user = await prisma.user.findUnique({ where: { email } });
      if (user) {
        await prisma.otpVerification.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { id: user.id } });
      }
    } catch {
      // ignore
    }
  };

  beforeEach(async () => {
    await cleanupUser(testUser.email);
    await cleanupUser("duplicate@example.com");
  });

  after(async () => {
    await cleanupUser(testUser.email);
    await cleanupUser("duplicate@example.com");
    await prisma.$disconnect();
  });

  // ======================================================
  // 1. REGISTER TESTS
  // ======================================================
  describe("POST /auth/register", () => {
    test("✓ Valid registration creates user & OTP, returns safe response", async () => {
      const res = await request.post("/auth/register").send(testUser);

      assert.equal(res.status, 201);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.email, testUser.email);
      assert.ok(res.body.data.userId);

      // Sensitive fields must NOT be returned
      assert.equal(res.body.data.passwordHash, undefined);
      assert.equal(res.body.data.otpHash, undefined);
      assert.equal(res.body.data.otp, undefined);

      // Verify User record in DB
      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      assert.ok(user);
      assert.equal(user.emailVerified, false);
      assert.notEqual(user.passwordHash, testUser.password); // Hashed, not plaintext

      // Verify OTP record in DB
      const otpRecord = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
      });
      assert.ok(otpRecord);
      assert.equal(otpRecord.attempts, 0);
      assert.equal(otpRecord.usedAt, null);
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
      assert.notEqual(otpRecord.otpHash.length, 6); // Not 6-digit plain code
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
      assert.match(res.body.message, /Validation failed/i);
    });

    test("✓ Weak/invalid password rejected", async () => {
      const res = await request.post("/auth/register").send({
        ...testUser,
        password: "123", // Too short and no letters
      });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
    });
  });

  // ======================================================
  // 2. VERIFY EMAIL TESTS
  // ======================================================
  describe("POST /auth/verify-email", () => {
    test("✓ Correct OTP verifies email correctly", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });

      // Overwrite OTP hash with known hash for testing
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

      // Check user is updated to verified
      const updatedUser = await prisma.user.findUnique({ where: { email: testUser.email } });
      assert.equal(updatedUser.emailVerified, true);

      // Check OTP usedAt is set
      const updatedOtp = await prisma.otpVerification.findUnique({ where: { id: latestOtp.id } });
      assert.ok(updatedOtp.usedAt);
    });

    test("✓ Incorrect OTP rejected and increments attempts", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });

      const res = await request.post("/auth/verify-email").send({
        email: testUser.email,
        otp: "000000",
      });

      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);

      const otpRecord = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
      });
      assert.equal(otpRecord.attempts, 1);
    });

    test("✓ Expired OTP rejected", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      const testOtpCode = "654321";

      const latestOtp = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
      });

      // Set OTP as expired in past
      await prisma.otpVerification.update({
        where: { id: latestOtp.id },
        data: {
          otpHash: hashOtp(testOtpCode),
          expiresAt: new Date(Date.now() - 1000 * 60),
        },
      });

      const res = await request.post("/auth/verify-email").send({
        email: testUser.email,
        otp: testOtpCode,
      });

      assert.equal(res.status, 400);
      assert.match(res.body.message, /expired/i);
    });

    test("✓ Already-used OTP rejected", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      const testOtpCode = "111222";

      const latestOtp = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
      });

      await prisma.otpVerification.update({
        where: { id: latestOtp.id },
        data: {
          otpHash: hashOtp(testOtpCode),
          usedAt: new Date(),
        },
      });

      const res = await request.post("/auth/verify-email").send({
        email: testUser.email,
        otp: testOtpCode,
      });

      assert.equal(res.status, 400);
    });

    test("✓ Maximum attempts protection", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });

      const latestOtp = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
      });

      // Set attempts to 5 (max)
      await prisma.otpVerification.update({
        where: { id: latestOtp.id },
        data: { attempts: 5 },
      });

      const res = await request.post("/auth/verify-email").send({
        email: testUser.email,
        otp: "123456",
      });

      assert.equal(res.status, 400);
      assert.match(res.body.message, /maximum verification attempts/i);
    });
  });

  // ======================================================
  // 3. RESEND OTP TESTS
  // ======================================================
  describe("POST /auth/resend-otp", () => {
    test("✓ Resend works after cooldown and invalidates previous OTP", async () => {
      await request.post("/auth/register").send(testUser);

      const user = await prisma.user.findUnique({ where: { email: testUser.email } });

      const initialOtp = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
      });

      // Simulate initial OTP was created 70 seconds ago (cooldown is 60s)
      await prisma.otpVerification.update({
        where: { id: initialOtp.id },
        data: { createdAt: new Date(Date.now() - 70 * 1000) },
      });

      const res = await request.post("/auth/resend-otp").send({
        email: testUser.email,
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);

      // Verify old OTP was expired
      const updatedOldOtp = await prisma.otpVerification.findUnique({ where: { id: initialOtp.id } });
      assert.ok(updatedOldOtp.expiresAt <= new Date());

      // Verify new active OTP created
      const newOtp = await prisma.otpVerification.findFirst({
        where: { userId: user.id, purpose: "EMAIL_VERIFICATION", id: { not: initialOtp.id } },
      });
      assert.ok(newOtp);
    });

    test("✓ Cooldown rate-limit protection rejects rapid resend", async () => {
      await request.post("/auth/register").send(testUser);

      // Attempt resend immediately (less than 60 seconds)
      const res = await request.post("/auth/resend-otp").send({
        email: testUser.email,
      });

      assert.equal(res.status, 429);
      assert.match(res.body.message, /please wait/i);
    });

    test("✓ Already verified account handled cleanly without issuing new OTP", async () => {
      await request.post("/auth/register").send(testUser);

      // Mark user as verified
      const user = await prisma.user.findUnique({ where: { email: testUser.email } });
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      });

      const res = await request.post("/auth/resend-otp").send({
        email: testUser.email,
      });

      assert.equal(res.status, 200);
      assert.match(res.body.data.message, /already verified/i);
    });
  });
});

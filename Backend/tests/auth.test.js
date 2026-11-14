import { test, describe, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { hashOtp } from "../src/utils/otp.js";
import argon2 from "argon2";

// Mock Google tokens are only accepted when NODE_ENV=test (checked at call time), so `npm test` works without extra env setup
process.env.NODE_ENV = "test";

const request = supertest(app);

describe("Complete Auth Module Integration Tests (Flows A through J)", () => {
  const testUser = {
    name: "Test User",
    email: "flow.user@example.com",
    password: "Password123",
    phone: "+12345678901",
  };

  const adminUser = {
    name: "Admin User",
    email: "flow.admin@example.com",
    password: "Password123",
    phone: "+12345678902",
  };

  const googleUser = {
    sub: "google-sub-999888",
    email: "google.flow@example.com",
    email_verified: true,
    name: "Google Flow User",
    picture: "https://lh3.googleusercontent.com/a/avatar.jpg",
  };

  // Helper to create mock Google credential token
  const createMockGoogleToken = (payloadObj) => {
    const jsonStr = JSON.stringify(payloadObj);
    const base64Str = Buffer.from(jsonStr, "utf-8").toString("base64");
    return `mock_google_token_${base64Str}`;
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
  // FLOW A: LOCAL REGISTRATION -> VERIFY -> LOGIN -> ME -> REFRESH -> LOGOUT
  // ======================================================
  test("FLOW A: Full Local User Lifecycle", async () => {
    // 1. Register
    const regRes = await request.post("/auth/register").send(testUser);
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.success, true);

    const userInDb = await prisma.user.findUnique({ where: { email: testUser.email } });
    assert.equal(userInDb.emailVerified, false);

    // 2. OTP email verification
    const testOtpCode = "123456";
    const latestOtp = await prisma.otpVerification.findFirst({
      where: { userId: userInDb.id, purpose: "EMAIL_VERIFICATION" },
    });
    await prisma.otpVerification.update({
      where: { id: latestOtp.id },
      data: { otpHash: hashOtp(testOtpCode) },
    });

    const verifyRes = await request.post("/auth/verify-email").send({
      email: testUser.email,
      otp: testOtpCode,
    });
    assert.equal(verifyRes.status, 200);

    // 3. Login
    const loginRes = await request.post("/auth/login").send({
      email: testUser.email,
      password: testUser.password,
    });
    assert.equal(loginRes.status, 200);
    const accessToken = loginRes.body.data.accessToken;
    const cookieHeader = loginRes.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];

    // 4. /auth/me
    const meRes = await request.get("/auth/me").set("Authorization", `Bearer ${accessToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, testUser.email);

    // 5. Refresh
    const refreshRes = await request.post("/auth/refresh").set("Cookie", [cookieHeader]);
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.body.data.accessToken);
    const newCookieHeader = refreshRes.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];

    // 6. Logout
    const logoutRes = await request.post("/auth/logout").set("Cookie", [newCookieHeader]);
    assert.equal(logoutRes.status, 200);

    // Verify token after logout fails
    const postLogoutRefresh = await request.post("/auth/refresh").set("Cookie", [newCookieHeader]);
    assert.equal(postLogoutRefresh.status, 401);
  });

  // ======================================================
  // FLOW B: WRONG LOGIN
  // ======================================================
  test("FLOW B: Wrong Email/Password Safely Rejected", async () => {
    await createVerifiedUser(testUser);

    const wrongPasswordRes = await request.post("/auth/login").send({
      email: testUser.email,
      password: "WrongPassword999",
    });
    assert.equal(wrongPasswordRes.status, 401);
    assert.match(wrongPasswordRes.body.message, /invalid email or password/i);

    const wrongEmailRes = await request.post("/auth/login").send({
      email: "unknown.user@example.com",
      password: testUser.password,
    });
    assert.equal(wrongEmailRes.status, 401);
    assert.match(wrongEmailRes.body.message, /invalid email or password/i);
  });

  // ======================================================
  // FLOW C: UNVERIFIED USER LOGIN
  // ======================================================
  test("FLOW C: Unverified User Blocked from Login", async () => {
    await request.post("/auth/register").send(testUser);

    const loginRes = await request.post("/auth/login").send({
      email: testUser.email,
      password: testUser.password,
    });

    assert.equal(loginRes.status, 403);
    assert.match(loginRes.body.message, /not verified/i);
  });

  // ======================================================
  // FLOW D: REFRESH ROTATION
  // ======================================================
  test("FLOW D: Refresh Token Rotation Enforcement", async () => {
    await createVerifiedUser(testUser);

    const loginRes = await request.post("/auth/login").send({
      email: testUser.email,
      password: testUser.password,
    });
    const cookieA = loginRes.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];

    // Refresh A -> produces Refresh B
    const refreshARes = await request.post("/auth/refresh").set("Cookie", [cookieA]);
    assert.equal(refreshARes.status, 200);
    const cookieB = refreshARes.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];

    // Reusing Refresh A must FAIL
    const reuseARes = await request.post("/auth/refresh").set("Cookie", [cookieA]);
    assert.equal(reuseARes.status, 401);

    // Using Refresh B WORKS
    const refreshBRes = await request.post("/auth/refresh").set("Cookie", [cookieB]);
    assert.equal(refreshBRes.status, 200);
  });

  // ======================================================
  // FLOW E: MULTIPLE DEVICES LOGOUT ISOLATION
  // ======================================================
  test("FLOW E: Multi-Device Session Logout Isolation", async () => {
    await createVerifiedUser(testUser);

    const loginA = await request.post("/auth/login").send({ email: testUser.email, password: testUser.password });
    const loginB = await request.post("/auth/login").send({ email: testUser.email, password: testUser.password });

    const cookieA = loginA.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];
    const cookieB = loginB.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];

    // Logout Device A
    await request.post("/auth/logout").set("Cookie", [cookieA]);

    // Device A fails refresh
    const refreshA = await request.post("/auth/refresh").set("Cookie", [cookieA]);
    assert.equal(refreshA.status, 401);

    // Device B STILL WORKS
    const refreshB = await request.post("/auth/refresh").set("Cookie", [cookieB]);
    assert.equal(refreshB.status, 200);
  });

  // ======================================================
  // FLOW F: PASSWORD RESET REVOKES ALL SESSIONS
  // ======================================================
  test("FLOW F: Password Reset Revokes All Active Sessions", async () => {
    const user = await createVerifiedUser(testUser);

    const loginA = await request.post("/auth/login").send({ email: testUser.email, password: testUser.password });
    const loginB = await request.post("/auth/login").send({ email: testUser.email, password: testUser.password });

    const cookieA = loginA.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];
    const cookieB = loginB.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];

    // Create reset OTP
    const resetOtp = "554433";
    await prisma.otpVerification.create({
      data: {
        userId: user.id,
        otpHash: hashOtp(resetOtp),
        purpose: "PASSWORD_RESET",
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        attempts: 0,
      },
    });

    const newPassword = "BrandNewPassword789";
    const resetRes = await request.post("/auth/reset-password").send({
      email: testUser.email,
      otp: resetOtp,
      newPassword,
    });
    assert.equal(resetRes.status, 200);

    // Device A & Device B sessions MUST BOTH BE REVOKED
    const refreshA = await request.post("/auth/refresh").set("Cookie", [cookieA]);
    assert.equal(refreshA.status, 401);

    const refreshB = await request.post("/auth/refresh").set("Cookie", [cookieB]);
    assert.equal(refreshB.status, 401);

    // Old password fails
    const oldLogin = await request.post("/auth/login").send({ email: testUser.email, password: testUser.password });
    assert.equal(oldLogin.status, 401);

    // New password succeeds
    const newLogin = await request.post("/auth/login").send({ email: testUser.email, password: newPassword });
    assert.equal(newLogin.status, 200);
  });

  // ======================================================
  // FLOW G: GOOGLE NEW USER CREATION
  // ======================================================
  test("FLOW G: Google Authentication Creates New CUSTOMER User", async () => {
    const mockToken = createMockGoogleToken(googleUser);

    const res = await request.post("/auth/google").send({ credential: mockToken });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.accessToken);
    assert.equal(res.body.data.user.email, googleUser.email);
    assert.equal(res.body.data.user.role, "CUSTOMER");
    assert.equal(res.body.data.user.emailVerified, true);

    const dbUser = await prisma.user.findUnique({ where: { email: googleUser.email } });
    assert.ok(dbUser);
    assert.equal(dbUser.googleId, googleUser.sub);
    assert.equal(dbUser.passwordHash, null);
    assert.equal(dbUser.authProvider, "GOOGLE");
  });

  // ======================================================
  // FLOW H: GOOGLE EXISTING USER LOGIN (NO DUPLICATE)
  // ======================================================
  test("FLOW H: Google Authentication Reuses Existing User", async () => {
    const mockToken = createMockGoogleToken(googleUser);

    const firstRes = await request.post("/auth/google").send({ credential: mockToken });
    assert.equal(firstRes.status, 200);
    const userId1 = firstRes.body.data.user.id;

    const secondRes = await request.post("/auth/google").send({ credential: mockToken });
    assert.equal(secondRes.status, 200);
    const userId2 = secondRes.body.data.user.id;

    assert.equal(userId1, userId2);

    const count = await prisma.user.count({ where: { email: googleUser.email } });
    assert.equal(count, 1);
  });

  // ======================================================
  // FLOW I: SAFE ACCOUNT LINKING (PRESERVE PASSWORD & ADMIN ROLE)
  // ======================================================
  test("FLOW I: Google Account Linking Preserves Password and ADMIN Role", async () => {
    // Create an existing LOCAL account with ADMIN role
    const adminAccount = await createVerifiedUser(adminUser, "ADMIN");

    // Google token with EXACT same email as adminUser
    const googleAdminPayload = {
      sub: "google-sub-admin-777",
      email: adminUser.email,
      email_verified: true,
      name: adminUser.name,
      picture: "https://lh3.googleusercontent.com/admin.jpg",
    };
    const mockToken = createMockGoogleToken(googleAdminPayload);

    const googleRes = await request.post("/auth/google").send({ credential: mockToken });
    assert.equal(googleRes.status, 200);
    assert.equal(googleRes.body.data.user.role, "ADMIN");

    // Verify DB user
    const updatedUser = await prisma.user.findUnique({ where: { email: adminUser.email } });
    assert.equal(updatedUser.id, adminAccount.id);
    assert.equal(updatedUser.googleId, "google-sub-admin-777");
    assert.ok(updatedUser.passwordHash); // Password preserved!
    assert.equal(updatedUser.role, "ADMIN"); // ADMIN role preserved!

    // Verify BOTH password login and Google login work!
    const passwordLoginRes = await request.post("/auth/login").send({
      email: adminUser.email,
      password: adminUser.password,
    });
    assert.equal(passwordLoginRes.status, 200);

    const secondGoogleRes = await request.post("/auth/google").send({ credential: mockToken });
    assert.equal(secondGoogleRes.status, 200);
  });

  // ======================================================
  // FLOW J: GOOGLE-ONLY ACCOUNT PASSWORD LOGIN REJECTION
  // ======================================================
  test("FLOW J: Google-Only Account Rejects Password Login Safely", async () => {
    const mockToken = createMockGoogleToken(googleUser);

    // Create user via Google
    await request.post("/auth/google").send({ credential: mockToken });

    // Try logging in via password
    const loginRes = await request.post("/auth/login").send({
      email: googleUser.email,
      password: "Password123",
    });

    assert.equal(loginRes.status, 401);
    assert.match(loginRes.body.message, /invalid email or password/i);
  });
});

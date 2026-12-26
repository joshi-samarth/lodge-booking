import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import argon2 from "argon2";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { config } from "../src/config/index.js";
import { bookingService } from "../src/modules/booking/booking.service.js";
import { notificationOutboxService } from "../src/services/notificationOutbox.service.js";
import { notificationWorker } from "../src/services/notificationWorker.js";

// Mock Google tokens are only accepted when NODE_ENV=test
process.env.NODE_ENV = "test";

const request = supertest(app);
const TAG = `hsf${Date.now()}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const mockGoogleToken = (payload) =>
  `mock_google_token_${Buffer.from(JSON.stringify(payload), "utf-8").toString("base64")}`;

function futureDate(daysAhead) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d;
}

describe("High-severity fixes (scan of 2026-11-28)", () => {
  let customer;
  let lodge;
  let room;
  const createdBookingIds = [];
  const createdOutboxKeys = [];
  const userEmails = [`${TAG}.cust@example.com`, `${TAG}.victim@example.com`];
  let originalProvider;

  async function createBooking({ status, daysAhead = 10, expiresInMs = 10 * 60 * 1000 }) {
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: `BK-${TAG}-${createdBookingIds.length}`,
        userId: customer.id,
        contactName: "Race Guest",
        contactPhone: "9876543210",
        contactEmail: `${TAG}.cust@example.com`,
        checkInDate: futureDate(daysAhead),
        checkOutDate: futureDate(daysAhead + 2),
        status,
        subtotal: "4000.00",
        totalAmount: "4000.00",
        expiresAt: status === "PENDING" ? new Date(Date.now() + expiresInMs) : null,
        bookingRooms: { create: [{ roomId: room.id, pricePerNight: "2000.00", adults: 2, children: 0 }] },
      },
    });
    createdBookingIds.push(booking.id);
    return booking;
  }

  before(async () => {
    originalProvider = config.email.provider;
    config.email.provider = "console"; // never deliver real e-mail from tests

    await prisma.user.deleteMany({ where: { email: { in: userEmails } } });
    customer = await prisma.user.create({
      data: {
        name: "Race Customer",
        email: userEmails[0],
        passwordHash: await argon2.hash("Password123"),
        role: "CUSTOMER",
        emailVerified: true,
      },
    });

    lodge = await prisma.lodge.create({
      data: {
        name: `HSF Lodge ${TAG}`,
        description: "Regression fixture",
        phone: "9876543210",
        email: "lodge@example.com",
        addressLine: "1 Test Road",
        city: "Testpur",
        state: "TS",
        country: "India",
        pincode: "400001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });
    // Full refund at any time before check-in, so a correct cancellation of a paid booking must reserve a refund
    await prisma.cancellationRule.create({
      data: { lodgeId: lodge.id, minHoursBeforeCheckIn: 0, refundPercentage: "100.00" },
    });
    const roomType = await prisma.roomType.create({
      data: { lodgeId: lodge.id, name: `HSF Type ${TAG}`, slug: `hsf-type-${TAG}` },
    });
    room = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: `H${TAG.slice(-5)}`,
        name: "Race Room",
        pricePerNight: "2000.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
      },
    });
  });

  after(async () => {
    config.email.provider = originalProvider;
    await prisma.notificationOutbox.deleteMany({
      where: { OR: [{ aggregateId: { in: createdBookingIds } }, { deduplicationKey: { in: createdOutboxKeys } }] },
    });
    await prisma.refund.deleteMany({ where: { payment: { bookingId: { in: createdBookingIds } } } });
    await prisma.payment.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
    await prisma.bookingRoom.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
    await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    if (room) await prisma.room.deleteMany({ where: { id: room.id } });
    if (lodge) {
      await prisma.roomType.deleteMany({ where: { lodgeId: lodge.id } });
      await prisma.lodge.deleteMany({ where: { id: lodge.id } });
    }
    const users = await prisma.user.findMany({ where: { email: { in: userEmails } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.otpVerification.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  // ------------------------------------------------------------------
  // H1: Google sign-in must not keep a password set on an UNVERIFIED account
  // ------------------------------------------------------------------
  test("H1. Google linking discards the unproven password of a pre-registered unverified account", async () => {
    const email = userEmails[1];
    // Attacker pre-registers the victim's email with their own password and never verifies it
    const squatter = await prisma.user.create({
      data: {
        name: "Attacker",
        email,
        passwordHash: await argon2.hash("AttackerPass1"),
        role: "CUSTOMER",
        emailVerified: false,
        authProvider: "LOCAL",
      },
    });
    await prisma.session.create({
      data: { userId: squatter.id, refreshTokenHash: `hsf-${TAG}-session`, expiresAt: new Date(Date.now() + 86400000) },
    });

    // The real owner signs in with Google
    const res = await request.post("/auth/google").send({
      credential: mockGoogleToken({ sub: `google-${TAG}`, email, email_verified: true, name: "Real Owner" }),
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));

    const linked = await prisma.user.findUnique({ where: { email } });
    assert.equal(linked.googleId, `google-${TAG}`);
    assert.equal(linked.emailVerified, true);
    assert.equal(linked.passwordHash, null, "the attacker's password must be removed");
    assert.equal(linked.authProvider, "GOOGLE");

    const oldSession = await prisma.session.findUnique({ where: { refreshTokenHash: `hsf-${TAG}-session` } });
    assert.ok(oldSession.revokedAt, "sessions created before the link must be revoked");

    const login = await request.post("/auth/login").send({ email, password: "AttackerPass1" });
    assert.equal(login.status, 401, "the attacker can no longer log in with the pre-registered password");
  });

  // ------------------------------------------------------------------
  // H2: skipped notifications must not be re-claimed forever (queue starvation)
  // ------------------------------------------------------------------
  test("H2. A skipped notification is final and is never claimed again", async () => {
    const cancelled = await createBooking({ status: "CANCELLED" });
    const skippedKey = `ARRIVAL_REMINDER:${TAG}:skip`;
    const legacyKey = `ARRIVAL_REMINDER:${TAG}:legacy`;
    createdOutboxKeys.push(skippedKey, legacyKey);

    const fresh = await prisma.notificationOutbox.create({
      data: {
        eventType: "ARRIVAL_REMINDER",
        aggregateType: "BOOKING",
        aggregateId: cancelled.id,
        recipientEmail: `${TAG}.cust@example.com`,
        payload: {},
        status: "PENDING",
        nextAttemptAt: new Date(Date.now() - 60 * 60 * 1000),
        deduplicationKey: skippedKey,
      },
    });
    // A row skipped by an older build: FAILED, attemptCount 0, old nextAttemptAt
    const legacy = await prisma.notificationOutbox.create({
      data: {
        eventType: "ARRIVAL_REMINDER",
        aggregateType: "BOOKING",
        aggregateId: cancelled.id,
        recipientEmail: `${TAG}.cust@example.com`,
        payload: {},
        status: "FAILED",
        attemptCount: 0,
        lastError: "Skipped: Booking status is CANCELLED (must be CONFIRMED)",
        nextAttemptAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        deduplicationKey: legacyKey,
      },
    });

    notificationWorker.isProcessing = false;
    const first = await notificationWorker.processBatch();
    const firstIds = (first.records || []).map((r) => r.id);
    assert.ok(firstIds.includes(fresh.id), "the new reminder is evaluated once");
    assert.ok(!firstIds.includes(legacy.id), "a legacy skipped row is not claimed");

    const afterFirst = await prisma.notificationOutbox.findUnique({ where: { id: fresh.id } });
    assert.equal(afterFirst.status, "FAILED");
    assert.ok(afterFirst.lastError.startsWith("Skipped:"));
    assert.ok(afterFirst.attemptCount >= (config.notification.maxAttempts || 5), "attempts are exhausted");

    notificationWorker.isProcessing = false;
    const second = await notificationWorker.processBatch();
    const secondIds = (second.records || []).map((r) => r.id);
    assert.ok(!secondIds.includes(fresh.id), "the skipped reminder is not claimed again");
    assert.ok(!secondIds.includes(legacy.id), "the legacy skipped row is still not claimed");
  });

  // ------------------------------------------------------------------
  // H3: worker-less direct dispatch waits for the commit and respects the schedule
  // ------------------------------------------------------------------
  test("H3. A notification enqueued inside a transaction is sent after commit; a future reminder is not sent early", async () => {
    assert.equal(notificationWorker.isRunning, false, "precondition: polling worker is off (default config)");
    const nowKey = `BOOKING_CONFIRMED:${TAG}:tx`;
    const laterKey = `ARRIVAL_REMINDER:${TAG}:future`;
    createdOutboxKeys.push(nowKey, laterKey);

    await prisma.$transaction(
      async (tx) => {
        await notificationOutboxService.enqueueEvent(
          {
            eventType: "BOOKING_CONFIRMED",
            aggregateType: "BOOKING",
            aggregateId: `not-a-uuid-${TAG}`,
            recipientEmail: `${TAG}.cust@example.com`,
            payload: { bookingNumber: `BK-${TAG}-TX`, customerName: "Race Guest" },
            deduplicationKey: nowKey,
          },
          tx
        );
        await notificationOutboxService.enqueueEvent(
          {
            eventType: "ARRIVAL_REMINDER",
            aggregateType: "BOOKING",
            aggregateId: `not-a-uuid-${TAG}`,
            recipientEmail: `${TAG}.cust@example.com`,
            payload: { bookingNumber: `BK-${TAG}-TX` },
            deduplicationKey: laterKey,
            nextAttemptAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          },
          tx
        );
        // Keep the transaction open: the old code read the row here, found nothing and dropped the e-mail
        await sleep(600);
      },
      { timeout: 10000 }
    );

    let sent = null;
    for (let i = 0; i < 40; i += 1) {
      sent = await prisma.notificationOutbox.findUnique({ where: { deduplicationKey: nowKey } });
      if (sent?.status === "SENT") break;
      await sleep(250);
    }
    assert.equal(sent?.status, "SENT", "the confirmation e-mail is delivered once the transaction commits");

    const reminder = await prisma.notificationOutbox.findUnique({ where: { deduplicationKey: laterKey } });
    assert.equal(reminder.status, "PENDING", "a reminder scheduled for next week is not sent immediately");
    assert.equal(reminder.sentAt, null);
  });

  // ------------------------------------------------------------------
  // H4: cancel racing with payment confirmation must not cancel a paid booking without a refund
  // ------------------------------------------------------------------
  test("H4. Cancel that loses the race with payment confirmation is refused (409), booking stays paid", async () => {
    const hold = await createBooking({ status: "PENDING", daysAhead: 20 });

    // Simulate the payment confirmation transaction: it holds the room lock while the cancel request runs
    let releaseConfirmation;
    const gate = new Promise((resolve) => (releaseConfirmation = resolve));
    let signalLocked;
    const lockTaken = new Promise((resolve) => (signalLocked = resolve));

    const confirmation = prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT id FROM "Room" WHERE id = ${room.id}::uuid FOR UPDATE`;
        signalLocked();
        await gate;
        await tx.booking.update({ where: { id: hold.id }, data: { status: "CONFIRMED", confirmedAt: new Date() } });
        await tx.payment.create({
          data: {
            bookingId: hold.id,
            amount: "4000.00",
            method: "RAZORPAY",
            status: "SUCCESS",
            providerOrderId: `order_${TAG}`,
            providerPaymentId: `pay_${TAG}`,
            capturedAt: new Date(),
          },
        });
      },
      { timeout: 15000 }
    );

    await lockTaken;
    // The cancel reads the booking (PENDING, unpaid) and then waits for the room lock
    const cancelOutcome = bookingService
      .cancelBooking({ id: customer.id, role: "CUSTOMER" }, hold.id, "Changed my mind")
      .then((result) => ({ result }), (error) => ({ error }));
    await sleep(400);
    releaseConfirmation();
    await confirmation;

    const outcome = await cancelOutcome;
    assert.ok(outcome.error, `cancel must be refused, got ${JSON.stringify(outcome.result)}`);
    assert.equal(outcome.error.statusCode, 409);

    const booking = await prisma.booking.findUnique({ where: { id: hold.id } });
    assert.equal(booking.status, "CONFIRMED", "the paid booking is not cancelled behind the guest's back");

    // A fresh cancel now applies the real (paid) policy and reserves a refund
    const retry = await bookingService.cancelBooking({ id: customer.id, role: "CUSTOMER" }, hold.id, "Changed my mind");
    assert.equal(retry.status, "CANCELLED");
    const refunds = await prisma.refund.findMany({ where: { payment: { bookingId: hold.id } } });
    assert.equal(refunds.length, 1, "the paid cancellation reserves a refund");
    assert.equal(Number(refunds[0].amount), 4000);
  });
});

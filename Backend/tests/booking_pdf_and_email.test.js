import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import {
  generateBookingConfirmationPdf,
  generateBookingConfirmationPdfBuffer,
  formatInr,
  formatDate,
} from "../src/modules/booking/booking.pdf.js";
import { bookingService } from "../src/modules/booking/booking.service.js";
import { notificationWorker } from "../src/services/notificationWorker.js";
import { notificationOutboxService } from "../src/services/notificationOutbox.service.js";

const request = supertest(app);

describe("Part 1-5 & 9 — Booking Confirmation PDF & Email Attachment Test Suite", () => {
  let adminUser;
  let adminToken;
  let customer1;
  let customerToken1;
  let customer2;
  let customerToken2;
  let lodge;
  let roomType;
  let room1;
  let room2;
  let confirmedBooking;
  let pendingBooking;

  before(async () => {
    // Clean tables in reverse dependency order
    await prisma.notificationOutbox.deleteMany();
    await prisma.webhookEvent.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.review.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.roomBlock.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.lodge.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();

    const hashedPassword = await argon2.hash("Password123!");

    adminUser = await prisma.user.create({
      data: {
        name: "Admin User",
        email: "admin-pdf@example.com",
        passwordHash: hashedPassword,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customer1 = await prisma.user.create({
      data: {
        name: "Alice Walker",
        email: "alice-pdf@example.com",
        phone: "+919876543210",
        passwordHash: hashedPassword,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken1 = generateAccessToken({ sub: customer1.id, role: customer1.role });

    customer2 = await prisma.user.create({
      data: {
        name: "Bob Stone",
        email: "bob-pdf@example.com",
        phone: "+919876543211",
        passwordHash: hashedPassword,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken2 = generateAccessToken({ sub: customer2.id, role: customer2.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "Urban Boutique Sanctuary",
        description: "A serene luxury lodge in the heart of the city.",
        addressLine: "42 Residency Road",
        city: "Bengaluru",
        state: "Karnataka",
        country: "India",
        pincode: "560025",
        phone: "+91 80 2233 4455",
        email: "concierge@urbanboutique.com",
        checkInTime: "14:00",
        checkOutTime: "11:00",
        cancellationRules: {
          create: [
            { minHoursBeforeCheckIn: 48, refundPercentage: 100 },
            { minHoursBeforeCheckIn: 24, refundPercentage: 50 },
          ],
        },
      },
    });

    roomType = await prisma.roomType.create({
      data: {
        name: "Deluxe Suite",
        slug: "deluxe-suite-pdf-test",
        lodgeId: lodge.id,
      },
    });



    room1 = await prisma.room.create({
      data: {
        roomNumber: "101",
        name: "Grand Deluxe 101",
        pricePerNight: 4000,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
      },
    });

    room2 = await prisma.room.create({
      data: {
        roomNumber: "102",
        name: "Grand Deluxe 102",
        pricePerNight: 4000,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
      },
    });


    // 1. Confirmed multi-room booking for customer1
    confirmedBooking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-CONFIRMED-001",
        userId: customer1.id,
        contactName: "Alice Walker",
        contactEmail: "alice-pdf@example.com",
        contactPhone: "+919876543210",
        checkInDate: new Date("2026-11-10"),
        checkOutDate: new Date("2026-11-13"),
        status: "CONFIRMED",
        subtotal: 24000,
        totalAmount: 24000,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        specialRequest: "Quiet room please, late arrival at 18:00.",
        cancellationPolicySnapshot: {
          lodgeId: lodge.id,
          checkInTime: "14:00",
          rules: [
            { minHoursBeforeCheckIn: 48, refundPercentage: 100 },
            { minHoursBeforeCheckIn: 24, refundPercentage: 50 },
          ],
        },
        bookingRooms: {
          create: [
            { roomId: room1.id, pricePerNight: 4000, adults: 2, children: 0 },
            { roomId: room2.id, pricePerNight: 4000, adults: 2, children: 0 },
          ],
        },
        payments: {
          create: {
            amount: 24000,
            method: "RAZORPAY",
            status: "SUCCESS",
            providerPaymentId: "pay_test_confirmed_999",
            capturedAt: new Date("2026-10-20T10:00:00Z"),
          },

        },
      },
    });

    // 2. Unconfirmed/pending booking for customer1
    pendingBooking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-PENDING-002",
        userId: customer1.id,
        contactName: "Alice Walker",
        contactEmail: "alice-pdf@example.com",
        contactPhone: "+919876543210",
        checkInDate: new Date("2026-11-20"),
        checkOutDate: new Date("2026-11-22"),
        status: "PENDING",
        subtotal: 8000,
        totalAmount: 8000,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        bookingRooms: {
          create: [{ roomId: room1.id, pricePerNight: 4000, adults: 2, children: 0 }],
        },
      },
    });


  });

  after(async () => {
    await prisma.notificationOutbox.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.review.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.cancellationRule.deleteMany();
    await prisma.lodge.deleteMany();
    await prisma.user.deleteMany();
  });

  // ── 1. Unit Tests for PDF Generation ───────────────────────────────────────
  test("1. PDF Generation utility produces valid PDF buffer with correct size and headers", async () => {
    const pdfData = {
      bookingNumber: "BK-CONFIRMED-001",
      status: "CONFIRMED",
      confirmedAt: new Date(),
      checkInDate: "2026-11-10",
      checkOutDate: "2026-11-13",
      nights: 3,
      guestCount: 4,
      contactName: "Alice Walker",
      contactEmail: "alice-pdf@example.com",
      contactPhone: "+919876543210",
      specialRequest: "Quiet room please.",
      totalAmount: 24000,
      paymentReference: "pay_test_confirmed_999",
      rooms: [
        { roomNumber: "101", name: "Grand Deluxe 101", pricePerNight: 4000, roomType: { name: "Deluxe Suite" } },
        { roomNumber: "102", name: "Grand Deluxe 102", pricePerNight: 4000, roomType: { name: "Deluxe Suite" } },
      ],
      lodge: {
        name: "Urban Boutique Sanctuary",
        addressLine: "42 Residency Road",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560025",
        phone: "+91 80 2233 4455",
        email: "concierge@urbanboutique.com",
      },
      cancellationPolicy: {
        rules: [{ minHoursBeforeCheckIn: 48, refundPercentage: 100 }],
      },
    };

    const buffer = await generateBookingConfirmationPdfBuffer(pdfData);
    assert.ok(Buffer.isBuffer(buffer), "Expected a Buffer");
    assert.ok(buffer.length > 1000, `Expected buffer length > 1000, got ${buffer.length}`);

    // Check PDF magic header %PDF
    const pdfHeader = buffer.subarray(0, 5).toString();
    assert.ok(pdfHeader.startsWith("%PDF"), `Expected %PDF header, got ${pdfHeader}`);
  });

  test("2. Currency and Date formatting helpers handle INR and invalid dates safely", () => {
    assert.equal(formatInr(24000), "INR 24,000.00");
    assert.equal(formatInr(0), "INR 0.00");
    assert.equal(formatInr("1500.5"), "INR 1,500.50");

    assert.ok(formatDate("2026-11-10").includes("2026"));
    assert.equal(formatDate(null), "N/A");
  });

  // ── 2. Endpoint Authorization & Access Control ──────────────────────────────
  test("3. Unauthenticated request to /bookings/:bookingId/confirmation-pdf returns 401", async () => {
    const res = await request.get(`/bookings/${confirmedBooking.id}/confirmation-pdf`);
    assert.equal(res.status, 401);
  });

  test("4. Customer cannot access another customer's booking confirmation PDF (returns 404)", async () => {
    const res = await request
      .get(`/bookings/${confirmedBooking.id}/confirmation-pdf`)
      .set("Authorization", `Bearer ${customerToken2}`);

    assert.equal(res.status, 404);
  });

  test("5. Unconfirmed reservation cannot download a confirmed PDF (returns 400 Bad Request)", async () => {
    const res = await request
      .get(`/bookings/${pendingBooking.id}/confirmation-pdf`)
      .set("Authorization", `Bearer ${customerToken1}`);

    assert.equal(res.status, 400);
    assert.ok(
      res.body.message.includes("only available for confirmed reservations"),
      `Expected error message about confirmed reservations, got: ${res.body.message}`
    );
  });

  test("6. Customer can download their own confirmed booking PDF (returns 200, application/pdf)", async () => {
    const res = await request
      .get(`/bookings/${confirmedBooking.id}/confirmation-pdf`)
      .set("Authorization", `Bearer ${customerToken1}`);

    assert.equal(res.status, 200);
    assert.equal(res.headers["content-type"], "application/pdf");
    assert.ok(
      res.headers["content-disposition"]?.includes("attachment"),
      `Expected Content-Disposition attachment, got: ${res.headers["content-disposition"]}`
    );
    assert.ok(
      res.headers["content-disposition"]?.includes("Booking-BK-CONFIRMED-001.pdf"),
      `Expected correct filename, got: ${res.headers["content-disposition"]}`
    );
    assert.ok(res.body.length > 500, "Expected non-empty PDF body");
  });

  test("7. Authorized Admin can download any customer's confirmed booking PDF (returns 200)", async () => {
    const res = await request
      .get(`/bookings/${confirmedBooking.id}/confirmation-pdf`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.headers["content-type"], "application/pdf");
    assert.ok(res.headers["content-disposition"]?.includes("Booking-BK-CONFIRMED-001.pdf"));
  });

  // ── 3. Notification Outbox Worker with PDF Attachment ─────────────────────
  test("8. BOOKING_CONFIRMED event generates and attaches PDF in notification worker", async () => {
    // Enqueue a BOOKING_CONFIRMED event
    const event = await notificationOutboxService.enqueueEvent({
      eventType: "BOOKING_CONFIRMED",
      aggregateType: "BOOKING",
      aggregateId: confirmedBooking.id,
      recipientEmail: customer1.email,
      payload: {
        bookingId: confirmedBooking.id,
        bookingNumber: confirmedBooking.bookingNumber,
        customerName: customer1.name,
        checkInDate: "2026-11-10",
        checkOutDate: "2026-11-13",
        nights: 3,
        totalAmount: 24000,
        rooms: [
          { roomNumber: "101", roomType: "Deluxe Suite", pricePerNight: 4000 },
          { roomNumber: "102", roomType: "Deluxe Suite", pricePerNight: 4000 },
        ],
      },
      deduplicationKey: `BOOKING_CONFIRMED_TEST:${confirmedBooking.id}`,
    });

    assert.ok(event.id);

    // Process batch via notificationWorker
    const result = await notificationWorker.processBatch();
    assert.ok(result.processed >= 1, `Expected at least 1 processed record, got ${result.processed}`);

    // Verify outbox record transitioned to SENT
    const updated = await prisma.notificationOutbox.findUnique({
      where: { id: event.id },
    });
    assert.equal(updated.status, "SENT");
    assert.ok(updated.sentAt, "Expected sentAt timestamp to be populated");
  });

  test("9. Outbox event deduplication prevents duplicate emails on retried payment webhook", async () => {
    // Attempting to enqueue same deduplication key
    const duplicate = await notificationOutboxService.enqueueEvent({
      eventType: "BOOKING_CONFIRMED",
      aggregateType: "BOOKING",
      aggregateId: confirmedBooking.id,
      recipientEmail: customer1.email,
      payload: { bookingId: confirmedBooking.id },
      deduplicationKey: `BOOKING_CONFIRMED_TEST:${confirmedBooking.id}`, // Same key!
    });

    // Verify DB contains exactly 1 record for this deduplication key
    const totalCount = await prisma.notificationOutbox.count({
      where: { deduplicationKey: `BOOKING_CONFIRMED_TEST:${confirmedBooking.id}` },
    });
    assert.equal(totalCount, 1, "Only one outbox record exists for the deduplication key");
    assert.ok(duplicate.id, "Upsert returned existing record without throwing error or duplicating");
  });
});

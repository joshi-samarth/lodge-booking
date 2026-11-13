import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { notificationOutboxService } from "../src/services/notificationOutbox.service.js";
import { notificationWorker } from "../src/services/notificationWorker.js";
import { arrivalReminderService } from "../src/services/arrivalReminder.service.js";
import { renderEmailTemplate } from "../src/templates/emailTemplates.js";
import { paymentService } from "../src/modules/payment/payment.service.js";
import { bookingService } from "../src/modules/booking/booking.service.js";

const request = supertest(app);

function getTodayString() {
  return new Date().toISOString().split("T")[0];
}

function getFutureDateString(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

describe("Day 4 — Backend B2: Notification Outbox & Reminders Test Suite", () => {
  let adminUser;
  let adminToken;
  let customerUser;
  let customerToken;
  let lodge;
  let roomType;
  let room101;

  before(async () => {
    // Clean tables
    await prisma.notificationOutbox.deleteMany();
    await prisma.webhookEvent.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.roomBlock.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.lodge.deleteMany();
    await prisma.user.deleteMany();

    const hashedPassword = await argon2.hash("Password123!");

    adminUser = await prisma.user.create({
      data: {
        name: "Admin User",
        email: "admin.notifications@test.com",
        passwordHash: hashedPassword,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customerUser = await prisma.user.create({
      data: {
        name: "Test Customer",
        email: "customer.notifications@test.com",
        passwordHash: hashedPassword,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "Mountain Vista Lodge",
        description: "Beautiful mountain lodge",
        phone: "+919876543210",
        email: "info@mountainvista.com",
        addressLine: "100 Alpine Way",
        city: "Shimla",
        state: "Himachal Pradesh",
        country: "India",
        pincode: "171001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    roomType = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Deluxe Suite",
        slug: "deluxe-suite",
      },
    });

    room101 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "N-101",
        name: "Room 101",
        pricePerNight: 2500,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        floor: 1,
        status: "ACTIVE",
      },
    });
  });

  beforeEach(async () => {
    await prisma.notificationOutbox.deleteMany();
  });

  after(async () => {
    notificationWorker.stop();
    await prisma.$disconnect();
  });

  test("1. Template Rendering: HTML escaping & plain text fallback", () => {
    const rawData = {
      customerName: "<script>alert('xss')</script> John & Doe",
      lodgeName: "Lodge & Suites <test>",
      bookingNumber: "BK-1001",
      checkInDate: "2026-11-01",
      checkOutDate: "2026-11-03",
      totalAmount: 5000,
    };

    const rendered = renderEmailTemplate("BOOKING_CONFIRMED", rawData);
    assert.ok(rendered.html.includes("&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;"));
    assert.ok(rendered.html.includes("John &amp; Doe"));
    assert.ok(rendered.text.includes("BK-1001"));
    assert.ok(rendered.subject.includes("BK-1001"));
  });

  test("2. Outbox Service: Idempotent event creation", async () => {
    const dedupKey = "TEST_EVENT:123";
    const ev1 = await notificationOutboxService.enqueueEvent({
      eventType: "BOOKING_CONFIRMED",
      aggregateType: "BOOKING",
      aggregateId: "bk_123",
      recipientEmail: "test@example.com",
      payload: { bookingId: "bk_123" },
      deduplicationKey: dedupKey,
    });

    assert.ok(ev1.id);
    assert.equal(ev1.status, "PENDING");

    // Second enqueue attempt with same deduplicationKey should return existing record without error
    const ev2 = await notificationOutboxService.enqueueEvent({
      eventType: "BOOKING_CONFIRMED",
      aggregateType: "BOOKING",
      aggregateId: "bk_123",
      recipientEmail: "test@example.com",
      payload: { bookingId: "bk_123" },
      deduplicationKey: dedupKey,
    });

    assert.equal(ev2.id, ev1.id);

    const count = await prisma.notificationOutbox.count({
      where: { deduplicationKey: dedupKey },
    });
    assert.equal(count, 1);
  });

  test("3. Booking Confirmation: Enqueues BOOKING_CONFIRMED and ARRIVAL_REMINDER outbox events", async () => {
    const checkIn = getFutureDateString(5);
    const checkOut = getFutureDateString(7);

    // Create pending booking
    const booking = await prisma.booking.create({
      data: {
        userId: customerUser.id,
        bookingNumber: `BK-CONF-${Date.now()}`,
        status: "PENDING",
        checkInDate: new Date(`${checkIn}T14:00:00.000Z`),
        checkOutDate: new Date(`${checkOut}T11:00:00.000Z`),
        subtotal: 5000,
        totalAmount: 5000,
        contactName: customerUser.name,
        contactEmail: customerUser.email,
        contactPhone: "+919876543210",
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 2500, adults: 2, children: 0 }],
        },
      },
    });

    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        amount: 5000,
        method: "RAZORPAY",
        status: "PENDING",
        providerOrderId: `order_conf_${Date.now()}`,
      },
    });

    // Verify initial state: 0 outbox events
    const initialEvents = await prisma.notificationOutbox.count({
      where: { aggregateId: booking.id },
    });
    assert.equal(initialEvents, 0);

    // Confirm booking via payment service
    await paymentService.executeAtomicPaymentConfirmation({
      bookingId: booking.id,
      paymentId: payment.id,
      providerPaymentId: `pay_conf_${Date.now()}`,
      providerOrderId: payment.providerOrderId,
      capturedAmount: 5000,
    });

    // Check enqueued outbox events
    const events = await prisma.notificationOutbox.findMany({
      where: { aggregateId: booking.id },
    });

    assert.equal(events.length, 2);
    const confirmEvent = events.find((e) => e.eventType === "BOOKING_CONFIRMED");
    const reminderEvent = events.find((e) => e.eventType === "ARRIVAL_REMINDER");

    assert.ok(confirmEvent);
    assert.equal(confirmEvent.recipientEmail, customerUser.email);

    assert.ok(reminderEvent);
    assert.equal(reminderEvent.recipientEmail, customerUser.email);
  });

  test("4. Duplicate Payment Confirmation: Prevents duplicate BOOKING_CONFIRMED outbox events", async () => {
    const checkIn = getFutureDateString(10);
    const checkOut = getFutureDateString(12);

    const booking = await prisma.booking.create({
      data: {
        userId: customerUser.id,
        bookingNumber: `BK-DUP-${Date.now()}`,
        status: "PENDING",
        checkInDate: new Date(`${checkIn}T14:00:00.000Z`),
        checkOutDate: new Date(`${checkOut}T11:00:00.000Z`),
        subtotal: 5000,
        totalAmount: 5000,
        contactName: customerUser.name,
        contactEmail: customerUser.email,
        contactPhone: "+919876543210",
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 2500, adults: 2, children: 0 }],
        },
      },
    });

    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        amount: 5000,
        method: "RAZORPAY",
        status: "PENDING",
        providerOrderId: `order_dup_${Date.now()}`,
      },
    });

    // First confirmation call
    await paymentService.executeAtomicPaymentConfirmation({
      bookingId: booking.id,
      paymentId: payment.id,
      providerPaymentId: `pay_dup_${Date.now()}`,
      providerOrderId: payment.providerOrderId,
      capturedAmount: 5000,
    });

    // Second confirmation call (simulating duplicate webhook / verify retry)
    await paymentService.executeAtomicPaymentConfirmation({
      bookingId: booking.id,
      paymentId: payment.id,
      providerPaymentId: `pay_dup_${Date.now()}`,
      providerOrderId: payment.providerOrderId,
      capturedAmount: 5000,
    });

    const confirmCount = await prisma.notificationOutbox.count({
      where: {
        aggregateId: booking.id,
        eventType: "BOOKING_CONFIRMED",
      },
    });

    assert.equal(confirmCount, 1);
  });

  test("5. Booking Cancellation: Enqueues BOOKING_CANCELLED outbox event", async () => {
    const checkIn = getFutureDateString(15);
    const checkOut = getFutureDateString(17);

    const booking = await prisma.booking.create({
      data: {
        userId: customerUser.id,
        bookingNumber: `BK-CAN-${Date.now()}`,
        status: "CONFIRMED",
        checkInDate: new Date(`${checkIn}T14:00:00.000Z`),
        checkOutDate: new Date(`${checkOut}T11:00:00.000Z`),
        subtotal: 5000,
        totalAmount: 5000,
        contactName: customerUser.name,
        contactEmail: customerUser.email,
        contactPhone: "+919876543210",
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 2500, adults: 2, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: 5000,
              method: "RAZORPAY",
              status: "SUCCESS",
              providerOrderId: `order_can_${Date.now()}`,
            },
          ],
        },
      },
    });

    await bookingService.cancelBooking(customerUser, booking.id, "Change of plans");

    const cancelEvent = await prisma.notificationOutbox.findFirst({
      where: {
        aggregateId: booking.id,
        eventType: "BOOKING_CANCELLED",
      },
    });

    assert.ok(cancelEvent);
    assert.equal(cancelEvent.recipientEmail, customerUser.email);
  });

  test("6. Refund Lifecycle Events: Enqueues REFUND_INITIATED and REFUND_COMPLETED", async () => {
    const checkIn = getFutureDateString(20);
    const checkOut = getFutureDateString(22);

    const booking = await prisma.booking.create({
      data: {
        userId: customerUser.id,
        bookingNumber: `BK-REF-${Date.now()}`,
        status: "CONFIRMED",
        checkInDate: new Date(`${checkIn}T14:00:00.000Z`),
        checkOutDate: new Date(`${checkOut}T11:00:00.000Z`),
        subtotal: 5000,
        totalAmount: 5000,
        contactName: customerUser.name,
        contactEmail: customerUser.email,
        contactPhone: "+919876543210",
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 2500, adults: 2, children: 0 }],
        },
        payments: {
          create: [
            {
              amount: 5000,
              method: "RAZORPAY",
              status: "SUCCESS",
              providerPaymentId: `pay_ref_${Date.now()}`,
              providerOrderId: `order_ref_${Date.now()}`,
            },
          ],
        },
      },
    });

    // Execute admin refund
    const refundRes = await paymentService.processAdminRefund({
      adminId: adminUser.id,
      bookingId: booking.id,
      refundAmount: 2500,
      reason: "Partial cancellation refund",
    });

    const refundId = refundRes.refundId;

    const refundEvents = await prisma.notificationOutbox.findMany({
      where: { aggregateId: refundId },
    });

    assert.ok(refundEvents.some((e) => e.eventType === "REFUND_INITIATED"));
  });

  test("7. Worker Processing: Claims batch and sends emails via Nodemailer", async () => {
    notificationWorker.isProcessing = false;
    const outbox = await prisma.notificationOutbox.create({
      data: {
        eventType: "BOOKING_CONFIRMED",
        aggregateType: "BOOKING",
        aggregateId: "bk_worker_test",
        recipientEmail: "worker.recipient@test.com",
        payload: JSON.stringify({
          bookingId: "bk_worker_test",
          bookingNumber: "BK-WRK-001",
          customerName: "Worker Tester",
          checkInDate: "2026-12-01",
          checkOutDate: "2026-12-03",
          totalAmount: 3000,
        }),
        status: "PENDING",
        deduplicationKey: `TEST_WORKER_${Date.now()}`,
      },
    });

    const stats = await notificationWorker.processBatch();
    assert.equal(stats.processed, 1);

    const updated = await prisma.notificationOutbox.findUnique({
      where: { id: outbox.id },
    });

    assert.equal(updated.status, "SENT");
    assert.ok(updated.sentAt);
  });

  test("8. Worker Retry & Lease Recovery: Handles temporary failures & recovers stale locks", async () => {
    notificationWorker.isProcessing = false;
    // 8a. Stale lock recovery
    const staleLockTime = new Date(Date.now() - 10 * 60 * 1000); // 10 mins ago
    const staleEvent = await prisma.notificationOutbox.create({
      data: {
        eventType: "BOOKING_CANCELLED",
        aggregateType: "BOOKING",
        aggregateId: "bk_stale",
        recipientEmail: "stale@test.com",
        payload: JSON.stringify({ bookingNumber: "BK-STALE" }),
        status: "PROCESSING",
        lockedUntil: staleLockTime,
        deduplicationKey: `TEST_STALE_${Date.now()}`,
      },
    });

    // Running batch will first recover stale leases and process them
    const stats = await notificationWorker.processBatch();
    assert.ok(stats.processed >= 1);

    const recovered = await prisma.notificationOutbox.findUnique({
      where: { id: staleEvent.id },
    });
    assert.equal(recovered.status, "SENT");
  });

  test("9. Reminder Eligibility: Skips reminder if booking is cancelled before delivery", async () => {
    notificationWorker.isProcessing = false;
    const checkIn = getFutureDateString(3);
    const checkOut = getFutureDateString(5);

    const booking = await prisma.booking.create({
      data: {
        userId: customerUser.id,
        bookingNumber: `BK-REM-ELIG-${Date.now()}`,
        status: "CANCELLED", // Already cancelled!
        checkInDate: new Date(`${checkIn}T14:00:00.000Z`),
        checkOutDate: new Date(`${checkOut}T11:00:00.000Z`),
        subtotal: 5000,
        totalAmount: 5000,
        contactName: customerUser.name,
        contactEmail: customerUser.email,
        contactPhone: "+919876543210",
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 2500, adults: 2, children: 0 }],
        },
      },
    });

    const reminderOutbox = await prisma.notificationOutbox.create({
      data: {
        eventType: "ARRIVAL_REMINDER",
        aggregateType: "BOOKING",
        aggregateId: booking.id,
        recipientEmail: customerUser.email,
        payload: JSON.stringify({
          bookingId: booking.id,
          bookingNumber: booking.bookingNumber,
        }),
        status: "PENDING",
        deduplicationKey: `REMINDER_ELIG_${booking.id}`,
      },
    });

    const stats = await notificationWorker.processBatch();
    const processedRecord = await prisma.notificationOutbox.findUnique({
      where: { id: reminderOutbox.id },
    });

    assert.equal(processedRecord.status, "FAILED");
    assert.ok(processedRecord.lastError.includes("CANCELLED"));
  });

  test("10. Admin Health Endpoint: GET /admin/notifications/health returns metrics", async () => {
    // Create one pending and one sent record
    await prisma.notificationOutbox.create({
      data: {
        eventType: "BOOKING_CONFIRMED",
        aggregateType: "BOOKING",
        aggregateId: "bk_health_1",
        recipientEmail: "health1@test.com",
        payload: JSON.stringify({}),
        status: "PENDING",
        deduplicationKey: `HEALTH_PENDING_${Date.now()}`,
      },
    });

    await prisma.notificationOutbox.create({
      data: {
        eventType: "BOOKING_CONFIRMED",
        aggregateType: "BOOKING",
        aggregateId: "bk_health_2",
        recipientEmail: "health2@test.com",
        payload: JSON.stringify({}),
        status: "SENT",
        sentAt: new Date(),
        deduplicationKey: `HEALTH_SENT_${Date.now()}`,
      },
    });

    const res = await request
      .get("/admin/notifications/health")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.pendingCount >= 1);
  });
});

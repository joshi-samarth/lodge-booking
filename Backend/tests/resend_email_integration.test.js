import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/config/prisma.js";
import { config } from "../src/config/index.js";
import { emailService } from "../src/services/email.service.js";
import { notificationWorker } from "../src/services/notificationWorker.js";
import { notificationOutboxService } from "../src/services/notificationOutbox.service.js";
import { generateBookingConfirmationPdfBuffer } from "../src/modules/booking/booking.pdf.js";

describe("Resend Email Integration & Delivery Tracking Test Suite", () => {
  const originalProvider = config.email.provider;
  const originalKey = config.email.resendApiKey;
  const originalTestRecipient = config.email.testRecipient;

  after(async () => {
    config.email.provider = originalProvider;
    config.email.resendApiKey = originalKey;
    config.email.testRecipient = originalTestRecipient;
  });

  test("1. Console Provider: Simulates email without sending externally", async () => {
    config.email.provider = "console";

    const verify = await emailService.verifyConnection();
    assert.equal(verify.success, true);
    assert.equal(verify.provider, "console");
    assert.equal(verify.isMock, true);

    const sendRes = await emailService.sendMailInternal({
      to: "guest-test@example.com",
      subject: "Test Console Subject",
      html: "<p>Hello</p>",
      text: "Hello",
      purpose: "BOOKING_CONFIRMED",
    });

    assert.ok(sendRes.messageId.startsWith("console-simulated-"));
    assert.equal(sendRes.simulated, true);
    assert.equal(sendRes.provider, "console");
  });

  test("2. Resend Provider (Missing API Key): Falls back gracefully to simulation mode", async () => {
    config.email.provider = "resend";
    config.email.resendApiKey = "";
    emailService.resendClient = null;

    const verify = await emailService.verifyConnection();
    assert.equal(verify.success, false);
    assert.equal(verify.isMock, true);
    assert.equal(verify.error, "Missing RESEND_API_KEY");

    const sendRes = await emailService.sendMailInternal({
      to: "guest-resend-mock@example.com",
      subject: "Resend Mock Test",
      html: "<p>Welcome</p>",
      text: "Welcome",
      purpose: "BOOKING_CONFIRMED",
    });

    assert.ok(sendRes.messageId.startsWith("resend-simulated-"));
    assert.equal(sendRes.simulated, true);
    assert.equal(sendRes.provider, "resend");
  });

  test("3. Resend Provider (With API Key & Mock SDK): Dispatches email and returns provider message ID", async () => {
    config.email.provider = "resend";
    config.email.resendApiKey = "re_test_mock_key_12345";

    let interceptedPayload = null;
    emailService.resendClient = {
      emails: {
        send: async (options) => {
          interceptedPayload = options;
          return {
            data: { id: "resend_msg_mock_778899" },
            error: null,
          };
        },
      },
      domains: {
        list: async () => ({
          data: [{ name: "onboarding@resend.dev", status: "verified" }],
          error: null,
        }),
      },
    };

    const pdfBuffer = Buffer.from("%PDF-1.4 mock pdf content");

    const sendRes = await emailService.sendMailInternal({
      to: "guest-real@example.com",
      subject: "Booking Confirmed #BK-999 — Our Lodge",
      html: "<h1>Reservation Confirmed</h1>",
      text: "Reservation Confirmed",
      purpose: "BOOKING_CONFIRMED",
      attachments: [
        {
          filename: "Booking-BK-999.pdf",
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    assert.equal(sendRes.provider, "resend");
    assert.equal(sendRes.messageId, "resend_msg_mock_778899");
    assert.equal(sendRes.simulated, false);

    assert.ok(interceptedPayload);
    assert.deepEqual(interceptedPayload.to, ["guest-real@example.com"]);
    assert.equal(interceptedPayload.attachments.length, 1);
    assert.equal(interceptedPayload.attachments[0].filename, "Booking-BK-999.pdf");
    assert.ok(Buffer.isBuffer(interceptedPayload.attachments[0].content));
  });

  test("4. Notification Worker: Processes outbox record, tracks providerMessageId and deliveryState", async () => {
    config.email.provider = "resend";
    config.email.resendApiKey = "re_test_mock_key_12345";
    config.email.testRecipient = "";

    emailService.resendClient = {
      emails: {
        send: async () => ({
          data: { id: "resend_track_12345" },
          error: null,
        }),
      },
    };

    const deduplicationKey = `TEST_RESEND_WORKER_${Date.now()}`;
    const outbox = await prisma.notificationOutbox.create({
      data: {
        eventType: "BOOKING_CONFIRMED",
        aggregateType: "BOOKING",
        aggregateId: "mock_test_agg_id",
        recipientEmail: "customer-track@example.com",
        payload: {
          bookingNumber: "BK-TRACK-101",
          customerName: "Track Tester",
          checkInDate: "2026-11-20",
          checkOutDate: "2026-11-22",
          totalAmount: 12000,
        },
        status: "PENDING",
        deduplicationKey,
      },
    });

    notificationWorker.isProcessing = false;
    const result = await notificationWorker.processBatch();
    assert.ok(result.processed >= 1);

    const updated = await prisma.notificationOutbox.findUnique({
      where: { id: outbox.id },
    });

    assert.equal(updated.status, "SENT");
    assert.ok(updated.sentAt);

    // Verify delivery states and providerMessageId in payload
    const payload = updated.payload;
    assert.equal(payload.provider, "resend");
    assert.equal(payload.providerMessageId, "resend_track_12345");
    assert.equal(payload.deliveryState, "ACCEPTED_BY_PROVIDER");
    assert.equal(payload.deliveredToMailbox, false);
    assert.ok(payload.acceptedAt);
  });

  test("5. Approved Test Recipient Restriction: Redirects outgoing notifications away from customer addresses", async () => {
    config.email.provider = "resend";
    config.email.resendApiKey = "re_test_mock_key_12345";
    config.email.testRecipient = "approved-qa-inbox@testlodge.com";

    let interceptedRecipient = null;
    emailService.resendClient = {
      emails: {
        send: async (options) => {
          interceptedRecipient = options.to;
          return {
            data: { id: "resend_redirect_9988" },
            error: null,
          };
        },
      },
    };

    const deduplicationKey = `TEST_REDIRECT_${Date.now()}`;
    const outbox = await prisma.notificationOutbox.create({
      data: {
        eventType: "BOOKING_CONFIRMED",
        aggregateType: "BOOKING",
        aggregateId: "mock_redirect_agg",
        recipientEmail: "real-customer@external.com",
        payload: {
          bookingNumber: "BK-REDIRECT-001",
          customerName: "Real Customer",
        },
        status: "PENDING",
        deduplicationKey,
      },
    });

    notificationWorker.isProcessing = false;
    await notificationWorker.processBatch();

    assert.deepEqual(interceptedRecipient, ["approved-qa-inbox@testlodge.com"]);

    const updated = await prisma.notificationOutbox.findUnique({
      where: { id: outbox.id },
    });

    assert.equal(updated.status, "SENT");
    assert.equal(updated.payload.sentToRecipient, "approved-qa-inbox@testlodge.com");
    assert.equal(updated.payload.originalRecipient, "real-customer@external.com");
  });

  test("6. Provider Error Handling & Bounded Retry: Does not crash worker or falsely mark SENT", async () => {
    config.email.provider = "resend";
    config.email.resendApiKey = "re_test_mock_key_12345";
    config.email.testRecipient = "";

    emailService.resendClient = {
      emails: {
        send: async () => ({
          data: null,
          error: { statusCode: 429, message: "Rate limit exceeded" },
        }),
      },
    };

    const deduplicationKey = `TEST_FAILURE_${Date.now()}`;
    const outbox = await prisma.notificationOutbox.create({
      data: {
        eventType: "BOOKING_CONFIRMED",
        aggregateType: "BOOKING",
        aggregateId: "mock_fail_agg",
        recipientEmail: "retry-customer@example.com",
        payload: { bookingNumber: "BK-RETRY-001" },
        status: "PENDING",
        attemptCount: 0,
        deduplicationKey,
      },
    });

    notificationWorker.isProcessing = false;
    await notificationWorker.processBatch();

    const updated = await prisma.notificationOutbox.findUnique({
      where: { id: outbox.id },
    });

    assert.equal(updated.status, "FAILED");
    assert.equal(updated.attemptCount, 1);
    assert.equal(updated.sentAt, null);
    assert.ok(updated.lastError.includes("Rate limit exceeded"));
  });
});

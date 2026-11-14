import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { config } from "../src/config/index.js";

const request = supertest(app);

describe("B4 Module Integration & Concurrency Tests — Razorpay Payment Gateway, Webhooks, Reconciliation & Refunds", () => {
  let adminUser;
  let adminToken;
  let customer1;
  let customer1Token;
  let customer2;
  let customer2Token;
  let lodge;
  let roomType;
  let room101;
  let room102;

  before(async () => {
    // Clean dependent tables
    await prisma.webhookEvent.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.review.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.roomBlock.deleteMany();
    await prisma.roomAmenity.deleteMany();
    await prisma.lodgeAmenity.deleteMany();
    await prisma.image.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.cancellationRule.deleteMany();
    await prisma.lodge.deleteMany();
    await prisma.amenity.deleteMany();
    await prisma.user.deleteMany({
      where: { email: { in: ["b9.admin@example.com", "b9.cust1@example.com", "b9.cust2@example.com"] } },
    });

    const hash = await argon2.hash("Password123!");
    adminUser = await prisma.user.create({
      data: {
        name: "B9 Admin",
        email: "b9.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customer1 = await prisma.user.create({
      data: {
        name: "B9 Customer One",
        email: "b9.cust1@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer1Token = generateAccessToken({ sub: customer1.id, role: customer1.role });

    customer2 = await prisma.user.create({
      data: {
        name: "B9 Customer Two",
        email: "b9.cust2@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer2Token = generateAccessToken({ sub: customer2.id, role: customer2.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "Grand Payment Lodge",
        description: "Luxury beachfront payment lodge",
        phone: "+919876543210",
        email: "payment@lodge.com",
        addressLine: "777 Beach Road",
        city: "Goa",
        state: "Goa",
        country: "India",
        pincode: "403001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    roomType = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Payment Suite",
        slug: "payment-suite",
      },
    });

    room101 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "P-101",
        name: "Payment Room 101",
        pricePerNight: "1500.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });

    room102 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "P-102",
        name: "Payment Room 102",
        pricePerNight: "1500.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    await prisma.webhookEvent.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.bookingRoom.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.room.deleteMany();
    await prisma.roomType.deleteMany();
    await prisma.lodge.deleteMany();
    await prisma.user.deleteMany({
      where: { email: { in: ["b9.admin@example.com", "b9.cust1@example.com", "b9.cust2@example.com"] } },
    });
    await prisma.$disconnect();
  });

  function computeCheckoutSignature(orderId, paymentId) {
    const secret = config.razorpay.keySecret || "rzp_test_secret_12345";
    return crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
  }

  function computeWebhookSignature(rawPayloadStr) {
    const secret = config.razorpay.webhookSecret || "rzp_webhook_secret_12345";
    return crypto
      .createHmac("sha256", secret)
      .update(rawPayloadStr)
      .digest("hex");
  }

  describe("Phase 4: Create Razorpay Payment Order (Scenarios 1-7)", () => {
    let booking;

    before(async () => {
      booking = await prisma.booking.create({
        data: {
          bookingNumber: "BK-PAY-001",
          userId: customer1.id,
          contactName: "Customer One",
          contactEmail: "b9.cust1@example.com",
          contactPhone: "+919876543210",
          checkInDate: new Date("2026-11-01"),
          checkOutDate: new Date("2026-11-03"),
          subtotal: 3000.0,
          totalAmount: 3000.0,
          status: "PENDING",
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          bookingRooms: {
            create: [
              {
                roomId: room101.id,
                pricePerNight: 1500.0,
                adults: 2,
                children: 0,
              },
            ],
          },
        },
      });
    });

    test("Scenario 1 & 7: Customer creates payment order with exact INR-to-paise conversion", async () => {
      const res = await request
        .post(`/bookings/${booking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .expect(201);

      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.data.bookingId, booking.id);
      assert.strictEqual(res.body.data.amount, 300000); // 3000 INR = 300000 paise
      assert.strictEqual(res.body.data.currency, "INR");
      assert.ok(res.body.data.razorpayOrderId);
    });

    test("Scenario 2: Customer cannot pay another user's booking", async () => {
      const res = await request
        .post(`/bookings/${booking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer2Token}`)
        .expect(403);

      assert.strictEqual(res.body.success, false);
      assert.match(res.body.message, /not authorized/i);
    });

    test("Scenario 3: Expired booking cannot create a new payment order", async () => {
      const expiredBooking = await prisma.booking.create({
        data: {
          bookingNumber: "BK-PAY-EXP",
          userId: customer1.id,
          contactName: "Customer One",
          contactEmail: "b9.cust1@example.com",
          contactPhone: "+919876543210",
          checkInDate: new Date("2026-11-01"),
          checkOutDate: new Date("2026-11-03"),
          subtotal: 3000.0,
          totalAmount: 3000.0,
          status: "PENDING",
          expiresAt: new Date(Date.now() - 10000),
          bookingRooms: {
            create: [{ roomId: room102.id, pricePerNight: 1500.0, adults: 2, children: 0 }],
          },
        },
      });

      const res = await request
        .post(`/bookings/${expiredBooking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .expect(400);

      assert.strictEqual(res.body.success, false);
      assert.match(res.body.message, /expired/i);
    });

    test("Scenario 4: Cancelled booking cannot create a payment order", async () => {
      const cancelledBooking = await prisma.booking.create({
        data: {
          bookingNumber: "BK-PAY-CNC",
          userId: customer1.id,
          contactName: "Customer One",
          contactEmail: "b9.cust1@example.com",
          contactPhone: "+919876543210",
          checkInDate: new Date("2026-11-01"),
          checkOutDate: new Date("2026-11-03"),
          subtotal: 3000.0,
          totalAmount: 3000.0,
          status: "CANCELLED",
          bookingRooms: {
            create: [{ roomId: room102.id, pricePerNight: 1500.0, adults: 2, children: 0 }],
          },
        },
      });

      const res = await request
        .post(`/bookings/${cancelledBooking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .expect(400);

      assert.strictEqual(res.body.success, false);
      assert.match(res.body.message, /cancelled/i);
    });

    test("Scenario 5: Duplicate payment-order request reuses the correct order", async () => {
      const firstRes = await request
        .post(`/bookings/${booking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .expect(201);

      const secondRes = await request
        .post(`/bookings/${booking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .expect(201);

      assert.strictEqual(firstRes.body.data.razorpayOrderId, secondRes.body.data.razorpayOrderId);
    });

    test("Scenario 6: Client cannot manipulate payment amount (amount comes exclusively from snapshot)", async () => {
      const res = await request
        .post(`/bookings/${booking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({ amount: 1 }) // Arbitrary body field should be ignored
        .expect(201);

      assert.strictEqual(res.body.data.amount, 300000);
    });
  });

  describe("Phase 5: Checkout Verification Endpoint (Scenarios 8-16)", () => {
    let booking;
    let paymentOrder;

    before(async () => {
      booking = await prisma.booking.create({
        data: {
          bookingNumber: "BK-VER-001",
          userId: customer1.id,
          contactName: "Customer One",
          contactEmail: "b9.cust1@example.com",
          contactPhone: "+919876543210",
          checkInDate: new Date("2026-11-10"),
          checkOutDate: new Date("2026-11-12"),
          subtotal: 3000.0,
          totalAmount: 3000.0,
          status: "PENDING",
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          bookingRooms: {
            create: [{ roomId: room101.id, pricePerNight: 1500.0, adults: 2, children: 0 }],
          },
        },
      });

      const orderRes = await request
        .post(`/bookings/${booking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer1Token}`)
        .expect(201);

      paymentOrder = orderRes.body.data;
    });

    test("Scenario 9: Invalid checkout signature is rejected", async () => {
      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({
          razorpay_order_id: paymentOrder.razorpayOrderId,
          razorpay_payment_id: "pay_fake_12345",
          razorpay_signature: "invalid_hex_signature",
        })
        .expect(400);

      assert.strictEqual(res.body.success, false);
      assert.match(res.body.message, /signature/i);
    });

    test("Scenario 10: Wrong Razorpay order ID is rejected", async () => {
      const fakeOrderId = "order_wrong_9999";
      const signature = computeCheckoutSignature(fakeOrderId, "pay_12345");

      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({
          razorpay_order_id: fakeOrderId,
          razorpay_payment_id: "pay_12345",
          razorpay_signature: signature,
        })
        .expect(404);

      assert.strictEqual(res.body.success, false);
    });

    test("Scenario 8 & 15: Valid checkout signature confirms eligible booking", async () => {
      const paymentId = "pay_valid_888888";
      const signature = computeCheckoutSignature(paymentOrder.razorpayOrderId, paymentId);

      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({
          razorpay_order_id: paymentOrder.razorpayOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        })
        .expect(200);

      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.data.bookingStatus, "CONFIRMED");
      assert.strictEqual(res.body.data.paymentStatus, "CAPTURED");

      // Verify db state
      const updatedBooking = await prisma.booking.findUnique({ where: { id: booking.id } });
      assert.strictEqual(updatedBooking.status, "CONFIRMED");
    });

    test("Scenario 16: Duplicate verification request returns current booking status idempotently", async () => {
      const paymentId = "pay_valid_888888";
      const signature = computeCheckoutSignature(paymentOrder.razorpayOrderId, paymentId);

      const res = await request
        .post("/payments/verify")
        .set("Authorization", `Bearer ${customer1Token}`)
        .send({
          razorpay_order_id: paymentOrder.razorpayOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        })
        .expect(200);

      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.data.bookingStatus, "CONFIRMED");
    });
  });

  describe("Phase 6 & 7: Razorpay Webhook & Idempotency (Scenarios 17-24)", () => {
    let booking;
    let paymentOrder;

    before(async () => {
      booking = await prisma.booking.create({
        data: {
          bookingNumber: "BK-WEB-001",
          userId: customer2.id,
          contactName: "Customer Two",
          contactEmail: "b9.cust2@example.com",
          contactPhone: "+919876543210",
          checkInDate: new Date("2026-12-01"),
          checkOutDate: new Date("2026-12-03"),
          subtotal: 3000.0,
          totalAmount: 3000.0,
          status: "PENDING",
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          bookingRooms: {
            create: [{ roomId: room102.id, pricePerNight: 1500.0, adults: 2, children: 0 }],
          },
        },
      });

      const orderRes = await request
        .post(`/bookings/${booking.id}/payment-order`)
        .set("Authorization", `Bearer ${customer2Token}`)
        .expect(201);

      paymentOrder = orderRes.body.data;
    });

    test("Scenario 18: Invalid webhook signature is rejected with HTTP 400", async () => {
      const res = await request
        .post("/webhooks/razorpay")
        .set("X-Razorpay-Signature", "invalid_signature")
        .send({
          event: "payment.captured",
          payload: {},
        })
        .expect(400);

      assert.strictEqual(res.body.received, undefined);
    });

    test("Scenario 17, 19 & 22: Valid webhook signature confirms booking before frontend", async () => {
      const payload = {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_web_captured_111",
              order_id: paymentOrder.razorpayOrderId,
              amount: 300000,
              currency: "INR",
              status: "captured",
              method: "upi",
            },
          },
        },
      };

      const rawPayloadStr = JSON.stringify(payload);
      const signature = computeWebhookSignature(rawPayloadStr);

      const res = await request
        .post("/webhooks/razorpay")
        .set("X-Razorpay-Signature", signature)
        .set("Content-Type", "application/json")
        .send(payload)
        .expect(200);

      assert.strictEqual(res.body.status, "ok");

      const updatedBooking = await prisma.booking.findUnique({ where: { id: booking.id } });
      assert.strictEqual(updatedBooking.status, "CONFIRMED");
    });

    test("Scenario 20: Duplicate webhook delivery is handled idempotently", async () => {
      const payload = {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_web_captured_111",
              order_id: paymentOrder.razorpayOrderId,
              amount: 300000,
              currency: "INR",
              status: "captured",
            },
          },
        },
      };

      const rawPayloadStr = JSON.stringify(payload);
      const signature = computeWebhookSignature(rawPayloadStr);

      const res = await request
        .post("/webhooks/razorpay")
        .set("X-Razorpay-Signature", signature)
        .set("Content-Type", "application/json")
        .send(payload)
        .expect(200);

      assert.strictEqual(res.body.status, "ok");
    });
  });

  describe("Phase 9 & 10: Late Payments & Expired Holds (Scenarios 25-29)", () => {
    let expiredBooking;

    before(async () => {
      expiredBooking = await prisma.booking.create({
        data: {
          bookingNumber: "BK-LATE-001",
          userId: customer1.id,
          contactName: "Customer One",
          contactEmail: "b9.cust1@example.com",
          contactPhone: "+919876543210",
          checkInDate: new Date("2026-12-10"),
          checkOutDate: new Date("2026-12-12"),
          subtotal: 3000.0,
          totalAmount: 3000.0,
          status: "PENDING",
          expiresAt: new Date(Date.now() - 60000), // expired 1 min ago
          bookingRooms: {
            create: [{ roomId: room101.id, pricePerNight: 1500.0, adults: 2, children: 0 }],
          },
        },
      });

      // Manually seed payment record tied to expired booking
      await prisma.payment.create({
        data: {
          bookingId: expiredBooking.id,
          providerOrderId: "order_late_payment_100",
          amount: 3000.0,
          method: "RAZORPAY",
          status: "CREATED",
        },
      });
    });

    test("Scenario 27, 28 & 29: Late captured payment does NOT confirm expired booking & flags auto-refund", async () => {
      const payload = {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_late_captured_999",
              order_id: "order_late_payment_100",
              amount: 300000,
              currency: "INR",
              status: "captured",
            },
          },
        },
      };

      const rawPayloadStr = JSON.stringify(payload);
      const signature = computeWebhookSignature(rawPayloadStr);

      const res = await request
        .post("/webhooks/razorpay")
        .set("X-Razorpay-Signature", signature)
        .set("Content-Type", "application/json")
        .send(payload)
        .expect(200);

      assert.strictEqual(res.body.status, "ok");

      // Verify booking remains unconfirmed (PENDING hold expired)
      const bk = await prisma.booking.findUnique({ where: { id: expiredBooking.id } });
      assert.strictEqual(bk.status, "PENDING");
      assert.ok(bk.expiresAt < new Date());

      // Verify Refund record is automatically created for full amount
      const refunds = await prisma.refund.findMany({ where: { payment: { bookingId: expiredBooking.id } } });
      assert.strictEqual(refunds.length, 1);
      assert.strictEqual(Number(refunds[0].amount), 3000.0);
      assert.match(refunds[0].reason, /late payment/i);
    });
  });

  describe("Phase 11-13: Admin Refunds & Webhooks (Scenarios 30-37)", () => {
    let paidBooking;
    let paymentRecord;

    before(async () => {
      paidBooking = await prisma.booking.create({
        data: {
          bookingNumber: "BK-REF-001",
          userId: customer1.id,
          contactName: "Customer One",
          contactEmail: "b9.cust1@example.com",
          contactPhone: "+919876543210",
          checkInDate: new Date("2026-12-20"),
          checkOutDate: new Date("2026-12-22"),
          subtotal: 3000.0,
          totalAmount: 3000.0,
          status: "CONFIRMED",
          bookingRooms: {
            create: [{ roomId: room101.id, pricePerNight: 1500.0, adults: 2, children: 0 }],
          },
        },
      });

      paymentRecord = await prisma.payment.create({
        data: {
          bookingId: paidBooking.id,
          providerOrderId: "order_ref_test_555",
          providerPaymentId: "pay_ref_test_555",
          amount: 3000.0,
          method: "RAZORPAY",
          status: "SUCCESS",
        },
      });
    });

    test("Scenario 30 & 31: Admin processes partial refund", async () => {
      const res = await request
        .post(`/admin/bookings/${paidBooking.id}/refund`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          amount: 1000.0,
          reason: "Customer requested room downgrade",
        })
        .expect(200);

      assert.strictEqual(res.body.success, true);
      assert.strictEqual(Number(res.body.data.refund.amount), 1000.0);

      const bookingState = await prisma.booking.findUnique({ where: { id: paidBooking.id } });
      assert.strictEqual(bookingState.status, "CONFIRMED");
    });

    test("Scenario 33: Refund amount cannot exceed captured payment", async () => {
      const res = await request
        .post(`/admin/bookings/${paidBooking.id}/refund`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          amount: 3000.0, // Remaining balance is 2000.0
          reason: "Excess refund attempt",
        })
        .expect(400);

      assert.strictEqual(res.body.success, false);
      assert.match(res.body.error?.message || res.body.message || "", /exceeds/i);
    });

    test("Scenario 35 & 36: Refund processed webhook event updates refund status", async () => {
      const refunds = await prisma.refund.findMany({ where: { payment: { bookingId: paidBooking.id } } });
      const internalRefund = refunds[0];

      const payload = {
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_razorpay_9999",
              payment_id: paymentRecord.providerPaymentId,
              amount: 100000,
              currency: "INR",
              status: "processed",
              notes: {
                refundId: internalRefund.id,
              },
            },
          },
        },
      };

      const rawPayloadStr = JSON.stringify(payload);
      const signature = computeWebhookSignature(rawPayloadStr);

      const res = await request
        .post("/webhooks/razorpay")
        .set("X-Razorpay-Signature", signature)
        .set("Content-Type", "application/json")
        .send(payload)
        .expect(200);

      assert.strictEqual(res.body.status, "ok");

      const updatedRefund = await prisma.refund.findUnique({ where: { id: internalRefund.id } });
      assert.strictEqual(updatedRefund.status, "SUCCESS");
    });
  });

  describe("Phase 10: Payment Reconciliation (Scenario 39)", () => {
    test("Scenario 39: Admin triggers payment reconciliation for missing webhooks", async () => {
      const res = await request
        .post("/admin/payments/reconcile")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({})
        .expect(200);

      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.data.reconciled));
    });
  });
});

import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.NODE_ENV = process.env.NODE_ENV || "test";

const { config, validateConfig } = await import("../src/config/index.js");
const { prisma } = await import("../src/config/prisma.js");
const { razorpayClient } = await import("../src/modules/payment/payment.service.js");
const { cancellationRuleService } = await import("../src/modules/cancellationRule/cancellationRule.service.js");

const hmac = (secret, text) => crypto.createHmac("sha256", secret).update(text).digest("hex");

describe("H2: payments can never fail open in production", () => {
  const saved = {};
  const SAFE = { nodeEnv: "production" };

  before(() => {
    saved.nodeEnv = config.nodeEnv;
    saved.razorpay = { ...config.razorpay };
    saved.allowedOrigins = config.allowedOrigins;
    saved.googleClientId = config.googleClientId;
    saved.envNode = process.env.NODE_ENV;
  });

  after(() => {
    config.nodeEnv = saved.nodeEnv;
    Object.assign(config.razorpay, saved.razorpay);
    config.allowedOrigins = saved.allowedOrigins;
    config.googleClientId = saved.googleClientId;
    process.env.NODE_ENV = saved.envNode;
  });

  // Makes every OTHER production requirement pass, so each test isolates the payment-key rules
  function productionWith(razorpay) {
    config.nodeEnv = SAFE.nodeEnv;
    config.googleClientId = "google-client-id";
    config.allowedOrigins = ["https://example.vercel.app"];
    Object.assign(config.razorpay, razorpay);
  }

  test("1. Production refuses to start when Razorpay keys are missing", () => {
    productionWith({ keyId: "", keySecret: "", webhookSecret: "" });
    assert.throws(
      () => validateConfig(),
      (err) => /RAZORPAY_KEY_ID/.test(err.message) && /RAZORPAY_KEY_SECRET/.test(err.message) && /RAZORPAY_WEBHOOK_SECRET/.test(err.message)
    );
  });

  test("2. Production refuses placeholder values copied from .env.example", () => {
    productionWith({
      keyId: "rzp_test_your_key_id",
      keySecret: "your_razorpay_secret",
      webhookSecret: "your_razorpay_webhook_secret",
    });
    assert.throws(() => validateConfig(), /RAZORPAY/);

    productionWith({ keyId: "rzp_test_dummy_key_id", keySecret: "abc123secret", webhookSecret: "whsec_realvalue" });
    assert.throws(() => validateConfig(), /RAZORPAY_KEY_ID/);
  });

  test("3. Production starts when all three real values are present", () => {
    productionWith({ keyId: "rzp_live_AbCdEf123456", keySecret: "s3cr3tS3cr3tS3cr3t", webhookSecret: "whsec_9f8e7d6c5b" });
    assert.doesNotThrow(() => validateConfig());
  });

  test("4. Development and test are not affected by the new rule", () => {
    config.nodeEnv = "development";
    Object.assign(config.razorpay, { keyId: "", keySecret: "", webhookSecret: "" });
    assert.doesNotThrow(() => validateConfig());
  });

  test("5. Mock gateway mode is impossible in production, even with missing keys", () => {
    const keyId = razorpayClient.keyId;
    const keySecret = razorpayClient.keySecret;
    razorpayClient.keyId = "";
    razorpayClient.keySecret = "";
    try {
      process.env.NODE_ENV = "test";
      assert.equal(razorpayClient.isDummy(), true, "mock mode still works for tests/dev");
      process.env.NODE_ENV = "production";
      assert.equal(razorpayClient.isDummy(), false, "never mock in production");
    } finally {
      razorpayClient.keyId = keyId;
      razorpayClient.keySecret = keySecret;
      process.env.NODE_ENV = "test";
    }
  });

  test("6. A signature made with an EMPTY secret is never accepted (forgery)", () => {
    const original = razorpayClient.keySecret;
    razorpayClient.keySecret = "";
    try {
      const forged = hmac("", "order_x|pay_y"); // trivially computable by anyone
      assert.equal(
        razorpayClient.verifyCheckoutSignature({ razorpay_order_id: "order_x", razorpay_payment_id: "pay_y", razorpay_signature: forged }),
        false
      );
    } finally {
      razorpayClient.keySecret = original;
    }
  });

  test("7. With a real secret: a correct signature passes and a wrong one fails", () => {
    const original = razorpayClient.keySecret;
    razorpayClient.keySecret = "a-real-test-secret";
    try {
      const good = hmac("a-real-test-secret", "order_1|pay_1");
      assert.equal(
        razorpayClient.verifyCheckoutSignature({ razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: good }),
        true
      );
      assert.equal(
        razorpayClient.verifyCheckoutSignature({ razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: hmac("other", "order_1|pay_1") }),
        false
      );
    } finally {
      razorpayClient.keySecret = original;
    }
  });
});

describe("M2: refund calculator uses the same IST clock as real cancellations", () => {
  const TAG = `m2-${Date.now()}`;
  let lodge;

  before(async () => {
    lodge = await prisma.lodge.create({
      data: {
        name: TAG, description: "t", phone: "+910000000000", email: `${TAG}@example.com`,
        addressLine: "1 Test Rd", city: "T", state: "TS", country: "India", pincode: "000000",
        checkInTime: "14:00", checkOutTime: "11:00",
      },
    });
    await prisma.cancellationRule.createMany({
      data: [
        { lodgeId: lodge.id, minHoursBeforeCheckIn: 48, refundPercentage: "90.00" },
        { lodgeId: lodge.id, minHoursBeforeCheckIn: 24, refundPercentage: "50.00" },
      ],
    });
  });

  after(async () => {
    await prisma.cancellationRule.deleteMany({ where: { lodgeId: lodge.id } });
    await prisma.lodge.deleteMany({ where: { id: lodge.id } });
    await prisma.$disconnect();
  });

  // Check-in 2026-12-10 14:00 IST == 2026-12-10T08:30:00Z
  test("1. Exactly 48h before 14:00 IST lands in the 48h tier (90%)", async () => {
    const r = await cancellationRuleService.evaluateCancellationRule(lodge.id, "2026-12-10", "2026-12-08T08:30:00.000Z");
    assert.equal(Number(r.refundPercentage), 90);
    assert.equal(r.checkInTime, "2026-12-10T08:30:00.000Z", "14:00 IST, not 14:00 UTC");
  });

  test("2. One minute later it drops to the 24h tier (50%)", async () => {
    const r = await cancellationRuleService.evaluateCancellationRule(lodge.id, "2026-12-10", "2026-12-08T08:31:00.000Z");
    assert.equal(Number(r.refundPercentage), 50);
  });

  test("3. The old UTC reading would have wrongly kept 90% five hours later; now it does not", async () => {
    // 2026-12-08 13:30 UTC is only 43 hours before 14:00 IST. UTC-based maths saw 48.5h and gave 90%.
    const r = await cancellationRuleService.evaluateCancellationRule(lodge.id, "2026-12-10", "2026-12-08T13:30:00.000Z");
    assert.equal(Number(r.refundPercentage), 50);
  });

  test("4. A check-in sent as a timestamp uses its IST calendar date (frontend style)", async () => {
    // 2026-12-09T20:00:00Z is 2026-12-10 01:30 IST -> the stay starts on Dec 10 (IST), not Dec 9
    const r = await cancellationRuleService.evaluateCancellationRule(lodge.id, "2026-12-09T20:00:00.000Z", "2026-12-08T08:30:00.000Z");
    assert.equal(r.checkInTime, "2026-12-10T08:30:00.000Z");
    assert.equal(Number(r.refundPercentage), 90);
  });

  test("5. After check-in it is still 0% with AFTER_CHECK_IN", async () => {
    const r = await cancellationRuleService.evaluateCancellationRule(lodge.id, "2026-12-10", "2026-12-10T10:00:00.000Z");
    assert.equal(r.status, "AFTER_CHECK_IN");
    assert.equal(Number(r.refundPercentage), 0);
  });
});

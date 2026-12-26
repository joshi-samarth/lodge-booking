import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { bookingService } from "../src/modules/booking/booking.service.js";
import { razorpayClient } from "../src/modules/payment/payment.service.js";
import crypto from "node:crypto";
import { config } from "../src/config/index.js";

const request = supertest(app);

describe("B19 Admin Cancellation & Refund Workflow Verification", () => {
  let adminUser;
  let adminToken;
  let customer1;
  let customer1Token;
  let customer2;
  let customer2Token;
  let lodge;
  let roomType;
  let room1;
  let room2;

  before(async () => {
    const hash = await argon2.hash("Password123!");

    // Clean up any existing test records for these emails
    await prisma.user.deleteMany({
      where: { email: { in: ["b19.admin@example.com", "b19.cust1@example.com", "b19.cust2@example.com"] } },
    });

    adminUser = await prisma.user.create({
      data: {
        name: "B19 Admin",
        email: "b19.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customer1 = await prisma.user.create({
      data: {
        name: "B19 Customer 1",
        email: "b19.cust1@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer1Token = generateAccessToken({ sub: customer1.id, role: customer1.role });

    customer2 = await prisma.user.create({
      data: {
        name: "B19 Customer 2",
        email: "b19.cust2@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customer2Token = generateAccessToken({ sub: customer2.id, role: customer2.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "B19 Heritage Inn",
        description: "Boutique test lodge for refund verification",
        phone: "+919876543999",
        email: "heritage@lodge.com",
        addressLine: "456 Palace Road",
        city: "Jaipur",
        state: "Rajasthan",
        country: "India",
        pincode: "302001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });

    // Create restrictive customer cancellation rules:
    // >= 48 hours -> 100%
    // >= 24 hours -> 50%
    // < 24 hours  -> 0%
    await prisma.cancellationRule.createMany({
      data: [
        { lodgeId: lodge.id, minHoursBeforeCheckIn: 48, refundPercentage: 100 },
        { lodgeId: lodge.id, minHoursBeforeCheckIn: 24, refundPercentage: 50 },
      ],
    });

    roomType = await prisma.roomType.create({
      data: {
        lodgeId: lodge.id,
        name: "Deluxe Suite B19",
        slug: `deluxe-suite-b19-${Date.now()}`,
      },
    });

    room1 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "1901",
        name: "Heritage Room 1901",
        floor: 1,
        pricePerNight: 5000,
        maxOccupancy: 3,
        maxAdults: 2,
        maxChildren: 1,
        status: "ACTIVE",
      },
    });

    room2 = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: "1902",
        name: "Heritage Room 1902",
        floor: 1,
        pricePerNight: 5000,
        maxOccupancy: 3,
        maxAdults: 2,
        maxChildren: 1,
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    await prisma.refund.deleteMany({ where: { payment: { booking: { contactEmail: "b19.cust1@example.com" } } } });
    await prisma.payment.deleteMany({ where: { booking: { contactEmail: "b19.cust1@example.com" } } });
    await prisma.bookingRoom.deleteMany({ where: { booking: { contactEmail: "b19.cust1@example.com" } } });
    await prisma.booking.deleteMany({ where: { contactEmail: "b19.cust1@example.com" } });

    await prisma.room.deleteMany({ where: { lodgeId: lodge.id } });
    await prisma.roomType.deleteMany({ where: { id: roomType.id } });
    await prisma.cancellationRule.deleteMany({ where: { lodgeId: lodge.id } });
    await prisma.lodge.deleteMany({ where: { id: lodge.id } });
    await prisma.user.deleteMany({ where: { email: { in: ["b19.admin@example.com", "b19.cust1@example.com", "b19.cust2@example.com"] } } });
    await prisma.$disconnect();
  });

  async function createConfirmedPaidBooking(checkIn, checkOut, targetRoom = room1) {
    const bookRes = await request
      .post("/bookings")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        checkIn,
        checkOut,
        roomIds: [targetRoom.id],
        guestCount: 2,
        contactName: "B19 Customer",
        contactEmail: "b19.cust1@example.com",
        contactPhone: "+919876543210",
      });

    assert.equal(bookRes.status, 201);
    const booking = bookRes.body.data;

    const orderRes = await request
      .post(`/bookings/${booking.id}/payment-order`)
      .set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(orderRes.status, 201);

    const providerOrderId = orderRes.body.data.razorpayOrderId;
    const providerPaymentId = `pay_test_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const secret = config.razorpay?.keySecret || "rzp_test_secret_12345";
    const signature = crypto
      .createHmac("sha256", secret)
      .update(`${providerOrderId}|${providerPaymentId}`)
      .digest("hex");

    const verifyRes = await request
      .post("/payments/verify")
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({
        razorpay_order_id: providerOrderId,
        razorpay_payment_id: providerPaymentId,
        razorpay_signature: signature,
      });
    assert.equal(verifyRes.status, 200);

    return booking;
  }

  // ── 1. Admin Preview ignores restrictive policy ───────────────────────────
  test("1. Admin Cancellation Preview: Entitles 100% full refund even within customer 0% cutoff", async () => {
    // Check-in tomorrow (within 24 hours -> customer gets 0%)
    const tomorrow = new Date(Date.now() + 12 * 60 * 60 * 1000);
    const checkIn = tomorrow.toISOString().split("T")[0];
    const dayAfter = new Date(Date.now() + 36 * 60 * 60 * 1000);
    const checkOut = dayAfter.toISOString().split("T")[0];

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room1);

    // Customer preview gets 0% refund
    const custPrev = await request
      .get(`/bookings/${booking.id}/cancellation-preview`)
      .set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(custPrev.status, 200);
    assert.equal(custPrev.body.data.refundPercentage, 0);
    assert.equal(custPrev.body.data.estimatedRefundAmount, 0);

    // Admin preview gets 100% FULL REFUND entitlement
    const adminPrev = await request
      .get(`/bookings/${booking.id}/cancellation-preview`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminPrev.status, 200);
    assert.equal(adminPrev.body.data.refundPercentage, 100);
    assert.equal(adminPrev.body.data.refundEntitlement, "FULL_REFUND");
    assert.equal(adminPrev.body.data.cancellationActor, "ADMIN");
    assert.equal(adminPrev.body.data.estimatedRefundAmount, 5000);
  });

  // ── 2. Admin Cancellation creates pending unfulfilled obligation ────────────
  test("2. Admin Cancellation: Cancels booking and creates unfulfilled PENDING refund without automatic Razorpay dispatch", async () => {
    const tomorrow = new Date(Date.now() + 12 * 60 * 60 * 1000);
    const checkIn = tomorrow.toISOString().split("T")[0];
    const dayAfter = new Date(Date.now() + 36 * 60 * 60 * 1000);
    const checkOut = dayAfter.toISOString().split("T")[0];

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room2);

    // Admin cancels booking
    const cancelRes = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Lodge maintenance emergency" });

    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.status, "CANCELLED");
    assert.equal(cancelRes.body.data.cancellationActor, "ADMIN");
    assert.equal(cancelRes.body.data.refundPercentage, 100);
    assert.equal(cancelRes.body.data.estimatedRefundAmount, 5000);

    // Verify refund in database: Status is PENDING with NO providerRefundId (awaiting admin explicit initiation)
    const refund = await prisma.refund.findFirst({
      where: { payment: { bookingId: booking.id } },
    });
    assert.ok(refund);
    assert.equal(refund.status, "PENDING");
    assert.equal(refund.providerRefundId, null);
    assert.equal(Number(refund.amount), 5000);

    assert.equal(refund.requiresApproval, true);
    for (const lookupOnly of [true, false]) {
      const check = await request.post("/admin/payments/reconcile")
        .set("Authorization", `Bearer ${adminToken}`).send({ bookingId: booking.id, lookupOnly });
      assert.equal(check.status, 200);
      const held = await prisma.refund.findUnique({ where: { id: refund.id } });
      assert.equal(held.providerRefundId, null);
      assert.equal(held.approvedAt, null);
      assert.equal(held.status, "PENDING");
    }
    const detail = await request.get(`/bookings/${booking.id}`).set("Authorization", `Bearer ${customer1Token}`);
    assert.equal(detail.body.data.refundStatus, "AWAITING_APPROVAL");

    // Now Admin explicitly initiates the full refund via POST /admin/bookings/:bookingId/refund
    const refundRes = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Lodge maintenance emergency" });

    assert.equal(refundRes.status, 200);
    assert.equal(refundRes.body.data.refund.status, "SUCCESS");
    assert.ok(refundRes.body.data.refund.providerRefundId);

    // Verify refund in DB is now SUCCESS with providerRefundId
    const updatedRefund = await prisma.refund.findUnique({
      where: { id: refund.id },
    });
    assert.equal(updatedRefund.status, "SUCCESS");
    assert.ok(updatedRefund.providerRefundId);
  });

  // ── 3. Tampering rejected: Admin cannot override calculated refund amount ───
  test("3. Admin Tampering Rejected: Providing arbitrary refundAmount different from backend is rejected with 400", async () => {
    const checkIn = "2029-08-01";
    const checkOut = "2029-08-02";

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room1);

    // Admin attempts to cancel with tampered amount
    const cancelTamper = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Tampered cancellation", amount: 9999 });
    assert.equal(cancelTamper.status, 400);

    // Admin cancels normally
    await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Normal cancellation" });

    // Admin attempts to process refund with tampered amount
    const refundTamper = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amount: 2000, reason: "Tampered refund amount" });
    assert.equal(refundTamper.status, 400);
  });

  // ── 4. Customer Tampering Rejected: Customer cannot tamper cancellation amount
  test("4. Customer Tampering Rejected: Customer sending modified amount in body is rejected with 400", async () => {
    const checkIn = "2029-09-01";
    const checkOut = "2029-09-02";

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room2);

    const cancelTamper = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ amount: 9999, reason: "Customer tamper" });

    assert.equal(cancelTamper.status, 400);
  });

  // ── 5. Zero-Refund Customer Cancellation: No Razorpay call or false pending refund
  test("5. Zero-Refund Customer Cancellation: Within 0% cutoff, records cancellation with 0 refund and creates no refund record", async () => {
    const tomorrow = new Date(Date.now() + 10 * 60 * 60 * 1000);
    const checkIn = tomorrow.toISOString().split("T")[0];
    const dayAfter = new Date(Date.now() + 34 * 60 * 60 * 1000);
    const checkOut = dayAfter.toISOString().split("T")[0];

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room2);

    const cancelRes = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: "Emergency cancellation" });

    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.refundPercentage, 0);
    assert.equal(cancelRes.body.data.estimatedRefundAmount, 0);

    // Check that NO refund record was created
    const refunds = await prisma.refund.findMany({
      where: { payment: { bookingId: booking.id } },
    });
    assert.equal(refunds.length, 0);
    const denied = await request.post('/admin/bookings/' + booking.id + '/refund')
      .set('Authorization', 'Bearer ' + adminToken).send({ reason: 'Ordinary refund' });
    assert.equal(denied.status, 400);
  });

  test("Policy retry pays only the failed half and never automatically refunds the balance", async () => {
    const booking = await createConfirmedPaidBooking('2031-06-01', '2031-06-03', room2);
    const payment = await prisma.payment.findFirstOrThrow({ where: { bookingId: booking.id, status: 'SUCCESS' } });
    await prisma.booking.update({ where: { id: booking.id }, data: {
      status: 'CANCELLED', cancelledAt: new Date(),
      cancellationPolicySnapshot: { cancellationActor: 'CUSTOMER', refundAmount: 2500, reservedBeforeCancellation: 0 },
    } });
    await prisma.refund.create({ data: { paymentId: payment.id, amount: 2500, refundPercentage: 50, status: 'FAILED' } });
    const submit = body => request.post('/admin/bookings/' + booking.id + '/refund')
      .set('Authorization', 'Bearer ' + adminToken).send(body);
    assert.equal((await submit({ amount: 5000 })).status, 400);
    const retry = await submit({ reason: 'Retry failed cancellation' });
    assert.equal(retry.status, 200);
    assert.equal(Number(retry.body.data.refund.amount), 2500);
    assert.equal((await submit({})).status, 400);
    assert.equal((await submit({ discretionary: true, amount: 2500 })).status, 400);
    const extra = await submit({ discretionary: true, amount: 300, reason: 'Service issue' });
    assert.equal(extra.status, 200);
    assert.equal(Number(extra.body.data.refund.amount), 300);
  });

  // ── 6. Booking Ownership Verification ───────────────────────────────────────
  test("6. Booking Ownership: Customer cannot view preview or cancel another customer's booking", async () => {
    const checkIn = "2029-10-01";
    const checkOut = "2029-10-02";

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room2);

    // Customer 2 attempts to preview Customer 1's booking
    const prevRes = await request
      .get(`/bookings/${booking.id}/cancellation-preview`)
      .set("Authorization", `Bearer ${customer2Token}`);
    assert.equal(prevRes.status, 404);

    // Customer 2 attempts to cancel Customer 1's booking
    const cancelRes = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customer2Token}`)
      .send({ reason: "Malicious cancellation attempt" });
    assert.equal(cancelRes.status, 404);
  });

  // ── 7. Admin-Only Endpoint Authorization ────────────────────────────────────
  test("7. Admin Authorization: Non-admin users cannot call POST /admin/bookings/:bookingId/refund", async () => {
    const checkIn = "2029-11-01";
    const checkOut = "2029-11-02";

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room1);

    const res = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${customer1Token}`)
      .send({ reason: "Customer attempting admin action" });

    assert.equal(res.status, 403);
  });

  // ── 8. Checked-in and Completed Stay Ordinary Refund Restrictions ──────────────
  test("8. Admin Restriction: Cannot initiate ordinary cancellation refund for CHECKED_IN or COMPLETED stays", async () => {
    const checkIn = "2029-12-01";
    const checkOut = "2029-12-02";

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room1);

    // Update stay status to CHECKED_IN
    await prisma.booking.update({
      where: { id: booking.id },
      data: { stayStatus: "CHECKED_IN" },
    });

    const checkedInRefundRes = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Ordinary refund attempt on checked-in stay" });

    assert.equal(checkedInRefundRes.status, 400);
    assert.match(checkedInRefundRes.body.message, /Cannot initiate ordinary cancellation refund/);

    // Update status to COMPLETED
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: "COMPLETED", stayStatus: "CHECKED_OUT" },
    });

    const completedRefundRes = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Ordinary refund attempt on completed stay" });

    assert.equal(completedRefundRes.status, 400);
    assert.match(completedRefundRes.body.message, /Cannot initiate ordinary cancellation refund/);
  });

  // ── 9. Legitimate Outstanding Refund Processing Preserved ────────────────────
  test("9. Rule 6 Preservation: Legitimate pre-existing pending refund remains processable", async () => {
    const checkIn = "2029-12-10";
    const checkOut = "2029-12-12";

    const booking = await createConfirmedPaidBooking(checkIn, checkOut, room1);

    // Admin cancels booking pre-stay, creating an unfulfilled PENDING refund record
    const cancelRes = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Pre-stay administrative cancellation" });
    assert.equal(cancelRes.status, 200);

    // Verify unfulfilled pending refund exists
    const pendingRefund = await prisma.refund.findFirst({
      where: { payment: { bookingId: booking.id }, status: "PENDING" },
    });
    assert.ok(pendingRefund);

    // Admin processes the legitimate pending refund obligation
    const processRes = await request
      .post(`/admin/bookings/${booking.id}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Fulfilling legitimate pending refund obligation" });

    assert.equal(processRes.status, 200);
    assert.equal(processRes.body.success, true);
  });
});

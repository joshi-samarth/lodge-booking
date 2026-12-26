import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import argon2 from "argon2";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { generateAccessToken } from "../src/utils/token.js";
import { getTodayDateString } from "../src/modules/availability/availability.schema.js";
import { WALK_IN_GUEST_EMAIL } from "../src/utils/roles.js";

const request = supertest(app);
const PASSWORD = "TestPass123!";

function addDays(ymd, days) {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

const today = getTodayDateString("Asia/Kolkata");

describe("Receptionist role & front-desk (walk-in) bookings", () => {
  let admin, adminToken;
  let receptionist, receptionistToken;
  let customer, customerToken;
  let lodge, roomType;
  const rooms = {};

  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  const walkIn = (overrides = {}) => ({
    checkIn: addDays(today, 20),
    checkOut: addDays(today, 22),
    roomIds: [rooms.r201.id],
    guestCount: 2,
    guestName: "Ravi Kumar",
    guestPhone: "9876543210",
    paymentMode: "PAY_NOW",
    paymentMethod: "CASH",
    ...overrides,
  });

  before(async () => {
    await prisma.notificationOutbox.deleteMany();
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
    await prisma.session.deleteMany();
    await prisma.otpVerification.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await argon2.hash(PASSWORD);
    admin = await prisma.user.create({
      data: { name: "Admin", email: "fd_admin@example.com", passwordHash, role: "ADMIN", emailVerified: true },
    });
    receptionist = await prisma.user.create({
      data: { name: "Priya Desk", email: "fd_desk@example.com", passwordHash, role: "RECEPTIONIST", emailVerified: true },
    });
    customer = await prisma.user.create({
      data: { name: "Online Guest", email: "fd_guest@example.com", passwordHash, role: "CUSTOMER", emailVerified: true },
    });
    adminToken = generateAccessToken({ sub: admin.id, role: "ADMIN" });
    receptionistToken = generateAccessToken({ sub: receptionist.id, role: "RECEPTIONIST" });
    customerToken = generateAccessToken({ sub: customer.id, role: "CUSTOMER" });

    lodge = await prisma.lodge.create({
      data: {
        name: "Front Desk Lodge",
        description: "Test lodge",
        phone: "+919876543210",
        email: "lodge@example.com",
        addressLine: "1 Main Rd",
        city: "Pune",
        state: "MH",
        country: "India",
        pincode: "411001",
        checkInTime: "14:00",
        checkOutTime: "11:00",
        cancellationRules: { create: [{ minHoursBeforeCheckIn: 48, refundPercentage: 100 }] },
      },
    });
    roomType = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: "Standard", slug: "standard" } });
    for (const n of ["201", "202", "203", "204", "205", "206"]) {
      rooms[`r${n}`] = await prisma.room.create({
        data: {
          lodgeId: lodge.id,
          roomTypeId: roomType.id,
          roomNumber: n,
          name: `Room ${n}`,
          pricePerNight: 2000,
          maxAdults: 2,
          maxChildren: 1,
          maxOccupancy: 3,
          status: "ACTIVE",
        },
      });
    }
  });

  after(async () => {
    await prisma.$disconnect();
  });

  // ---------------------------------------------------------------- walk-in booking
  let paidWalkIn;
  test("receptionist books a walk-in and records a cash payment in one step", async () => {
    const res = await request.post("/front-desk/bookings").set(auth(receptionistToken)).send(walkIn());
    assert.equal(res.status, 201, JSON.stringify(res.body));
    paidWalkIn = res.body.data;
    assert.equal(paidWalkIn.status, "CONFIRMED");
    assert.equal(paidWalkIn.source, "WALK_IN");
    assert.equal(paidWalkIn.paymentState, "PAID");
    assert.equal(paidWalkIn.totalAmount, 4000);

    const db = await prisma.booking.findUnique({ where: { id: paidWalkIn.id }, include: { payments: true, user: true } });
    assert.equal(db.createdById, receptionist.id);
    assert.equal(db.expiresAt, null);
    assert.equal(db.payments.length, 1);
    assert.equal(db.payments[0].method, "CASH");
    assert.equal(db.payments[0].status, "SUCCESS");
    assert.equal(db.payments[0].collectedById, receptionist.id);
    // No email given: owned by the shared walk-in account, which can never sign in, and nobody is emailed
    assert.equal(db.user.email, WALK_IN_GUEST_EMAIL);
    assert.equal(db.user.isActive, false);
    const notes = await prisma.notificationOutbox.count({ where: { aggregateId: paidWalkIn.id } });
    assert.equal(notes, 0);
  });

  test("the same rooms and dates cannot be booked twice (desk vs desk)", async () => {
    const res = await request.post("/front-desk/bookings").set(auth(adminToken)).send(walkIn());
    assert.equal(res.status, 409);
  });

  test("UPI / card payments require a transaction reference", async () => {
    const res = await request
      .post("/front-desk/bookings")
      .set(auth(receptionistToken))
      .send(walkIn({ roomIds: [rooms.r202.id], paymentMethod: "UPI" }));
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.some((e) => e.field === "paymentReference"));
  });

  test("guest email links the booking to the guest's customer account (created if new) and queues emails", async () => {
    const res = await request
      .post("/front-desk/bookings")
      .set(auth(receptionistToken))
      .send(walkIn({ roomIds: [rooms.r202.id], guestEmail: "New.Walkin@Example.com", paymentMethod: "UPI", paymentReference: "UPI-123456" }));
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const guest = await prisma.user.findUnique({ where: { email: "new.walkin@example.com" } });
    assert.ok(guest);
    assert.equal(guest.role, "CUSTOMER");
    assert.equal(guest.passwordHash, null);
    const booking = await prisma.booking.findUnique({ where: { id: res.body.data.id } });
    assert.equal(booking.userId, guest.id);
    const notes = await prisma.notificationOutbox.count({ where: { aggregateId: booking.id, eventType: "BOOKING_CONFIRMED" } });
    assert.equal(notes, 1);
  });

  test("the guest can claim the desk-created account by registering with the same email", async () => {
    const res = await request
      .post("/auth/register")
      .send({ name: "New Walkin", email: "new.walkin@example.com", password: "Claimed123!" });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const guest = await prisma.user.findUnique({ where: { email: "new.walkin@example.com" } });
    assert.ok(guest.passwordHash);
    assert.equal(await prisma.booking.count({ where: { userId: guest.id } }), 1);
  });

  test("a staff email is never used as a guest account", async () => {
    const res = await request
      .post("/front-desk/bookings")
      .set(auth(receptionistToken))
      .send(walkIn({ roomIds: [rooms.r203.id], guestEmail: "fd_admin@example.com" }));
    assert.equal(res.status, 400);
  });

  test("customers cannot use the front desk", async () => {
    const res = await request.post("/front-desk/bookings").set(auth(customerToken)).send(walkIn({ roomIds: [rooms.r203.id] }));
    assert.equal(res.status, 403);
  });

  // ---------------------------------------------------------------- pay later + stay operations
  let payLater;
  test("pay-later walk-in: check-in allowed, check-out blocked until paid, then paid exactly once", async () => {
    const created = await request
      .post("/front-desk/bookings")
      .set(auth(receptionistToken))
      .send(walkIn({ checkIn: today, checkOut: addDays(today, 1), roomIds: [rooms.r204.id], paymentMode: "PAY_LATER", paymentMethod: undefined }));
    assert.equal(created.status, 201, JSON.stringify(created.body));
    payLater = created.body.data;
    assert.equal(payLater.paymentState, "PAY_AT_DESK");

    const details = await request.get(`/bookings/${payLater.id}`).set(auth(receptionistToken));
    assert.equal(details.status, 200);
    assert.equal(details.body.data.paymentState, "PAY_AT_DESK");
    assert.equal(details.body.data.createdByName, "Priya Desk");

    const checkIn = await request.post(`/admin/bookings/${payLater.id}/check-in`).set(auth(receptionistToken)).send({});
    assert.equal(checkIn.status, 200, JSON.stringify(checkIn.body));

    const blocked = await request.post(`/admin/bookings/${payLater.id}/check-out`).set(auth(receptionistToken)).send({});
    assert.equal(blocked.status, 400);
    assert.match(blocked.body.message, /Payment has not been collected/);

    const wrongAmount = await request
      .post(`/front-desk/bookings/${payLater.id}/payments`)
      .set(auth(receptionistToken))
      .send({ method: "CASH", amount: 1500 });
    assert.equal(wrongAmount.status, 400);

    const paid = await request
      .post(`/front-desk/bookings/${payLater.id}/payments`)
      .set(auth(receptionistToken))
      .send({ method: "CARD", amount: 2000, referenceNumber: "SLIP-889" });
    assert.equal(paid.status, 201, JSON.stringify(paid.body));

    const again = await request
      .post(`/front-desk/bookings/${payLater.id}/payments`)
      .set(auth(receptionistToken))
      .send({ method: "CASH", amount: 2000 });
    assert.equal(again.status, 409);

    const checkOut = await request.post(`/admin/bookings/${payLater.id}/check-out`).set(auth(receptionistToken)).send({});
    assert.equal(checkOut.status, 200, JSON.stringify(checkOut.body));
  });

  test("desk payments cannot be recorded against online bookings", async () => {
    const online = await prisma.booking.create({
      data: {
        bookingNumber: "BK-FD-ONLINE-1",
        userId: customer.id,
        contactName: "Online Guest",
        contactPhone: "9876543210",
        contactEmail: "fd_guest@example.com",
        checkInDate: new Date(`${addDays(today, 30)}T00:00:00.000Z`),
        checkOutDate: new Date(`${addDays(today, 31)}T00:00:00.000Z`),
        status: "CONFIRMED",
        subtotal: 2000,
        totalAmount: 2000,
        bookingRooms: { create: [{ roomId: rooms.r205.id, pricePerNight: 2000, adults: 1, children: 0 }] },
      },
    });
    const res = await request
      .post(`/front-desk/bookings/${online.id}/payments`)
      .set(auth(receptionistToken))
      .send({ method: "CASH", amount: 2000 });
    assert.equal(res.status, 400);

    // ...and a receptionist cannot cancel an online booking
    const cancel = await request.post(`/bookings/${online.id}/cancel`).set(auth(receptionistToken)).send({ reason: "test" });
    assert.equal(cancel.status, 403);
    const still = await prisma.booking.findUnique({ where: { id: online.id } });
    assert.equal(still.status, "CONFIRMED");
  });

  // ---------------------------------------------------------------- cancellation & refunds
  test("receptionist cancels a paid walk-in: policy refund is recorded but NOT paid out by the receptionist", async () => {
    const res = await request.post(`/bookings/${paidWalkIn.id}/cancel`).set(auth(receptionistToken)).send({ reason: "Guest changed plans" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.cancellationActor, "RECEPTIONIST");
    assert.equal(res.body.data.refundAmount, 4000); // 48h+ before check-in -> 100% per lodge policy

    const refunds = await prisma.refund.findMany({ where: { payment: { bookingId: paidWalkIn.id } } });
    assert.equal(refunds.length, 1);
    assert.equal(refunds[0].status, "PENDING");
    assert.equal(refunds[0].providerRefundId, null);

    // Receptionists cannot settle refunds
    const denied = await request.post(`/admin/bookings/${paidWalkIn.id}/refund`).set(auth(receptionistToken)).send({});
    assert.equal(denied.status, 403);
  });

  test("admin settles the offline (cash) refund by hand, without Razorpay", async () => {
    const queue = () => request.get('/bookings/admin').query({ filter: 'manualPayouts' }).set(auth(adminToken));
    const before = await request.get('/bookings/' + paidWalkIn.id).set(auth(adminToken));
    assert.equal(before.body.data.refundStatus, 'AWAITING_PAYOUT');
    assert.equal(before.body.data.refundableAmount, 4000);
    assert.ok((await queue()).body.data.some(row => row.id === paidWalkIn.id));
    const missing = await request.post('/admin/bookings/' + paidWalkIn.id + '/refund').set(auth(adminToken)).send({ reason: 'Cash' });
    assert.equal(missing.status, 400);
    const res = await request.post('/admin/bookings/' + paidWalkIn.id + '/refund').set(auth(adminToken))
      .send({ reason: 'Cash returned at desk', payoutReference: 'Receipt 121' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.settlement, "MANUAL");
    assert.equal(res.body.data.status, "SUCCESS");
    const refund = await prisma.refund.findUnique({ where: { id: res.body.data.refundId } });
    assert.equal(refund.processedById, admin.id);
    assert.equal(refund.payoutReference, 'Receipt 121');
    assert.ok(!(await queue()).body.data.some(row => row.id === paidWalkIn.id));
    assert.ok(refund.completedAt);
  });

  test("an unpaid walk-in can be voided by the receptionist with no refund", async () => {
    const created = await request
      .post("/front-desk/bookings")
      .set(auth(receptionistToken))
      .send(walkIn({ roomIds: [rooms.r206.id], paymentMode: "PAY_LATER", paymentMethod: undefined }));
    assert.equal(created.status, 201);
    const res = await request.post(`/bookings/${created.body.data.id}/cancel`).set(auth(receptionistToken)).send({ reason: "Typo" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.refundAmount, 0);
  });

  // ---------------------------------------------------------------- what a receptionist can and cannot reach
  test("receptionist can read bookings, filter walk-ins and print confirmations", async () => {
    const list = await request.get("/admin/bookings?source=WALK_IN").set(auth(receptionistToken));
    assert.equal(list.status, 200);
    assert.ok(list.body.data.length >= 1);
    assert.ok(list.body.data.every((b) => b.source === "WALK_IN"));

    const pdf = await request.get(`/bookings/${payLater.id}/confirmation-pdf`).set(auth(receptionistToken));
    // checked-out stays are COMPLETED, so the confirmation PDF is refused for state (not for permission)
    assert.notEqual(pdf.status, 403);
    assert.notEqual(pdf.status, 404);
  });

  test("receptionist is denied every admin-only and online-checkout endpoint", async () => {
    const denied = [
      request.post("/bookings").set(auth(receptionistToken)).send({}),
      request.post(`/bookings/${paidWalkIn.id}/payment-order`).set(auth(receptionistToken)),
      request.post("/payments/verify").set(auth(receptionistToken)).send({}),
      request.post("/admin/payments/reconcile").set(auth(receptionistToken)).send({}),
      request.get("/admin/analytics/overview").set(auth(receptionistToken)),
      request.get("/admin/analytics/export?type=bookings").set(auth(receptionistToken)),
      request.post("/lodges").set(auth(receptionistToken)).send({}),
      request.patch(`/lodges/${lodge.id}`).set(auth(receptionistToken)).send({}),
      request.patch(`/rooms/${rooms.r201.id}`).set(auth(receptionistToken)).send({ pricePerNight: 1 }),
      request.patch(`/rooms/${rooms.r201.id}/status`).set(auth(receptionistToken)).send({ status: "INACTIVE" }),
      request.post(`/rooms/${rooms.r201.id}/blocks`).set(auth(receptionistToken)).send({}),
      request.post(`/lodges/${lodge.id}/cancellation-rules`).set(auth(receptionistToken)).send({}),
      request.post("/amenities").set(auth(receptionistToken)).send({ name: "x" }),
      request.get("/admin/reviews").set(auth(receptionistToken)),
      request.get("/admin/notifications/health").set(auth(receptionistToken)),
      request.get("/admin/staff").set(auth(receptionistToken)),
      request.post("/admin/staff").set(auth(receptionistToken)).send({}),
    ];
    const results = await Promise.all(denied);
    results.forEach((r, i) => assert.equal(r.status, 403, `request #${i} (${r.req.method} ${r.req.path}) returned ${r.status}`));
  });

  // ---------------------------------------------------------------- staff management
  test("admin creates a receptionist who can sign in; deactivation cuts access immediately", async () => {
    const created = await request
      .post("/admin/staff")
      .set(auth(adminToken))
      .send({ name: "Night Desk", email: "night.desk@example.com", phone: "9123456780", password: "NightDesk123" });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.data.role, "RECEPTIONIST");

    const dupe = await request
      .post("/admin/staff")
      .set(auth(adminToken))
      .send({ name: "Dupe", email: "fd_guest@example.com", password: "Whatever123" });
    assert.equal(dupe.status, 409);

    const login = await request.post("/auth/login").send({ email: "night.desk@example.com", password: "NightDesk123" });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    assert.equal(login.body.data.user.role, "RECEPTIONIST");
    const token = login.body.data.accessToken;

    const ok = await request.get("/admin/bookings").set(auth(token));
    assert.equal(ok.status, 200);

    const list = await request.get("/admin/staff").set(auth(adminToken));
    assert.equal(list.status, 200);
    assert.ok(list.body.data.some((m) => m.email === "night.desk@example.com"));
    assert.ok(list.body.data.every((m) => m.role === "RECEPTIONIST"));

    const off = await request.patch(`/admin/staff/${created.body.data.id}`).set(auth(adminToken)).send({ isActive: false });
    assert.equal(off.status, 200);

    const afterOff = await request.get("/admin/bookings").set(auth(token));
    assert.equal(afterOff.status, 401);
    const relogin = await request.post("/auth/login").send({ email: "night.desk@example.com", password: "NightDesk123" });
    assert.equal(relogin.status, 403);
    const revoked = await prisma.session.count({ where: { userId: created.body.data.id, revokedAt: null } });
    assert.equal(revoked, 0);

    await request.patch(`/admin/staff/${created.body.data.id}`).set(auth(adminToken)).send({ isActive: true });
    const reset = await request
      .post(`/admin/staff/${created.body.data.id}/reset-password`)
      .set(auth(adminToken))
      .send({ newPassword: "NewNight456" });
    assert.equal(reset.status, 200);
    const newLogin = await request.post("/auth/login").send({ email: "night.desk@example.com", password: "NewNight456" });
    assert.equal(newLogin.status, 200);
  });

  test("admin can remove an unused receptionist, but one with booking history is kept (deactivate instead)", async () => {
    const created = await request
      .post("/admin/staff")
      .set(auth(adminToken))
      .send({ name: "Temp Desk", email: "temp.desk@example.com", password: "TempDesk123" });
    assert.equal(created.status, 201);

    const removed = await request.delete(`/admin/staff/${created.body.data.id}`).set(auth(adminToken));
    assert.equal(removed.status, 200, JSON.stringify(removed.body));
    assert.equal(await prisma.user.count({ where: { id: created.body.data.id } }), 0);

    // Priya created walk-ins and collected payments in the tests above
    const kept = await request.delete(`/admin/staff/${receptionist.id}`).set(auth(adminToken));
    assert.equal(kept.status, 409);
    assert.equal(await prisma.user.count({ where: { id: receptionist.id } }), 1);

    const byDesk = await request.delete(`/admin/staff/${receptionist.id}`).set(auth(receptionistToken));
    assert.equal(byDesk.status, 403);

    const editName = await request.patch(`/admin/staff/${receptionist.id}`).set(auth(adminToken)).send({ name: "Priya D." });
    assert.equal(editName.status, 200);
    assert.equal(editName.body.data.name, "Priya D.");
  });

  test("the staff API cannot touch admin or customer accounts", async () => {
    const res = await request.patch(`/admin/staff/${admin.id}`).set(auth(adminToken)).send({ isActive: false });
    assert.equal(res.status, 404);
    const res2 = await request.post(`/admin/staff/${customer.id}/reset-password`).set(auth(adminToken)).send({ newPassword: "Hijack1234" });
    assert.equal(res2.status, 404);
  });
});

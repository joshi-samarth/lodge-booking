import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { getTodayDateString } from "../src/modules/availability/availability.schema.js";

function getNextDayString(dateStr) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
}

const request = supertest(app);

describe("Day 4 — Backend B1: Guest Check-in, Check-out & Stay Management Test Suite", () => {
  let adminUser;
  let adminToken;
  let customer;
  let customerToken;
  let lodge;
  let roomType;
  let room101;
  let room102;

  before(async () => {
    // Clean database tables in order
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
    await prisma.session.deleteMany();
    await prisma.otpVerification.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await argon2.hash("TestPass123!");

    adminUser = await prisma.user.create({
      data: {
        name: "Lodge Admin",
        email: "stay_admin@example.com",
        passwordHash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customer = await prisma.user.create({
      data: {
        name: "Guest Customer",
        email: "stay_guest@example.com",
        passwordHash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customer.id, role: customer.role });

    lodge = await prisma.lodge.create({
      data: {
        name: "Sanctuary Stay Lodge",
        description: "Comfortable lodge stay property",
        phone: "+919876543210",
        email: "stay@sanctuary.com",
        addressLine: "123 Hill Station Rd",
        city: "Munnar",
        state: "Kerala",
        country: "India",
        pincode: "685612",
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
        roomNumber: "101",
        name: "Deluxe Room 101",
        pricePerNight: 3500,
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
        roomNumber: "102",
        name: "Deluxe Room 102",
        pricePerNight: 3500,
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });
  });

  after(async () => {
    await prisma.$disconnect();
  });

  test("1. Valid confirmed booking check-in succeeds", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-01",
        userId: customer.id,
        contactName: "John Guest",
        contactPhone: "9876543210",
        contactEmail: "john@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.stayStatus, "CHECKED_IN");
    assert.ok(res.body.data.checkedInAt);
  });

  test("2. Pending-payment booking check-in rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-PENDING",
        userId: customer.id,
        contactName: "Pending Guest",
        contactPhone: "9876543210",
        contactEmail: "pending@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "PENDING",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /Payment confirmation is required/i);
  });

  test("3. Cancelled booking check-in rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-CANCELLED",
        userId: customer.id,
        contactName: "Cancelled Guest",
        contactPhone: "9876543210",
        contactEmail: "cancelled@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CANCELLED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /cancelled booking/i);
  });

  test("4. Expired booking check-in rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-EXPIRED",
        userId: customer.id,
        contactName: "Expired Guest",
        contactPhone: "9876543210",
        contactEmail: "expired@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "PENDING",
        expiresAt: new Date(Date.now() - 60000),
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
  });

  test("5. Unauthorized customer check-in rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-UNAUTH",
        userId: customer.id,
        contactName: "Guest",
        contactPhone: "9876543210",
        contactEmail: "guest@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${customerToken}`);

    assert.equal(res.status, 403);
  });

  test("6. Already checked-in booking check-in rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-DOUBLEIN",
        userId: customer.id,
        contactName: "Double Guest",
        contactPhone: "9876543210",
        contactEmail: "double@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "CHECKED_IN",
        checkedInAt: new Date(),
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [
            {
              roomId: room101.id,
              pricePerNight: 3500,
              adults: 2,
              children: 0,
              stayStatus: "CHECKED_IN",
              checkedInAt: new Date(),
            },
          ],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /already checked in/i);
  });

  test("7. Valid checkout succeeds and transitions booking to COMPLETED", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-OUT1",
        userId: customer.id,
        contactName: "Checkout Guest",
        contactPhone: "9876543210",
        contactEmail: "out@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "CHECKED_IN",
        checkedInAt: new Date(),
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [
            {
              roomId: room101.id,
              pricePerNight: 3500,
              adults: 2,
              children: 0,
              stayStatus: "CHECKED_IN",
              checkedInAt: new Date(),
            },
          ],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-out`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.stayStatus, "CHECKED_OUT");
    assert.equal(res.body.data.status, "COMPLETED");
  });

  test("8. Checkout without check-in rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-NOIN-OUT",
        userId: customer.id,
        contactName: "No-In Guest",
        contactPhone: "9876543210",
        contactEmail: "noin@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-out`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /not checked in/i);
  });

  test("9. Duplicate checkout request rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-DUP-OUT",
        userId: customer.id,
        contactName: "Dup Guest",
        contactPhone: "9876543210",
        contactEmail: "dup@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "COMPLETED",
        stayStatus: "CHECKED_OUT",
        checkedInAt: new Date(),
        checkedOutAt: new Date(),
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [
            {
              roomId: room101.id,
              pricePerNight: 3500,
              adults: 2,
              children: 0,
              stayStatus: "CHECKED_OUT",
              checkedOutAt: new Date(),
            },
          ],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-out`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /already checked out/i);
  });

  test("10. No-show after arrival date succeeds", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-NOSHOW",
        userId: customer.id,
        contactName: "No Show Guest",
        contactPhone: "9876543210",
        contactEmail: "noshow@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/no-show`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Guest flight cancelled" });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.stayStatus, "NO_SHOW");
    assert.equal(res.body.data.noShowReason, "Guest flight cancelled");
  });

  test("11. No-show before scheduled check-in date rejected", async () => {
    const futureCheckIn = "2028-05-10";
    const futureCheckOut = "2028-05-12";

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-EARLY-NOSHOW",
        userId: customer.id,
        contactName: "Future Guest",
        contactPhone: "9876543210",
        contactEmail: "future@example.com",
        checkInDate: new Date(`${futureCheckIn}T00:00:00.000Z`),
        checkOutDate: new Date(`${futureCheckOut}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 7000,
        totalAmount: 7000,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/no-show`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /before/i);
  });

  test("12. No-show after check-in rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-IN-NOSHOW",
        userId: customer.id,
        contactName: "In Guest",
        contactPhone: "9876543210",
        contactEmail: "inguest@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "CHECKED_IN",
        checkedInAt: new Date(),
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [
            {
              roomId: room101.id,
              pricePerNight: 3500,
              adults: 2,
              children: 0,
              stayStatus: "CHECKED_IN",
              checkedInAt: new Date(),
            },
          ],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/no-show`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /checked-in guest/i);
  });

  test("13. Check-in on NO_SHOW booking rejected", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-NOSHOW-IN",
        userId: customer.id,
        contactName: "No-Show In Guest",
        contactPhone: "9876543210",
        contactEmail: "noshowin@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NO_SHOW",
        noShowAt: new Date(),
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0, stayStatus: "NO_SHOW" }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /no-show/i);
  });

  test("14. Check-in and cancellation race / state conflict", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-RACE",
        userId: customer.id,
        contactName: "Race Guest",
        contactPhone: "9876543210",
        contactEmail: "race@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    // Perform check-in
    const checkInRes = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(checkInRes.status, 200);

    // Attempt cancellation after check-in -> should be rejected because check-in passed
    const cancelRes = await request
      .post(`/bookings/${booking.id}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`);

    assert.equal(cancelRes.status, 400);
  });

  test("15 & 16 & 17. Multi-room partial check-in, checkout, and booking completion", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-MULTI",
        userId: customer.id,
        contactName: "Multi Room Guest",
        contactPhone: "9876543210",
        contactEmail: "multi@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 7000,
        totalAmount: 7000,
        bookingRooms: {
          create: [
            { roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 },
            { roomId: room102.id, pricePerNight: 3500, adults: 2, children: 0 },
          ],
        },
      },
    });

    // 15: Partial check-in for room 101 only
    const checkInRes = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ roomIds: [room101.id] });

    assert.equal(checkInRes.status, 200);

    const details1 = await request
      .get(`/bookings/${booking.id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(details1.body.data.stayStatus, "CHECKED_IN");
    const room101Data = details1.body.data.rooms.find((r) => r.id === room101.id);
    const room102Data = details1.body.data.rooms.find((r) => r.id === room102.id);

    assert.equal(room101Data.stayStatus, "CHECKED_IN");
    assert.equal(room102Data.stayStatus, "NOT_CHECKED_IN");

    // 16: Check in room 102 as well
    await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ roomIds: [room102.id] });

    // Checkout room 101 only
    const checkOut101Res = await request
      .post(`/admin/bookings/${booking.id}/check-out`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ roomIds: [room101.id] });

    assert.equal(checkOut101Res.status, 200);

    const details2 = await request
      .get(`/bookings/${booking.id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    // Booking remains CONFIRMED because room 102 is still CHECKED_IN
    assert.equal(details2.body.data.status, "CONFIRMED");

    // 17: Checkout room 102 -> booking status transitions to COMPLETED
    const checkOut102Res = await request
      .post(`/admin/bookings/${booking.id}/check-out`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ roomIds: [room102.id] });

    assert.equal(checkOut102Res.status, 200);
    assert.equal(checkOut102Res.body.data.status, "COMPLETED");
    assert.equal(checkOut102Res.body.data.stayStatus, "CHECKED_OUT");
  });

  test("18. Early checkout does not alter original booking dates or price snapshots", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-EARLYOUT",
        userId: customer.id,
        contactName: "Early Out Guest",
        contactPhone: "9876543210",
        contactEmail: "earlyout@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "CHECKED_IN",
        checkedInAt: new Date(),
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [
            {
              roomId: room101.id,
              pricePerNight: 3500,
              adults: 2,
              children: 0,
              stayStatus: "CHECKED_IN",
              checkedInAt: new Date(),
            },
          ],
        },
      },
    });

    await request
      .post(`/admin/bookings/${booking.id}/check-out`)
      .set("Authorization", `Bearer ${adminToken}`);

    const updated = await prisma.booking.findUnique({
      where: { id: booking.id },
      include: { bookingRooms: true },
    });

    assert.equal(updated.checkInDate.toISOString().split("T")[0], today);
    assert.equal(updated.checkOutDate.toISOString().split("T")[0], nextDay);
    assert.equal(Number(updated.totalAmount), 3500);
    assert.equal(Number(updated.bookingRooms[0].pricePerNight), 3500);
  });

  test("19. Maintenance block prevents check-in on blocked room", async () => {
    const today = getTodayDateString("Asia/Kolkata");
    const nextDay = getNextDayString(today);

    // Create room block for room 101
    const block = await prisma.roomBlock.create({
      data: {
        roomId: room101.id,
        startDate: new Date(Date.now() - 3600000),
        endDate: new Date(Date.now() + 86400000),
        reason: "Plumbing repair",
      },
    });

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-TEST-STAY-MAINT",
        userId: customer.id,
        contactName: "Maint Guest",
        contactPhone: "9876543210",
        contactEmail: "maint@example.com",
        checkInDate: new Date(`${today}T00:00:00.000Z`),
        checkOutDate: new Date(`${nextDay}T00:00:00.000Z`),
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        subtotal: 3500,
        totalAmount: 3500,
        bookingRooms: {
          create: [{ roomId: room101.id, pricePerNight: 3500, adults: 2, children: 0 }],
        },
      },
    });

    const res = await request
      .post(`/admin/bookings/${booking.id}/check-in`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /maintenance block/i);

    // Clean up room block
    await prisma.roomBlock.delete({ where: { id: block.id } });
  });

  test("20. Admin operational read filters GET /bookings/admin", async () => {
    const res = await request
      .get("/bookings/admin?filter=currentlyCheckedIn")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data));
  });
});

import "./helpers/safeTestDb.js"; // refuses to run unless the database is a test database
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import argon2 from "argon2";
import { generateAccessToken } from "../src/utils/token.js";
import { cancellationRuleService } from "../src/modules/cancellationRule/cancellationRule.service.js";

const request = supertest(app);

describe("B4 Module Integration Tests — Room Blocks & Cancellation Rules", () => {
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;
  let lodgeId;
  let roomId;
  let createdBlockId1;
  let createdBlockId2;
  let createdRuleId2;

  before(async () => {
    // Fast DB cleanup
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
      where: {
        email: { in: ["b4.admin@example.com", "b4.customer@example.com"] },
      },
    });

    const hash = await argon2.hash("Password123");

    adminUser = await prisma.user.create({
      data: {
        name: "B4 Admin",
        email: "b4.admin@example.com",
        passwordHash: hash,
        role: "ADMIN",
        emailVerified: true,
      },
    });
    adminToken = generateAccessToken({ sub: adminUser.id, role: adminUser.role });

    customerUser = await prisma.user.create({
      data: {
        name: "B4 Customer",
        email: "b4.customer@example.com",
        passwordHash: hash,
        role: "CUSTOMER",
        emailVerified: true,
      },
    });
    customerToken = generateAccessToken({ sub: customerUser.id, role: customerUser.role });

    const lodge = await prisma.lodge.create({
      data: {
        name: "B4 Pine View Lodge",
        description: "Cozy lodge for B4 testing.",
        phone: "+15551112222",
        email: "b4pine@lodge.com",
        addressLine: "101 Pine Way",
        city: "Kasauli",
        state: "Himachal Pradesh",
        country: "India",
        pincode: "173204",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });
    lodgeId = lodge.id;

    const roomType = await prisma.roomType.create({
      data: {
        lodgeId,
        name: "Standard Pine Room",
        slug: "standard-pine-room",
      },
    });

    const room = await prisma.room.create({
      data: {
        lodgeId,
        roomTypeId: roomType.id,
        roomNumber: "401",
        name: "Room 401",
        pricePerNight: "150.00",
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        status: "ACTIVE",
      },
    });
    roomId = room.id;
  });

  after(async () => {
    await prisma.review.deleteMany();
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
      where: {
        email: { in: ["b4.admin@example.com", "b4.customer@example.com"] },
      },
    });
  });

  // ----------------------------------------------------
  // ROOMBLOCK TESTS
  // ----------------------------------------------------

  test("1. CUSTOMER cannot create room block (RBAC 403)", async () => {
    const res = await request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        startDate: "2026-10-10T00:00:00.000Z",
        endDate: "2026-10-12T00:00:00.000Z",
        reason: "Customer block attempt",
      });

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  test("2. Invalid dates or end date <= start date rejected (400)", async () => {
    // End date equals start date
    const res1 = await request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: "2026-10-10T00:00:00.000Z",
        endDate: "2026-10-10T00:00:00.000Z",
      });

    assert.equal(res1.status, 400);

    // End date before start date
    const res2 = await request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: "2026-10-12T00:00:00.000Z",
        endDate: "2026-10-10T00:00:00.000Z",
      });

    assert.equal(res2.status, 400);
  });

  test("3. ADMIN creates initial RoomBlock successfully", async () => {
    const res = await request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: "2026-10-10T00:00:00.000Z",
        endDate: "2026-10-12T00:00:00.000Z",
        reason: "Scheduled plumbing maintenance",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.roomId, roomId);
    assert.equal(res.body.data.reason, "Scheduled plumbing maintenance");

    createdBlockId1 = res.body.data.id;

    // Verify Room.status remains ACTIVE
    const roomCheck = await prisma.room.findUnique({ where: { id: roomId } });
    assert.equal(roomCheck.status, "ACTIVE");
  });

  test("4. Overlapping RoomBlock is rejected (409 Conflict)", async () => {
    // Oct 11 -> Oct 13 overlaps with Oct 10 -> Oct 12
    const res = await request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: "2026-10-11T00:00:00.000Z",
        endDate: "2026-10-13T00:00:00.000Z",
        reason: "Overlapping block attempt",
      });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /overlap/i);
  });

  test("5. Adjacent RoomBlock is allowed (Oct 12 -> Oct 14)", async () => {
    const res = await request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: "2026-10-12T00:00:00.000Z",
        endDate: "2026-10-14T00:00:00.000Z",
        reason: "Adjacent painting window",
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);

    createdBlockId2 = res.body.data.id;
  });

  test("6. ADMIN updates RoomBlock (excluding current block during overlap check)", async () => {
    const res = await request
      .patch(`/room-blocks/${createdBlockId1}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        reason: "Updated plumbing maintenance reason",
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.reason, "Updated plumbing maintenance reason");
  });

  test("7. Conflicting confirmed booking prevents block creation (409 Conflict)", async () => {
    // Create a confirmed booking for Oct 20 to Oct 25
    const booking = await prisma.booking.create({
      data: {
        bookingNumber: "BK-B4-CONF-001",
        userId: customerUser.id,
        contactName: "B4 Customer",
        contactPhone: "+15551112222",
        contactEmail: "b4.customer@example.com",
        checkInDate: new Date("2026-10-20T00:00:00.000Z"),
        checkOutDate: new Date("2026-10-25T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: "750.00",
        totalAmount: "750.00",
      },
    });

    await prisma.bookingRoom.create({
      data: {
        bookingId: booking.id,
        roomId,
        pricePerNight: "150.00",
        adults: 2,
        children: 0,
      },
    });

    // Attempt block for Oct 22 to Oct 24
    const res = await request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: "2026-10-22T00:00:00.000Z",
        endDate: "2026-10-24T00:00:00.000Z",
        reason: "Conflicting block attempt",
      });

    assert.equal(res.status, 409);
    assert.match(res.body.message, /confirmed booking exists/i);

    // Clean up booking
    await prisma.bookingRoom.deleteMany({ where: { bookingId: booking.id } });
    await prisma.booking.delete({ where: { id: booking.id } });
  });

  test("8. Concurrent overlapping block requests serialize via row lock", async () => {
    const promise1 = request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: "2026-11-10T00:00:00.000Z",
        endDate: "2026-11-15T00:00:00.000Z",
        reason: "Concurrent block request 1",
      });

    const promise2 = request
      .post(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        startDate: "2026-11-12T00:00:00.000Z",
        endDate: "2026-11-18T00:00:00.000Z",
        reason: "Concurrent block request 2",
      });

    const [res1, res2] = await Promise.all([promise1, promise2]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [201, 409]); // Exactly one 201 success and one 409 conflict!

    // Cleanup created concurrent block
    await prisma.roomBlock.deleteMany({ where: { roomId, startDate: { gte: new Date("2026-11-01") } } });
  });

  test("9. ADMIN lists and deletes room blocks", async () => {
    const resList = await request
      .get(`/rooms/${roomId}/blocks`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(resList.status, 200);
    assert.ok(Array.isArray(resList.body.data));
    assert.equal(resList.body.data.length, 2);

    const resDelete = await request
      .delete(`/room-blocks/${createdBlockId2}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(resDelete.status, 200);
    assert.equal(resDelete.body.success, true);
  });

  // ----------------------------------------------------
  // CANCELLATION RULES TESTS
  // ----------------------------------------------------

  test("10. CUSTOMER cannot create cancellation rule (RBAC 403)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        minHoursBeforeCheckIn: 48,
        refundPercentage: 50,
      });

    assert.equal(res.status, 403);
  });

  test("11. Invalid threshold or refund percentage rejected (400)", async () => {
    // Negative threshold
    const res1 = await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        minHoursBeforeCheckIn: -10,
        refundPercentage: 50,
      });
    assert.equal(res1.status, 400);

    // Refund percentage > 100
    const res2 = await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        minHoursBeforeCheckIn: 24,
        refundPercentage: 150,
      });
    assert.equal(res2.status, 400);
  });

  test("12. ADMIN creates cancellation rules (168h -> 100%, 72h -> 75%, 24h -> 50%, 0h -> 0%)", async () => {
    const r1 = await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ minHoursBeforeCheckIn: 168, refundPercentage: 100 });
    assert.equal(r1.status, 201);

    const r2 = await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ minHoursBeforeCheckIn: 72, refundPercentage: 75 });
    assert.equal(r2.status, 201);
    createdRuleId2 = r2.body.data.id;

    await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ minHoursBeforeCheckIn: 24, refundPercentage: 50 });

    await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ minHoursBeforeCheckIn: 0, refundPercentage: 0 });
  });

  test("13. Duplicate minHoursBeforeCheckIn threshold rejected (400)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        minHoursBeforeCheckIn: 72, // duplicate
        refundPercentage: 80,
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /already exists/i);
  });

  test("14. Public lists cancellation rules sorted by minHoursBeforeCheckIn DESC", async () => {
    const res = await request.get(`/lodges/${lodgeId}/cancellation-rules`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.length, 4);
    assert.equal(res.body.data[0].minHoursBeforeCheckIn, 168);
    assert.equal(res.body.data[1].minHoursBeforeCheckIn, 72);
    assert.equal(res.body.data[2].minHoursBeforeCheckIn, 24);
    assert.equal(res.body.data[3].minHoursBeforeCheckIn, 0);
  });

  test("15. ADMIN updates and deletes cancellation rules", async () => {
    const resUpdate = await request
      .patch(`/cancellation-rules/${createdRuleId2}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ refundPercentage: 80 });

    assert.equal(resUpdate.status, 200);
    assert.equal(Number(resUpdate.body.data.refundPercentage), 80);

    // Delete createdRuleId2 and recreate 72h rule for evaluation tests
    const resDelete = await request
      .delete(`/cancellation-rules/${createdRuleId2}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(resDelete.status, 200);

    const resRecreate = await request
      .post(`/lodges/${lodgeId}/cancellation-rules`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ minHoursBeforeCheckIn: 72, refundPercentage: 75 });
    assert.equal(resRecreate.status, 201);
  });

  test("16. Rule evaluation selects greatest threshold <= remaining hours", async () => {
    // Target check-in: 2026-11-10 at 14:00 IST (lodge checkInTime is 14:00 in the lodge's Asia/Kolkata timezone) = 08:30 UTC
    const checkInDate = "2026-11-10";

    // Case A: Exact 168 hours before check-in (2026-11-03 at 14:00 IST) -> 100%
    const cancelTimeA = "2026-11-03T08:30:00.000Z";
    const evalA = await cancellationRuleService.evaluateCancellationRule(lodgeId, checkInDate, cancelTimeA);
    assert.equal(Number(evalA.refundPercentage), 100);
    assert.equal(evalA.applicableRule.minHoursBeforeCheckIn, 168);

    // Case B: 100 hours before check-in (2026-11-06 at 10:00 IST) -> matches 72h threshold (75%)
    const cancelTimeB = "2026-11-06T04:30:00.000Z";
    const evalB = await cancellationRuleService.evaluateCancellationRule(lodgeId, checkInDate, cancelTimeB);
    assert.equal(Number(evalB.refundPercentage), 75);
    assert.equal(evalB.applicableRule.minHoursBeforeCheckIn, 72);

    // Case C: 30 hours before check-in -> matches 24h threshold (50%)
    const cancelTimeC = "2026-11-09T02:30:00.000Z"; // 2026-11-09 08:00 IST
    const evalC = await cancellationRuleService.evaluateCancellationRule(lodgeId, checkInDate, cancelTimeC);
    assert.equal(Number(evalC.refundPercentage), 50);
    assert.equal(evalC.applicableRule.minHoursBeforeCheckIn, 24);

    // Case D: 5 hours before check-in -> matches 0h threshold (0%)
    const cancelTimeD = "2026-11-10T03:30:00.000Z"; // 2026-11-10 09:00 IST
    const evalD = await cancellationRuleService.evaluateCancellationRule(lodgeId, checkInDate, cancelTimeD);
    assert.equal(Number(evalD.refundPercentage), 0);
    assert.equal(evalD.applicableRule.minHoursBeforeCheckIn, 0);

    // Case E: Cancellation occurs AFTER check-in time (e.g. 2026-11-10 at 16:00 IST) -> 0% refund, status AFTER_CHECK_IN
    const cancelTimeE = "2026-11-10T10:30:00.000Z";
    const evalE = await cancellationRuleService.evaluateCancellationRule(lodgeId, checkInDate, cancelTimeE);
    assert.equal(Number(evalE.refundPercentage), 0);
    assert.equal(evalE.status, "AFTER_CHECK_IN");
  });

  test("17. Preview endpoint provides policy evaluation result (ADMIN)", async () => {
    const res = await request
      .post(`/lodges/${lodgeId}/cancellation-rules/preview`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        checkInDate: "2026-11-10",
        cancellationTime: "2026-11-06T10:00:00.000Z",
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(Number(res.body.data.refundPercentage), 75);
  });

  test("18. Existing B1, B2, B3 endpoints remain fully functional", async () => {
    const resLodges = await request.get("/lodges");
    assert.equal(resLodges.status, 200);

    const resRooms = await request.get("/rooms");
    assert.equal(resRooms.status, 200);

    const resAmenities = await request.get("/amenities");
    assert.equal(resAmenities.status, 200);

    const resImages = await request.get(`/lodges/${lodgeId}/images`);
    assert.equal(resImages.status, 200);
  });
});

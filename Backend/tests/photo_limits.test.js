import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";

// Never upload to the real Cloudinary account from tests (checked at call time inside uploadToCloudinary)
process.env.MOCK_CLOUDINARY = "true";

const { default: app } = await import("../src/app.js");
const { prisma } = await import("../src/config/prisma.js");
const { generateAccessToken } = await import("../src/utils/token.js");

const request = supertest(app);

// Minimal valid PNG (passes the magic-number check)
const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

const TAG = `photo-limits-${Date.now()}`;

describe("Photo limits: lodge allows 8, room allows 5", () => {
  let admin;
  let token;
  let roomType;
  const lodgeIds = [];
  const roomIds = [];

  async function makeLodge(suffix) {
    const lodge = await prisma.lodge.create({
      data: {
        name: `${TAG}-${suffix}`,
        description: "Photo limit test lodge",
        phone: "+910000000000",
        email: `${TAG}-${suffix}@example.com`,
        addressLine: "1 Test Road",
        city: "Testville",
        state: "TS",
        country: "India",
        pincode: "000000",
        checkInTime: "14:00",
        checkOutTime: "11:00",
      },
    });
    lodgeIds.push(lodge.id);
    return lodge;
  }

  async function makeRoom(lodge, number) {
    roomType ||= await prisma.roomType.create({
      data: { lodgeId: lodge.id, name: `${TAG}-type`, slug: `${TAG}-type` },
    });
    const room = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: roomType.id,
        roomNumber: number,
        name: `Test room ${number}`,
        pricePerNight: 1000,
        maxAdults: 2,
        maxChildren: 0,
        maxOccupancy: 2,
      },
    });
    roomIds.push(room.id);
    return room;
  }

  // Seeds N existing images directly (no upload) to reach a given starting count
  async function seedImages(owner, count) {
    for (let i = 0; i < count; i++) {
      await prisma.image.create({
        data: {
          ...owner,
          url: `https://res.cloudinary.com/demo/image/upload/${TAG}_${Math.random().toString(36).slice(2)}.jpg`,
          publicId: `${TAG}_${Math.random().toString(36).slice(2)}`,
          isPrimary: i === 0,
          sortOrder: i,
        },
      });
    }
  }

  function upload(path, count) {
    let req = request.post(path).set("Authorization", `Bearer ${token}`);
    for (let i = 0; i < count; i++) req = req.attach("images", PNG, `photo-${i + 1}.png`);
    return req;
  }

  before(async () => {
    admin = await prisma.user.create({
      data: {
        name: "Photo Limits Admin",
        email: `${TAG}@example.com`,
        passwordHash: "not-used",
        role: "ADMIN",
        emailVerified: true,
      },
    });
    token = generateAccessToken({ sub: admin.id, role: "ADMIN" });
  });

  after(async () => {
    await prisma.image.deleteMany({ where: { OR: [{ lodgeId: { in: lodgeIds } }, { roomId: { in: roomIds } }] } });
    await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
    await prisma.roomType.deleteMany({ where: { lodgeId: { in: lodgeIds } } });
    await prisma.lodge.deleteMany({ where: { id: { in: lodgeIds } } });
    await prisma.user.deleteMany({ where: { id: admin.id } });
    await prisma.$disconnect();
  });

  test("1. Lodge: 8 photos in a single upload are accepted", async () => {
    const lodge = await makeLodge("eight");
    const res = await upload(`/lodges/${lodge.id}/images`, 8);

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(await prisma.image.count({ where: { lodgeId: lodge.id } }), 8);
    assert.equal(await prisma.image.count({ where: { lodgeId: lodge.id, isPrimary: true } }), 1, "exactly one cover photo");
  });

  test("2. Lodge: a 9th photo is rejected when 8 already exist", async () => {
    const lodge = await makeLodge("nine-after-eight");
    await seedImages({ lodgeId: lodge.id }, 8);

    const res = await upload(`/lodges/${lodge.id}/images`, 1);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /maximum of 8 images/i);
    assert.equal(await prisma.image.count({ where: { lodgeId: lodge.id } }), 8, "nothing extra was saved");
  });

  test("3. Lodge: 9 files in one request are rejected", async () => {
    const lodge = await makeLodge("nine-at-once");
    const res = await upload(`/lodges/${lodge.id}/images`, 9);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /maximum of 8 images/i);
    assert.equal(await prisma.image.count({ where: { lodgeId: lodge.id } }), 0);
  });

  test("4. Lodge: 6 existing + 3 new (9 total) is rejected, 6 existing + 2 new (8 total) is accepted", async () => {
    const lodge = await makeLodge("six-plus");
    await seedImages({ lodgeId: lodge.id }, 6);

    const tooMany = await upload(`/lodges/${lodge.id}/images`, 3);
    assert.equal(tooMany.status, 400);
    assert.equal(await prisma.image.count({ where: { lodgeId: lodge.id } }), 6);

    const ok = await upload(`/lodges/${lodge.id}/images`, 2);
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(await prisma.image.count({ where: { lodgeId: lodge.id } }), 8);
  });

  test("5. Room: 5 photos are accepted", async () => {
    const lodge = await makeLodge("room-five");
    const room = await makeRoom(lodge, "R5");

    const res = await upload(`/rooms/${room.id}/images`, 5);

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(await prisma.image.count({ where: { roomId: room.id } }), 5);
  });

  test("6. Room: a 6th photo is still rejected (rooms stay at 5)", async () => {
    const lodge = await makeLodge("room-six");
    const room = await makeRoom(lodge, "R6");
    await seedImages({ roomId: room.id }, 5);

    const res = await upload(`/rooms/${room.id}/images`, 1);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /maximum of 5 images/i);
    assert.equal(await prisma.image.count({ where: { roomId: room.id } }), 5);
  });

  test("7. Room: 6 files in one request are rejected (rooms stay at 5)", async () => {
    const lodge = await makeLodge("room-six-at-once");
    const room = await makeRoom(lodge, "R7");

    const res = await upload(`/rooms/${room.id}/images`, 6);

    assert.equal(res.status, 400);
    assert.match(res.body.message, /maximum of 5 images/i);
    assert.equal(await prisma.image.count({ where: { roomId: room.id } }), 0);
  });
});

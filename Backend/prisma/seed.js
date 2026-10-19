import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../src/config/prisma.js";

// ── helpers ──────────────────────────────────────────────────────────────────
function daysFromNow(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(0, 0, 0, 0);
  return d;
}

async function main() {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging") {
    console.error("CRITICAL ERROR: Destructive database seeding is strictly prohibited in production and staging environments.");
    process.exit(1);
  }

  // Safety check: Prevent accidental wipe of customer bookings & payments
  const isDestructiveAllowed = process.env.ALLOW_DESTRUCTIVE_SEED === "true" || process.env.NODE_ENV === "test";
  if (!isDestructiveAllowed) {
    const existingBookings = await prisma.booking.count();
    if (existingBookings > 0) {
      console.warn(`SAFETY GUARD: Database contains ${existingBookings} existing bookings. Destructive cleanup aborted to prevent accidental data loss.`);
      console.warn("To re-run destructive seed in an isolated development environment, set ALLOW_DESTRUCTIVE_SEED=true.");
      return;
    }
  }

  console.log("Starting comprehensive seed for Lodge Booking System...\n");

  // ============================================================
  // 0. CLEANUP (Idempotent seed)
  // ============================================================
  console.log("Cleaning previous seed data...");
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
  await prisma.amenity.deleteMany();
  await prisma.user.deleteMany();

  // ============================================================
  // 1. USERS
  // ============================================================
  console.log("Seeding users...");
  const adminHash    = await argon2.hash("AdminPassword123!");
  const customerHash = await argon2.hash("CustomerPass123!");

  const admin = await prisma.user.create({
    data: {
      name: "System Admin",
      email: "admin@lodgebooking.com",
      phone: "+919876543210",
      passwordHash: adminHash,
      role: "ADMIN",
      emailVerified: true,
    },
  });

  const john = await prisma.user.create({
    data: {
      name: "John Doe",
      email: "john.doe@example.com",
      phone: "+919876500001",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const sarah = await prisma.user.create({
    data: {
      name: "Sarah Smith",
      email: "sarah.smith@example.com",
      phone: "+919876500002",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const raj = await prisma.user.create({
    data: {
      name: "Raj Patel",
      email: "raj.patel@example.com",
      phone: "+919876500003",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const priya = await prisma.user.create({
    data: {
      name: "Priya Mehta",
      email: "priya.mehta@example.com",
      phone: "+919876500004",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  console.log("   Admin:     admin@lodgebooking.com / AdminPassword123!");
  console.log("   Customer1: john.doe@example.com  / CustomerPass123!");
  console.log("   Customer2: sarah.smith@example.com / CustomerPass123!");
  console.log("   Customer3: raj.patel@example.com / CustomerPass123!");
  console.log("   Customer4: priya.mehta@example.com / CustomerPass123!\n");

  // ============================================================
  // 2. LODGE
  // ============================================================
  console.log("Seeding lodge...");
  const lodge = await prisma.lodge.create({
    data: {
      id: "lodge_primary_seed_001",
      name: "Green Valley Sanctuary Lodge",
      description:
        "Nestled in the lush tea gardens of Munnar, Green Valley Sanctuary Lodge offers 15 tranquil rooms, panoramic mountain views, luxury amenities, and eco-friendly hospitality.",
      phone: "+914865230011",
      email: "stay@greenvalleylodge.com",
      addressLine: "12 Hill Station Road, Pothamedu",
      city: "Munnar",
      state: "Kerala",
      country: "India",
      pincode: "685612",
      latitude: "10.088900",
      longitude: "77.059700",
      googleMapsUrl: "https://maps.google.com/?q=10.088900,77.059700",
      checkInTime: "14:00",
      checkOutTime: "11:00",
      houseRules:
        "1. Quiet hours: 10 PM – 6 AM.\n2. Smoking in designated outdoor balconies only.\n3. Valid government photo ID required at check-in.\n4. Pets allowed in cottage units with prior notice.",
    },
  });
  console.log(`   Lodge: "${lodge.name}" in ${lodge.city}, ${lodge.state}\n`);

  // ============================================================
  // 3. AMENITIES
  // ============================================================
  console.log("Seeding amenities...");
  const amenityDefs = [
    { name: "Free High-Speed Wi-Fi",     icon: "wifi" },
    { name: "Swimming Pool",              icon: "waves" },
    { name: "Mountain View Balcony",      icon: "mountain" },
    { name: "24/7 Power Backup",          icon: "zap" },
    { name: "Complimentary Breakfast",    icon: "coffee" },
    { name: "Electric Kettle & Tea Maker",icon: "coffee" },
    { name: "Air Conditioning",           icon: "wind" },
    { name: "Room Service",               icon: "bell" },
    { name: "Free On-Site Parking",       icon: "car" },
    { name: "Spa & Wellness Center",      icon: "sparkles" },
    { name: "Flat-Screen TV",             icon: "tv" },
    { name: "In-Room Safe",               icon: "lock" },
  ];

  const amenities = [];
  for (const a of amenityDefs) {
    const am = await prisma.amenity.create({ data: { name: a.name, icon: a.icon } });
    amenities.push(am);
    await prisma.lodgeAmenity.create({ data: { lodgeId: lodge.id, amenityId: am.id } });
  }
  console.log(`   ${amenities.length} amenities seeded & linked to lodge.\n`);

  // ============================================================
  // 4. ROOM TYPES
  // ============================================================
  console.log("Seeding room types...");
  const typeDeluxe  = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: "Deluxe Mountain View Suite", slug: "deluxe-mountain-view-suite" } });
  const typeCottage = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: "Heritage Wooden Cottage",    slug: "heritage-wooden-cottage" } });
  const typeTwin    = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: "Executive Twin Room",        slug: "executive-twin-room" } });
  console.log("   Room types: Deluxe Suite, Heritage Cottage, Executive Twin\n");

  // ============================================================
  // 5. ROOMS (15 physical rooms)
  // ============================================================
  console.log("Seeding 15 physical rooms...");
  const roomDefs = [
    // Deluxe Suites — Floor 1
    { number: "101", type: typeDeluxe,  price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE",      bed: "1 King Bed" },
    { number: "102", type: typeDeluxe,  price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE",      bed: "1 King Bed" },
    { number: "103", type: typeDeluxe,  price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE",      bed: "1 King Bed" },
    { number: "104", type: typeDeluxe,  price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE",      bed: "1 King Bed" },
    { number: "105", type: typeDeluxe,  price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "MAINTENANCE", bed: "1 King Bed" },
    // Heritage Cottages — Floor 2
    { number: "201", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE",      bed: "2 King Beds" },
    { number: "202", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE",      bed: "2 King Beds" },
    { number: "203", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE",      bed: "2 King Beds" },
    { number: "204", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE",      bed: "2 King Beds" },
    { number: "205", type: typeCottage, price: 5200, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE",      bed: "2 King Beds + Jacuzzi" },
    // Executive Twin — Floor 3
    { number: "301", type: typeTwin,    price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE",      bed: "2 Single Beds" },
    { number: "302", type: typeTwin,    price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE",      bed: "2 Single Beds" },
    { number: "303", type: typeTwin,    price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE",      bed: "2 Single Beds" },
    { number: "304", type: typeTwin,    price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE",      bed: "2 Single Beds" },
    { number: "305", type: typeTwin,    price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "INACTIVE",    bed: "2 Single Beds" },
  ];

  const rooms = {};
  for (const r of roomDefs) {
    const rm = await prisma.room.create({
      data: {
        lodgeId:         lodge.id,
        roomTypeId:      r.type.id,
        roomNumber:      r.number,
        name:            `${r.type.name} #${r.number}`,
        description:     `Room ${r.number} — ${r.bed}, private balcony with tea-estate views.`,
        pricePerNight:   r.price,
        maxAdults:       r.adults,
        maxChildren:     r.children,
        maxOccupancy:    r.occ,
        bedConfiguration: r.bed,
        floor:           r.floor,
        status:          r.status,
      },
    });
    rooms[r.number] = rm;

    // Attach amenities per room type
    const amenitySlice =
      r.type.id === typeDeluxe.id  ? amenities.slice(0, 8) :
      r.type.id === typeCottage.id ? amenities.slice(0, 10) :
                                      amenities.slice(0, 5);
    for (const am of amenitySlice) {
      await prisma.roomAmenity.create({ data: { roomId: rm.id, amenityId: am.id } });
    }
  }
  console.log(`   15 rooms seeded across 3 floors.\n`);

  // ============================================================
  // 6. CANCELLATION RULES
  // ============================================================
  console.log("Seeding cancellation rules...");
  await prisma.cancellationRule.createMany({
    data: [
      { lodgeId: lodge.id, minHoursBeforeCheckIn: 48, refundPercentage: "100.00" },
      { lodgeId: lodge.id, minHoursBeforeCheckIn: 24, refundPercentage: "50.00" },
      { lodgeId: lodge.id, minHoursBeforeCheckIn: 0,  refundPercentage: "0.00" },
    ],
  });
  console.log("   Rules: 48h+ = 100%, 24-48h = 50%, <24h = 0%\n");

  // ============================================================
  // 7. MAINTENANCE BLOCK (Room 105)
  // ============================================================
  console.log("Seeding maintenance block on Room 105...");
  await prisma.roomBlock.create({
    data: {
      roomId:    rooms["105"].id,
      startDate: daysFromNow(-5),
      endDate:   daysFromNow(5),
      reason:    "Scheduled AC Overhaul & Balcony Painting",
    },
  });
  console.log("   Block: Room 105 for 10 days around today.\n");

  // ============================================================
  // 8. SEED BOOKINGS — ALL STATUSES & STAY STATUSES
  // ============================================================
  console.log("Seeding bookings & payments...");

  // --- B1: CONFIRMED, NOT_CHECKED_IN (upcoming), PAID — John in Room 101 ---
  const b1CheckIn  = daysFromNow(3);
  const b1CheckOut = daysFromNow(5);
  const b1 = await prisma.booking.create({
    data: {
      bookingNumber:  "BK-SEED-0001",
      userId:         john.id,
      contactName:    "John Doe",
      contactPhone:   "+919876500001",
      contactEmail:   "john.doe@example.com",
      checkInDate:    b1CheckIn,
      checkOutDate:   b1CheckOut,
      status:         "CONFIRMED",
      stayStatus:     "NOT_CHECKED_IN",
      confirmedAt:    new Date(),
      subtotal:       7000,
      discountAmount: 0,
      totalAmount:    7000,
      specialRequest: "High-floor room preferred.",
      bookingRooms: {
        create: [{ roomId: rooms["101"].id, pricePerNight: 3500, adults: 2, children: 1 }],
      },
      payments: {
        create: [{
          amount:            7000,
          method:            "RAZORPAY",
          status:            "SUCCESS",
          providerOrderId:   "order_seed_b1_7000",
          providerPaymentId: "pay_seed_b1_7000",
          capturedAt:        new Date(),
        }],
      },
    },
  });
  console.log(`   B1: ${b1.bookingNumber} — CONFIRMED, check-in in 3 days (₹7,000)`);

  // --- B2: CONFIRMED, CHECKED_IN (currently staying) — Sarah in Room 201+202 ---
  const b2CheckIn  = daysFromNow(-1);
  const b2CheckOut = daysFromNow(2);
  const b2 = await prisma.booking.create({
    data: {
      bookingNumber:  "BK-SEED-0002",
      userId:         sarah.id,
      contactName:    "Sarah Smith",
      contactPhone:   "+919876500002",
      contactEmail:   "sarah.smith@example.com",
      checkInDate:    b2CheckIn,
      checkOutDate:   b2CheckOut,
      status:         "CONFIRMED",
      stayStatus:     "CHECKED_IN",
      confirmedAt:    daysFromNow(-5),
      checkedInAt:    daysFromNow(-1),
      checkedInById:  admin.id,
      subtotal:       15000,
      discountAmount: 0,
      totalAmount:    15000,
      specialRequest: "Honeymoon setup — flowers and candles in room.",
      bookingRooms: {
        create: [
          { roomId: rooms["201"].id, pricePerNight: 5000, adults: 2, children: 0, stayStatus: "CHECKED_IN", checkedInAt: daysFromNow(-1) },
          { roomId: rooms["202"].id, pricePerNight: 5000, adults: 2, children: 0, stayStatus: "CHECKED_IN", checkedInAt: daysFromNow(-1) },
        ],
      },
      payments: {
        create: [{
          amount:            15000,
          method:            "RAZORPAY",
          status:            "SUCCESS",
          providerOrderId:   "order_seed_b2_15000",
          providerPaymentId: "pay_seed_b2_15000",
          capturedAt:        daysFromNow(-5),
        }],
      },
    },
  });
  console.log(`   B2: ${b2.bookingNumber} — CONFIRMED+CHECKED_IN (₹15,000)`);

  // --- B3: COMPLETED (checked out), with a review — Raj in Room 301 ---
  const b3CheckIn  = daysFromNow(-10);
  const b3CheckOut = daysFromNow(-7);
  const b3 = await prisma.booking.create({
    data: {
      bookingNumber:  "BK-SEED-0003",
      userId:         raj.id,
      contactName:    "Raj Patel",
      contactPhone:   "+919876500003",
      contactEmail:   "raj.patel@example.com",
      checkInDate:    b3CheckIn,
      checkOutDate:   b3CheckOut,
      status:         "COMPLETED",
      stayStatus:     "CHECKED_OUT",
      confirmedAt:    daysFromNow(-15),
      checkedInAt:    daysFromNow(-10),
      checkedOutAt:   daysFromNow(-7),
      checkedInById:  admin.id,
      checkedOutById: admin.id,
      subtotal:       7500,
      discountAmount: 0,
      totalAmount:    7500,
      bookingRooms: {
        create: [{ roomId: rooms["301"].id, pricePerNight: 2500, adults: 2, children: 0, stayStatus: "CHECKED_OUT", checkedInAt: daysFromNow(-10), checkedOutAt: daysFromNow(-7) }],
      },
      payments: {
        create: [{
          amount:            7500,
          method:            "RAZORPAY",
          status:            "SUCCESS",
          providerOrderId:   "order_seed_b3_7500",
          providerPaymentId: "pay_seed_b3_7500",
          capturedAt:        daysFromNow(-15),
        }],
      },
    },
  });
  // Add review
  await prisma.review.create({
    data: {
      bookingId:   b3.id,
      userId:      raj.id,
      rating:      5,
      title:       "Exceptional stay!",
      comment:     "The mountain views were breathtaking. Staff were incredibly attentive and the complimentary breakfast was outstanding. Will definitely return.",
      isPublished: true,
    },
  });
  console.log(`   B3: ${b3.bookingNumber} — COMPLETED+REVIEWED (₹7,500)`);

  // --- B4: CANCELLED with full refund (>48h before check-in) — John ---
  const b4CheckIn  = daysFromNow(10);
  const b4CheckOut = daysFromNow(12);
  const b4 = await prisma.booking.create({
    data: {
      bookingNumber:       "BK-SEED-0004",
      userId:              john.id,
      contactName:         "John Doe",
      contactPhone:        "+919876500001",
      contactEmail:        "john.doe@example.com",
      checkInDate:         b4CheckIn,
      checkOutDate:        b4CheckOut,
      status:              "CANCELLED",
      confirmedAt:         daysFromNow(-3),
      cancelledAt:         new Date(),
      cancellationReason:  "Change of travel plans",
      cancellationPolicySnapshot: { refundPercentage: 100, hoursBeforeCheckIn: 240 },
      subtotal:            5000,
      discountAmount:      0,
      totalAmount:         5000,
      bookingRooms: {
        create: [{ roomId: rooms["302"].id, pricePerNight: 2500, adults: 2, children: 0 }],
      },
    },
  });
  const pay4 = await prisma.payment.create({
    data: {
      bookingId:         b4.id,
      amount:            5000,
      method:            "RAZORPAY",
      status:            "SUCCESS",
      providerOrderId:   "order_seed_b4_5000",
      providerPaymentId: "pay_seed_b4_5000",
      capturedAt:        daysFromNow(-3),
    },
  });
  await prisma.refund.create({
    data: {
      paymentId:        pay4.id,
      amount:           5000,
      refundPercentage: 100,
      status:           "SUCCESS",
      providerRefundId: "rfnd_seed_b4_5000",
      reason:           "Cancelled 240h before check-in — 100% refund",
      completedAt:      new Date(),
    },
  });
  console.log(`   B4: ${b4.bookingNumber} — CANCELLED + FULL REFUND (₹5,000)`);

  // --- B5: CANCELLED with partial refund (24-48h before check-in) — Sarah ---
  const b5CheckIn  = daysFromNow(1);
  const b5CheckOut = daysFromNow(4);
  const b5 = await prisma.booking.create({
    data: {
      bookingNumber:       "BK-SEED-0005",
      userId:              sarah.id,
      contactName:         "Sarah Smith",
      contactPhone:        "+919876500002",
      contactEmail:        "sarah.smith@example.com",
      checkInDate:         b5CheckIn,
      checkOutDate:        b5CheckOut,
      status:              "CANCELLED",
      confirmedAt:         daysFromNow(-7),
      cancelledAt:         new Date(),
      cancellationReason:  "Emergency — unable to travel",
      cancellationPolicySnapshot: { refundPercentage: 50, hoursBeforeCheckIn: 30 },
      subtotal:            10500,
      discountAmount:      0,
      totalAmount:         10500,
      bookingRooms: {
        create: [{ roomId: rooms["203"].id, pricePerNight: 5000, adults: 4, children: 2 }],
      },
    },
  });
  const pay5 = await prisma.payment.create({
    data: {
      bookingId:         b5.id,
      amount:            10500,
      method:            "RAZORPAY",
      status:            "SUCCESS",
      providerOrderId:   "order_seed_b5_10500",
      providerPaymentId: "pay_seed_b5_10500",
      capturedAt:        daysFromNow(-7),
    },
  });
  await prisma.refund.create({
    data: {
      paymentId:        pay5.id,
      amount:           5250,
      refundPercentage: 50,
      status:           "SUCCESS",
      providerRefundId: "rfnd_seed_b5_5250",
      reason:           "Cancelled 30h before check-in — 50% refund",
      completedAt:      new Date(),
    },
  });
  console.log(`   B5: ${b5.bookingNumber} — CANCELLED + 50% REFUND (₹5,250 of ₹10,500)`);

  // --- B6: PENDING HOLD (in payment window, expires in 10 min) — Priya ---
  const b6CheckIn  = daysFromNow(7);
  const b6CheckOut = daysFromNow(9);
  const b6 = await prisma.booking.create({
    data: {
      bookingNumber:  "BK-SEED-0006",
      userId:         priya.id,
      contactName:    "Priya Mehta",
      contactPhone:   "+919876500004",
      contactEmail:   "priya.mehta@example.com",
      checkInDate:    b6CheckIn,
      checkOutDate:   b6CheckOut,
      status:         "PENDING",
      expiresAt:      new Date(Date.now() + 10 * 60 * 1000),
      subtotal:       7000,
      discountAmount: 0,
      totalAmount:    7000,
      specialRequest: "Vegetarian meal preference.",
      bookingRooms: {
        create: [{ roomId: rooms["102"].id, pricePerNight: 3500, adults: 2, children: 0 }],
      },
    },
  });
  console.log(`   B6: ${b6.bookingNumber} — PENDING HOLD, expires in 10 min (₹7,000)`);

  // --- B7: PENDING HOLD (already expired — for expiry cleanup testing) — Raj ---
  const b7CheckIn  = daysFromNow(14);
  const b7CheckOut = daysFromNow(16);
  const b7 = await prisma.booking.create({
    data: {
      bookingNumber:  "BK-SEED-0007",
      userId:         raj.id,
      contactName:    "Raj Patel",
      contactPhone:   "+919876500003",
      contactEmail:   "raj.patel@example.com",
      checkInDate:    b7CheckIn,
      checkOutDate:   b7CheckOut,
      status:         "PENDING",
      expiresAt:      new Date(Date.now() - 5 * 60 * 1000), // expired 5 min ago
      subtotal:       5000,
      discountAmount: 0,
      totalAmount:    5000,
      bookingRooms: {
        create: [{ roomId: rooms["303"].id, pricePerNight: 2500, adults: 2, children: 0 }],
      },
    },
  });
  console.log(`   B7: ${b7.bookingNumber} — EXPIRED HOLD (for expiry-cleanup testing)`);

  // --- B8: COMPLETED, NO_SHOW — Priya in Room 304 ---
  const b8CheckIn  = daysFromNow(-5);
  const b8CheckOut = daysFromNow(-3);
  const b8 = await prisma.booking.create({
    data: {
      bookingNumber:  "BK-SEED-0008",
      userId:         priya.id,
      contactName:    "Priya Mehta",
      contactPhone:   "+919876500004",
      contactEmail:   "priya.mehta@example.com",
      checkInDate:    b8CheckIn,
      checkOutDate:   b8CheckOut,
      status:         "COMPLETED",
      stayStatus:     "NO_SHOW",
      confirmedAt:    daysFromNow(-10),
      noShowAt:       daysFromNow(-5),
      noShowReason:   "Guest did not arrive. No contact established.",
      noShowById:     admin.id,
      subtotal:       5000,
      discountAmount: 0,
      totalAmount:    5000,
      bookingRooms: {
        create: [{ roomId: rooms["304"].id, pricePerNight: 2500, adults: 2, children: 0, stayStatus: "NO_SHOW" }],
      },
      payments: {
        create: [{
          amount:            5000,
          method:            "RAZORPAY",
          status:            "SUCCESS",
          providerOrderId:   "order_seed_b8_5000",
          providerPaymentId: "pay_seed_b8_5000",
          capturedAt:        daysFromNow(-10),
        }],
      },
    },
  });
  console.log(`   B8: ${b8.bookingNumber} — COMPLETED + NO_SHOW (₹5,000 — no refund)`);

  // --- B9: CONFIRMED, multi-room — Raj in 103+301 (future) ---
  const b9CheckIn  = daysFromNow(20);
  const b9CheckOut = daysFromNow(25);
  const b9 = await prisma.booking.create({
    data: {
      bookingNumber:  "BK-SEED-0009",
      userId:         raj.id,
      contactName:    "Raj Patel",
      contactPhone:   "+919876500003",
      contactEmail:   "raj.patel@example.com",
      checkInDate:    b9CheckIn,
      checkOutDate:   b9CheckOut,
      status:         "CONFIRMED",
      stayStatus:     "NOT_CHECKED_IN",
      confirmedAt:    daysFromNow(-2),
      subtotal:       30000,
      discountAmount: 1000,
      totalAmount:    29000,
      specialRequest: "Corporate retreat — need board-room access.",
      bookingRooms: {
        create: [
          { roomId: rooms["103"].id, pricePerNight: 3500, adults: 2, children: 0 },
          { roomId: rooms["104"].id, pricePerNight: 3500, adults: 2, children: 0 },
          { roomId: rooms["204"].id, pricePerNight: 5000, adults: 4, children: 0 },
        ],
      },
      payments: {
        create: [{
          amount:            29000,
          method:            "RAZORPAY",
          status:            "SUCCESS",
          providerOrderId:   "order_seed_b9_29000",
          providerPaymentId: "pay_seed_b9_29000",
          capturedAt:        daysFromNow(-2),
        }],
      },
    },
  });
  console.log(`   B9: ${b9.bookingNumber} — CONFIRMED multi-room (₹29,000, discount applied)`);

  // --- B10: COMPLETED, checked-out with review — John in Room 205 ---
  const b10CheckIn  = daysFromNow(-20);
  const b10CheckOut = daysFromNow(-17);
  const b10 = await prisma.booking.create({
    data: {
      bookingNumber:  "BK-SEED-0010",
      userId:         john.id,
      contactName:    "John Doe",
      contactPhone:   "+919876500001",
      contactEmail:   "john.doe@example.com",
      checkInDate:    b10CheckIn,
      checkOutDate:   b10CheckOut,
      status:         "COMPLETED",
      stayStatus:     "CHECKED_OUT",
      confirmedAt:    daysFromNow(-25),
      checkedInAt:    daysFromNow(-20),
      checkedOutAt:   daysFromNow(-17),
      checkedInById:  admin.id,
      checkedOutById: admin.id,
      subtotal:       15600,
      discountAmount: 0,
      totalAmount:    15600,
      bookingRooms: {
        create: [{ roomId: rooms["205"].id, pricePerNight: 5200, adults: 2, children: 0, stayStatus: "CHECKED_OUT", checkedInAt: daysFromNow(-20), checkedOutAt: daysFromNow(-17) }],
      },
      payments: {
        create: [{
          amount:            15600,
          method:            "RAZORPAY",
          status:            "SUCCESS",
          providerOrderId:   "order_seed_b10_15600",
          providerPaymentId: "pay_seed_b10_15600",
          capturedAt:        daysFromNow(-25),
        }],
      },
    },
  });
  await prisma.review.create({
    data: {
      bookingId:   b10.id,
      userId:      john.id,
      rating:      4,
      title:       "Beautiful lodge, minor service delays",
      comment:     "The Jacuzzi cottage was luxurious and the views are unmatched. Room service was occasionally slow but the food quality was excellent.",
      isPublished: true,
    },
  });
  console.log(`   B10: ${b10.bookingNumber} — COMPLETED+REVIEWED Jacuzzi Suite (₹15,600)`);

  // ============================================================
  // 9. NOTIFICATION OUTBOX SAMPLES
  // ============================================================
  console.log("\nSeeding notification outbox entries...");
  await prisma.notificationOutbox.create({
    data: {
      eventType:       "BOOKING_CONFIRMED",
      aggregateType:   "Booking",
      aggregateId:     b1.id,
      recipientEmail:  "john.doe@example.com",
      recipientName:   "John Doe",
      payload: {
        bookingNumber: b1.bookingNumber,
        checkIn:       b1CheckIn.toISOString(),
        checkOut:      b1CheckOut.toISOString(),
        totalAmount:   7000,
      },
      status:           "SENT",
      sentAt:           new Date(),
      deduplicationKey: `BOOKING_CONFIRMED:${b1.id}`,
    },
  });
  await prisma.notificationOutbox.create({
    data: {
      eventType:       "BOOKING_CANCELLED",
      aggregateType:   "Booking",
      aggregateId:     b4.id,
      recipientEmail:  "john.doe@example.com",
      recipientName:   "John Doe",
      payload: {
        bookingNumber:    b4.bookingNumber,
        refundPercentage: 100,
        refundAmount:     5000,
      },
      status:           "SENT",
      sentAt:           new Date(),
      deduplicationKey: `BOOKING_CANCELLED:${b4.id}`,
    },
  });
  await prisma.notificationOutbox.create({
    data: {
      eventType:       "ARRIVAL_REMINDER",
      aggregateType:   "Booking",
      aggregateId:     b1.id,
      recipientEmail:  "john.doe@example.com",
      recipientName:   "John Doe",
      payload: {
        bookingNumber: b1.bookingNumber,
        checkIn:       b1CheckIn.toISOString(),
      },
      status:           "PENDING",
      nextAttemptAt:    daysFromNow(2),
      deduplicationKey: `ARRIVAL_REMINDER:${b1.id}`,
    },
  });
  console.log("   3 notification outbox entries seeded.\n");

  // ============================================================
  // SUMMARY
  // ============================================================
  console.log("=".repeat(60));
  console.log("ALL DATA SEEDED SUCCESSFULLY!");
  console.log("=".repeat(60));
  console.log("\nLOGIN CREDENTIALS:");
  console.log("  Admin:     admin@lodgebooking.com    / AdminPassword123!");
  console.log("  Customer1: john.doe@example.com      / CustomerPass123!");
  console.log("  Customer2: sarah.smith@example.com   / CustomerPass123!");
  console.log("  Customer3: raj.patel@example.com     / CustomerPass123!");
  console.log("  Customer4: priya.mehta@example.com   / CustomerPass123!");
  console.log("\nSEEDED BOOKINGS (for testing):");
  console.log("  BK-SEED-0001  CONFIRMED, upcoming check-in in 3 days       — John,  Room 101");
  console.log("  BK-SEED-0002  CONFIRMED + CHECKED_IN (currently staying)   — Sarah, Rooms 201+202");
  console.log("  BK-SEED-0003  COMPLETED + CHECKED_OUT + REVIEW (5-star)    — Raj,   Room 301");
  console.log("  BK-SEED-0004  CANCELLED + 100% REFUND                      — John,  Room 302");
  console.log("  BK-SEED-0005  CANCELLED + 50% REFUND                       — Sarah, Room 203");
  console.log("  BK-SEED-0006  PENDING HOLD (active, expires in 10 min)     — Priya, Room 102");
  console.log("  BK-SEED-0007  PENDING HOLD (already EXPIRED)               — Raj,   Room 303");
  console.log("  BK-SEED-0008  COMPLETED + NO_SHOW                          — Priya, Room 304");
  console.log("  BK-SEED-0009  CONFIRMED multi-room + discount              — Raj,   Rooms 103+104+204");
  console.log("  BK-SEED-0010  COMPLETED + CHECKED_OUT + REVIEW (4-star)    — John,  Room 205");
  console.log("\nROOM STATUS:");
  console.log("  Room 105  — MAINTENANCE (with RoomBlock)");
  console.log("  Room 305  — INACTIVE");
  console.log("  Rooms 101-104, 201-205, 301-304 — ACTIVE");
  console.log("=".repeat(60));
}

main()
  .catch(e => { console.error("Seed error:", e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });

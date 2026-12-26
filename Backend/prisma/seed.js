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
  // 1. USERS (All authentic Indian profiles + Admin)
  // ============================================================
  console.log("Seeding users with Indian names & profiles...");
  const adminHash = await argon2.hash("AdminPassword123!");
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

  // Demo front-desk account (walk-in bookings, desk payments, check-in/out)
  await prisma.user.create({
    data: {
      name: "Demo Receptionist",
      email: "receptionist@lodgebooking.com",
      phone: "+919812345670",
      passwordHash: await argon2.hash("Reception123!"),
      role: "RECEPTIONIST",
      emailVerified: true,
      isActive: true,
    },
  });

  const aarav = await prisma.user.create({
    data: {
      name: "Aarav Sharma",
      email: "aarav.sharma@example.com",
      phone: "+919876500001",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const ananya = await prisma.user.create({
    data: {
      name: "Ananya Iyer",
      email: "ananya.iyer@example.com",
      phone: "+919876500002",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const rajesh = await prisma.user.create({
    data: {
      name: "Rajesh Patel",
      email: "rajesh.patel@example.com",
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

  const vikram = await prisma.user.create({
    data: {
      name: "Vikram Singhania",
      email: "vikram.singhania@example.com",
      phone: "+919876500005",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const kavita = await prisma.user.create({
    data: {
      name: "Kavita Deshmukh",
      email: "kavita.deshmukh@example.com",
      phone: "+919876500006",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const rohan = await prisma.user.create({
    data: {
      name: "Rohan Kulkarni",
      email: "rohan.kulkarni@example.com",
      phone: "+919876500007",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const sneha = await prisma.user.create({
    data: {
      name: "Sneha Reddy",
      email: "sneha.reddy@example.com",
      phone: "+919876500008",
      passwordHash: customerHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  console.log("   Admin:     admin@lodgebooking.com      / AdminPassword123!");
  console.log("   Reception: receptionist@lodgebooking.com / Reception123!");
  console.log("   Customer1: aarav.sharma@example.com    / CustomerPass123!");
  console.log("   Customer2: ananya.iyer@example.com     / CustomerPass123!");
  console.log("   Customer3: rajesh.patel@example.com    / CustomerPass123!");
  console.log("   Customer4: priya.mehta@example.com     / CustomerPass123!");
  console.log("   Customer5: vikram.singhania@example.com / CustomerPass123!");
  console.log("   Customer6: kavita.deshmukh@example.com  / CustomerPass123!\n");

  // ============================================================
  // 2. LODGE
  // ============================================================
  console.log("Seeding lodge...");
  const lodge = await prisma.lodge.create({
    data: {
      name: "Green Valley Sanctuary Lodge",
      description:
        "Nestled in the lush tea gardens of Munnar, Green Valley Sanctuary Lodge offers 15 tranquil rooms, panoramic mountain views, luxury amenities, authentic South Indian cuisine, and eco-friendly hospitality.",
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
        "1. Quiet hours: 10 PM – 6 AM.\n2. Smoking in designated outdoor balconies only.\n3. Valid government photo ID (Aadhaar / Passport / Voter ID) required at check-in.\n4. Pets allowed in cottage units with prior notice.",
    },
  });
  console.log(`   Lodge: "${lodge.name}" in ${lodge.city}, ${lodge.state}\n`);

  // ============================================================
  // 2.1 LODGE GALLERY IMAGES
  // ============================================================
  console.log("Seeding high-resolution lodge gallery images...");
  const lodgeImages = [
    {
      url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1920&q=80",
      publicId: "lodge-exterior-hero",
      isPrimary: true,
      sortOrder: 0,
    },
    {
      url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1600&q=80",
      publicId: "lodge-infinity-pool",
      isPrimary: false,
      sortOrder: 1,
    },
    {
      url: "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1600&q=80",
      publicId: "lodge-evening-view",
      isPrimary: false,
      sortOrder: 2,
    },
    {
      url: "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1600&q=80",
      publicId: "lodge-garden-walkway",
      isPrimary: false,
      sortOrder: 3,
    },
    {
      url: "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=1600&q=80",
      publicId: "lodge-dining-terrace",
      isPrimary: false,
      sortOrder: 4,
    },
    {
      url: "https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1600&q=80",
      publicId: "lodge-tea-gardens",
      isPrimary: false,
      sortOrder: 5,
    },
  ];

  for (const img of lodgeImages) {
    await prisma.image.create({
      data: {
        lodgeId: lodge.id,
        url: img.url,
        publicId: img.publicId,
        isPrimary: img.isPrimary,
        sortOrder: img.sortOrder,
      },
    });
  }
  console.log(`   ${lodgeImages.length} lodge gallery images seeded.\n`);

  // ============================================================
  // 3. AMENITIES
  // ============================================================
  console.log("Seeding amenities...");
  const amenityDefs = [
    { name: "Free High-Speed Wi-Fi", icon: "wifi" },
    { name: "Swimming Pool", icon: "waves" },
    { name: "Mountain View Balcony", icon: "mountain" },
    { name: "24/7 Power Backup", icon: "zap" },
    { name: "Complimentary South Indian Breakfast", icon: "coffee" },
    { name: "Electric Kettle & Masala Tea Maker", icon: "coffee" },
    { name: "Air Conditioning", icon: "wind" },
    { name: "24/7 Room Service", icon: "bell" },
    { name: "Free On-Site Valet Parking", icon: "car" },
    { name: "Ayurvedic Spa & Wellness", icon: "sparkles" },
    { name: "Flat-Screen Smart TV", icon: "tv" },
    { name: "In-Room Digital Safe", icon: "lock" },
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
  const typeDeluxe = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: "Deluxe Mountain View Suite", slug: "deluxe-mountain-view-suite" } });
  const typeCottage = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: "Heritage Wooden Cottage", slug: "heritage-wooden-cottage" } });
  const typeTwin = await prisma.roomType.create({ data: { lodgeId: lodge.id, name: "Executive Twin Room", slug: "executive-twin-room" } });
  console.log("   Room types: Deluxe Suite, Heritage Cottage, Executive Twin\n");

  // ============================================================
  // 5. ROOMS (15 physical rooms with gallery images)
  // ============================================================
  console.log("Seeding 15 physical rooms with photos...");
  const roomDefs = [
    // Deluxe Suites — Floor 1
    { number: "101", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE", bed: "1 King Bed" },
    { number: "102", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE", bed: "1 King Bed" },
    { number: "103", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE", bed: "1 King Bed" },
    { number: "104", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE", bed: "1 King Bed" },
    { number: "105", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "MAINTENANCE", bed: "1 King Bed" },
    // Heritage Cottages — Floor 2
    { number: "201", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds" },
    { number: "202", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds" },
    { number: "203", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds" },
    { number: "204", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds" },
    { number: "205", type: typeCottage, price: 5200, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds + Jacuzzi" },
    // Executive Twin — Floor 3
    { number: "301", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE", bed: "2 Single Beds" },
    { number: "302", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE", bed: "2 Single Beds" },
    { number: "303", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE", bed: "2 Single Beds" },
    { number: "304", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE", bed: "2 Single Beds" },
    { number: "305", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "INACTIVE", bed: "2 Single Beds" },
  ];

  const rooms = {};
  for (const r of roomDefs) {
    const rm = await prisma.room.create({
      data: {
        lodgeId: lodge.id,
        roomTypeId: r.type.id,
        roomNumber: r.number,
        name: `${r.type.name} #${r.number}`,
        description: `Room ${r.number} — ${r.bed}, private balcony with breathtaking tea-estate and valley views.`,
        pricePerNight: r.price,
        maxAdults: r.adults,
        maxChildren: r.children,
        maxOccupancy: r.occ,
        bedConfiguration: r.bed,
        floor: r.floor,
        status: r.status,
      },
    });
    rooms[r.number] = rm;

    // Attach amenities per room type
    const amenitySlice =
      r.type.id === typeDeluxe.id ? amenities.slice(0, 8) :
        r.type.id === typeCottage.id ? amenities.slice(0, 10) :
          amenities.slice(0, 6);
    for (const am of amenitySlice) {
      await prisma.roomAmenity.create({ data: { roomId: rm.id, amenityId: am.id } });
    }

    // Attach high-resolution room gallery images
    let roomPhotos = [];
    if (r.type.id === typeDeluxe.id) {
      roomPhotos = [
        { url: "https://images.unsplash.com/photo-1591088398332-8a7791972843?auto=format&fit=crop&w=1200&q=80", isPrimary: true, sortOrder: 0 },
        { url: "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1200&q=80", isPrimary: false, sortOrder: 1 },
        { url: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80", isPrimary: false, sortOrder: 2 },
      ];
    } else if (r.type.id === typeCottage.id) {
      roomPhotos = [
        { url: "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1200&q=80", isPrimary: true, sortOrder: 0 },
        { url: "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80", isPrimary: false, sortOrder: 1 },
        {
          url: r.number === "205"
            ? "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1200&q=80"
            : "https://images.unsplash.com/photo-1540518614846-7ede433c4ef3?auto=format&fit=crop&w=1200&q=80",
          isPrimary: false,
          sortOrder: 2,
        },
      ];
    } else {
      roomPhotos = [
        { url: "https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=1200&q=80", isPrimary: true, sortOrder: 0 },
        { url: "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=80", isPrimary: false, sortOrder: 1 },
      ];
    }

    for (let i = 0; i < roomPhotos.length; i++) {
      await prisma.image.create({
        data: {
          roomId: rm.id,
          url: roomPhotos[i].url,
          publicId: `room-${r.number}-photo-${i + 1}`,
          isPrimary: roomPhotos[i].isPrimary,
          sortOrder: roomPhotos[i].sortOrder,
        },
      });
    }
  }
  console.log(`   15 rooms seeded across 3 floors with photos attached.\n`);

  // ============================================================
  // 6. CANCELLATION RULES
  // ============================================================
  console.log("Seeding cancellation rules...");
  await prisma.cancellationRule.createMany({
    data: [
      { lodgeId: lodge.id, minHoursBeforeCheckIn: 48, refundPercentage: "100.00" },
      { lodgeId: lodge.id, minHoursBeforeCheckIn: 24, refundPercentage: "50.00" },
      { lodgeId: lodge.id, minHoursBeforeCheckIn: 0, refundPercentage: "0.00" },
    ],
  });
  console.log("   Rules: 48h+ = 100%, 24-48h = 50%, <24h = 0%\n");

  // ============================================================
  // 7. MAINTENANCE BLOCK (Room 105)
  // ============================================================
  console.log("Seeding maintenance block on Room 105...");
  await prisma.roomBlock.create({
    data: {
      roomId: rooms["105"].id,
      startDate: daysFromNow(-5),
      endDate: daysFromNow(5),
      reason: "Scheduled AC Overhaul & Balcony Painting",
    },
  });
  console.log("   Block: Room 105 for 10 days around today.\n");

  // ============================================================
  // 8. SEED BOOKINGS — ALL STATUSES WITH INDIAN CONTACTS & REVIEWS
  // ============================================================
  console.log("Seeding bookings & payments with Indian guest names...");

  // --- B1: CONFIRMED, NOT_CHECKED_IN (upcoming), PAID — Aarav Sharma in Room 101 ---
  const b1CheckIn = daysFromNow(3);
  const b1CheckOut = daysFromNow(5);
  const b1 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0001",
      userId: aarav.id,
      contactName: "Aarav Sharma",
      contactPhone: "+919876500001",
      contactEmail: "aarav.sharma@example.com",
      checkInDate: b1CheckIn,
      checkOutDate: b1CheckOut,
      status: "CONFIRMED",
      stayStatus: "NOT_CHECKED_IN",
      confirmedAt: new Date(),
      subtotal: 7000,
      discountAmount: 0,
      totalAmount: 7000,
      specialRequest: "High-floor room preferred, vegetarian breakfast.",
      bookingRooms: {
        create: [{ roomId: rooms["101"].id, pricePerNight: 3500, adults: 2, children: 1 }],
      },
      payments: {
        create: [{
          amount: 7000,
          method: "RAZORPAY",
          status: "SUCCESS",
          providerOrderId: "order_seed_b1_7000",
          providerPaymentId: "pay_seed_b1_7000",
          capturedAt: new Date(),
        }],
      },
    },
  });
  console.log(`   B1: ${b1.bookingNumber} — CONFIRMED, check-in in 3 days (₹7,000) [Aarav Sharma]`);

  // --- B2: CONFIRMED, CHECKED_IN (currently staying) — Ananya Iyer in Room 201+202 ---
  const b2CheckIn = daysFromNow(-1);
  const b2CheckOut = daysFromNow(2);
  const b2 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0002",
      userId: ananya.id,
      contactName: "Ananya Iyer",
      contactPhone: "+919876500002",
      contactEmail: "ananya.iyer@example.com",
      checkInDate: b2CheckIn,
      checkOutDate: b2CheckOut,
      status: "CONFIRMED",
      stayStatus: "CHECKED_IN",
      confirmedAt: daysFromNow(-5),
      checkedInAt: daysFromNow(-1),
      checkedInById: admin.id,
      subtotal: 15000,
      discountAmount: 0,
      totalAmount: 15000,
      specialRequest: "Family holiday setup — extra towels and blankets in room.",
      bookingRooms: {
        create: [
          { roomId: rooms["201"].id, pricePerNight: 5000, adults: 2, children: 0, stayStatus: "CHECKED_IN", checkedInAt: daysFromNow(-1) },
          { roomId: rooms["202"].id, pricePerNight: 5000, adults: 2, children: 0, stayStatus: "CHECKED_IN", checkedInAt: daysFromNow(-1) },
        ],
      },
      payments: {
        create: [{
          amount: 15000,
          method: "RAZORPAY",
          status: "SUCCESS",
          providerOrderId: "order_seed_b2_15000",
          providerPaymentId: "pay_seed_b2_15000",
          capturedAt: daysFromNow(-5),
        }],
      },
    },
  });
  console.log(`   B2: ${b2.bookingNumber} — CONFIRMED+CHECKED_IN (₹15,000) [Ananya Iyer]`);

  // --- B3: COMPLETED (checked out), with a review — Rajesh Patel in Room 301 ---
  const b3CheckIn = daysFromNow(-10);
  const b3CheckOut = daysFromNow(-7);
  const b3 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0003",
      userId: rajesh.id,
      contactName: "Rajesh Patel",
      contactPhone: "+919876500003",
      contactEmail: "rajesh.patel@example.com",
      checkInDate: b3CheckIn,
      checkOutDate: b3CheckOut,
      status: "COMPLETED",
      stayStatus: "CHECKED_OUT",
      confirmedAt: daysFromNow(-15),
      checkedInAt: daysFromNow(-10),
      checkedOutAt: daysFromNow(-7),
      checkedInById: admin.id,
      checkedOutById: admin.id,
      subtotal: 7500,
      discountAmount: 0,
      totalAmount: 7500,
      bookingRooms: {
        create: [{ roomId: rooms["301"].id, pricePerNight: 2500, adults: 2, children: 0, stayStatus: "CHECKED_OUT", checkedInAt: daysFromNow(-10), checkedOutAt: daysFromNow(-7) }],
      },
      payments: {
        create: [{
          amount: 7500,
          method: "RAZORPAY",
          status: "SUCCESS",
          providerOrderId: "order_seed_b3_7500",
          providerPaymentId: "pay_seed_b3_7500",
          capturedAt: daysFromNow(-15),
        }],
      },
    },
  });
  // Add review from Rajesh
  await prisma.review.create({
    data: {
      bookingId: b3.id,
      userId: rajesh.id,
      rating: 5,
      title: "Exceptional stay in Munnar!",
      comment: "The tea garden mountain views were breathtaking. Staff were incredibly attentive, and the South Indian breakfast (appams and dosas) was outstanding. Will definitely return with family.",
      isPublished: true,
    },
  });
  console.log(`   B3: ${b3.bookingNumber} — COMPLETED+REVIEWED (₹7,500) [Rajesh Patel]`);

  // --- B4: CANCELLED with full refund (>48h before check-in) — Aarav Sharma ---
  const b4CheckIn = daysFromNow(10);
  const b4CheckOut = daysFromNow(12);
  const b4 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0004",
      userId: aarav.id,
      contactName: "Aarav Sharma",
      contactPhone: "+919876500001",
      contactEmail: "aarav.sharma@example.com",
      checkInDate: b4CheckIn,
      checkOutDate: b4CheckOut,
      status: "CANCELLED",
      confirmedAt: daysFromNow(-3),
      cancelledAt: new Date(),
      cancellationReason: "Change of business travel schedule",
      cancellationPolicySnapshot: { refundPercentage: 100, hoursBeforeCheckIn: 240 },
      subtotal: 5000,
      discountAmount: 0,
      totalAmount: 5000,
      bookingRooms: {
        create: [{ roomId: rooms["302"].id, pricePerNight: 2500, adults: 2, children: 0 }],
      },
    },
  });
  const pay4 = await prisma.payment.create({
    data: {
      bookingId: b4.id,
      amount: 5000,
      method: "RAZORPAY",
      status: "SUCCESS",
      providerOrderId: "order_seed_b4_5000",
      providerPaymentId: "pay_seed_b4_5000",
      capturedAt: daysFromNow(-3),
    },
  });
  await prisma.refund.create({
    data: {
      paymentId: pay4.id,
      amount: 5000,
      refundPercentage: 100,
      status: "SUCCESS",
      providerRefundId: "rfnd_seed_b4_5000",
      reason: "Cancelled 240h before check-in — 100% refund",
      completedAt: new Date(),
    },
  });
  console.log(`   B4: ${b4.bookingNumber} — CANCELLED + FULL REFUND (₹5,000) [Aarav Sharma]`);

  // --- B5: CANCELLED with partial refund (24-48h before check-in) — Ananya Iyer ---
  const b5CheckIn = daysFromNow(1);
  const b5CheckOut = daysFromNow(4);
  const b5 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0005",
      userId: ananya.id,
      contactName: "Ananya Iyer",
      contactPhone: "+919876500002",
      contactEmail: "ananya.iyer@example.com",
      checkInDate: b5CheckIn,
      checkOutDate: b5CheckOut,
      status: "CANCELLED",
      confirmedAt: daysFromNow(-7),
      cancelledAt: new Date(),
      cancellationReason: "Family medical emergency",
      cancellationPolicySnapshot: { refundPercentage: 50, hoursBeforeCheckIn: 30 },
      subtotal: 10500,
      discountAmount: 0,
      totalAmount: 10500,
      bookingRooms: {
        create: [{ roomId: rooms["203"].id, pricePerNight: 5000, adults: 4, children: 2 }],
      },
    },
  });
  const pay5 = await prisma.payment.create({
    data: {
      bookingId: b5.id,
      amount: 10500,
      method: "RAZORPAY",
      status: "SUCCESS",
      providerOrderId: "order_seed_b5_10500",
      providerPaymentId: "pay_seed_b5_10500",
      capturedAt: daysFromNow(-7),
    },
  });
  await prisma.refund.create({
    data: {
      paymentId: pay5.id,
      amount: 5250,
      refundPercentage: 50,
      status: "SUCCESS",
      providerRefundId: "rfnd_seed_b5_5250",
      reason: "Cancelled 30h before check-in — 50% refund",
      completedAt: new Date(),
    },
  });
  console.log(`   B5: ${b5.bookingNumber} — CANCELLED + 50% REFUND (₹5,250 of ₹10,500) [Ananya Iyer]`);

  // --- B6: PENDING HOLD (in payment window, expires in 10 min) — Priya Mehta ---
  const b6CheckIn = daysFromNow(7);
  const b6CheckOut = daysFromNow(9);
  const b6 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0006",
      userId: priya.id,
      contactName: "Priya Mehta",
      contactPhone: "+919876500004",
      contactEmail: "priya.mehta@example.com",
      checkInDate: b6CheckIn,
      checkOutDate: b6CheckOut,
      status: "PENDING",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      subtotal: 7000,
      discountAmount: 0,
      totalAmount: 7000,
      specialRequest: "Pure Jain food preferences requested.",
      bookingRooms: {
        create: [{ roomId: rooms["102"].id, pricePerNight: 3500, adults: 2, children: 0 }],
      },
    },
  });
  console.log(`   B6: ${b6.bookingNumber} — PENDING HOLD, expires in 10 min (₹7,000) [Priya Mehta]`);

  // --- B7: PENDING HOLD (already expired) — Rajesh Patel ---
  const b7CheckIn = daysFromNow(14);
  const b7CheckOut = daysFromNow(16);
  const b7 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0007",
      userId: rajesh.id,
      contactName: "Rajesh Patel",
      contactPhone: "+919876500003",
      contactEmail: "rajesh.patel@example.com",
      checkInDate: b7CheckIn,
      checkOutDate: b7CheckOut,
      status: "PENDING",
      expiresAt: new Date(Date.now() - 5 * 60 * 1000),
      subtotal: 5000,
      discountAmount: 0,
      totalAmount: 5000,
      bookingRooms: {
        create: [{ roomId: rooms["303"].id, pricePerNight: 2500, adults: 2, children: 0 }],
      },
    },
  });
  console.log(`   B7: ${b7.bookingNumber} — EXPIRED HOLD (for expiry-cleanup testing) [Rajesh Patel]`);

  // --- B8: COMPLETED, NO_SHOW — Vikram Singhania in Room 304 ---
  const b8CheckIn = daysFromNow(-5);
  const b8CheckOut = daysFromNow(-3);
  const b8 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0008",
      userId: vikram.id,
      contactName: "Vikram Singhania",
      contactPhone: "+919876500005",
      contactEmail: "vikram.singhania@example.com",
      checkInDate: b8CheckIn,
      checkOutDate: b8CheckOut,
      status: "COMPLETED",
      stayStatus: "NO_SHOW",
      confirmedAt: daysFromNow(-10),
      noShowAt: daysFromNow(-5),
      noShowReason: "Guest did not arrive. Contact could not be reached via phone.",
      noShowById: admin.id,
      subtotal: 5000,
      discountAmount: 0,
      totalAmount: 5000,
      bookingRooms: {
        create: [{ roomId: rooms["304"].id, pricePerNight: 2500, adults: 2, children: 0, stayStatus: "NO_SHOW" }],
      },
      payments: {
        create: [{
          amount: 5000,
          method: "RAZORPAY",
          status: "SUCCESS",
          providerOrderId: "order_seed_b8_5000",
          providerPaymentId: "pay_seed_b8_5000",
          capturedAt: daysFromNow(-10),
        }],
      },
    },
  });
  console.log(`   B8: ${b8.bookingNumber} — COMPLETED + NO_SHOW (₹5,000 — no refund) [Vikram Singhania]`);

  // --- B9: CONFIRMED, multi-room — Rohan Kulkarni in 103+104+204 (future) ---
  const b9CheckIn = daysFromNow(20);
  const b9CheckOut = daysFromNow(25);
  const b9 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0009",
      userId: rohan.id,
      contactName: "Rohan Kulkarni",
      contactPhone: "+919876500007",
      contactEmail: "rohan.kulkarni@example.com",
      checkInDate: b9CheckIn,
      checkOutDate: b9CheckOut,
      status: "CONFIRMED",
      stayStatus: "NOT_CHECKED_IN",
      confirmedAt: daysFromNow(-2),
      subtotal: 30000,
      discountAmount: 1000,
      totalAmount: 29000,
      specialRequest: "Corporate offsite gathering — need banquet and projector setup.",
      bookingRooms: {
        create: [
          { roomId: rooms["103"].id, pricePerNight: 3500, adults: 2, children: 0 },
          { roomId: rooms["104"].id, pricePerNight: 3500, adults: 2, children: 0 },
          { roomId: rooms["204"].id, pricePerNight: 5000, adults: 4, children: 0 },
        ],
      },
      payments: {
        create: [{
          amount: 29000,
          method: "RAZORPAY",
          status: "SUCCESS",
          providerOrderId: "order_seed_b9_29000",
          providerPaymentId: "pay_seed_b9_29000",
          capturedAt: daysFromNow(-2),
        }],
      },
    },
  });
  console.log(`   B9: ${b9.bookingNumber} — CONFIRMED multi-room (₹29,000, discount applied) [Rohan Kulkarni]`);

  // --- B10: COMPLETED, checked-out with review — Kavita Deshmukh in Room 205 ---
  const b10CheckIn = daysFromNow(-20);
  const b10CheckOut = daysFromNow(-17);
  const b10 = await prisma.booking.create({
    data: {
      bookingNumber: "BK-SEED-0010",
      userId: kavita.id,
      contactName: "Kavita Deshmukh",
      contactPhone: "+919876500006",
      contactEmail: "kavita.deshmukh@example.com",
      checkInDate: b10CheckIn,
      checkOutDate: b10CheckOut,
      status: "COMPLETED",
      stayStatus: "CHECKED_OUT",
      confirmedAt: daysFromNow(-25),
      checkedInAt: daysFromNow(-20),
      checkedOutAt: daysFromNow(-17),
      checkedInById: admin.id,
      checkedOutById: admin.id,
      subtotal: 15600,
      discountAmount: 0,
      totalAmount: 15600,
      bookingRooms: {
        create: [{ roomId: rooms["205"].id, pricePerNight: 5200, adults: 2, children: 0, stayStatus: "CHECKED_OUT", checkedInAt: daysFromNow(-20), checkedOutAt: daysFromNow(-17) }],
      },
      payments: {
        create: [{
          amount: 15600,
          method: "RAZORPAY",
          status: "SUCCESS",
          providerOrderId: "order_seed_b10_15600",
          providerPaymentId: "pay_seed_b10_15600",
          capturedAt: daysFromNow(-25),
        }],
      },
    },
  });
  await prisma.review.create({
    data: {
      bookingId: b10.id,
      userId: kavita.id,
      rating: 5,
      title: "Heavenly Jacuzzi suite with misty forest views",
      comment: "The Jacuzzi cottage was luxurious and the tea estate views are unmatched. Room service was prompt and the warm Kerala hospitality made our anniversary unforgettable.",
      isPublished: true,
    },
  });
  console.log(`   B10: ${b10.bookingNumber} — COMPLETED+REVIEWED Jacuzzi Suite (₹15,600) [Kavita Deshmukh]`);

  // Additional authentic review from Ananya Iyer
  await prisma.review.create({
    data: {
      bookingId: b2.id,
      userId: ananya.id,
      rating: 5,
      title: "Tranquil family sanctuary in Kerala hills",
      comment: "Waking up to the cool mist rolling over the hills and birds chirping was pure bliss. Cottages are spacious, beautifully wooden, and the staff is extraordinarily helpful.",
      isPublished: true,
    },
  });

  // ============================================================
  // 9. NOTIFICATION OUTBOX SAMPLES
  // ============================================================
  console.log("\nSeeding notification outbox entries with Indian profiles...");
  await prisma.notificationOutbox.create({
    data: {
      eventType: "BOOKING_CONFIRMED",
      aggregateType: "Booking",
      aggregateId: b1.id,
      recipientEmail: "aarav.sharma@example.com",
      recipientName: "Aarav Sharma",
      payload: {
        bookingNumber: b1.bookingNumber,
        checkIn: b1CheckIn.toISOString(),
        checkOut: b1CheckOut.toISOString(),
        totalAmount: 7000,
      },
      status: "SENT",
      sentAt: new Date(),
      deduplicationKey: `BOOKING_CONFIRMED:${b1.id}`,
    },
  });
  await prisma.notificationOutbox.create({
    data: {
      eventType: "BOOKING_CANCELLED",
      aggregateType: "Booking",
      aggregateId: b4.id,
      recipientEmail: "aarav.sharma@example.com",
      recipientName: "Aarav Sharma",
      payload: {
        bookingNumber: b4.bookingNumber,
        refundPercentage: 100,
        refundAmount: 5000,
      },
      status: "SENT",
      sentAt: new Date(),
      deduplicationKey: `BOOKING_CANCELLED:${b4.id}`,
    },
  });
  await prisma.notificationOutbox.create({
    data: {
      eventType: "ARRIVAL_REMINDER",
      aggregateType: "Booking",
      aggregateId: b1.id,
      recipientEmail: "aarav.sharma@example.com",
      recipientName: "Aarav Sharma",
      payload: {
        bookingNumber: b1.bookingNumber,
        checkIn: b1CheckIn.toISOString(),
      },
      status: "PENDING",
      nextAttemptAt: daysFromNow(2),
      deduplicationKey: `ARRIVAL_REMINDER:${b1.id}`,
    },
  });
  console.log("   3 notification outbox entries seeded.\n");

  // ============================================================
  // SUMMARY
  // ============================================================
  console.log("=".repeat(60));
  console.log("ALL DATA SEEDED SUCCESSFULLY WITH INDIAN PROFILES & IMAGES!");
  console.log("=".repeat(60));
  console.log("\nLOGIN CREDENTIALS:");
  console.log("  Admin:     admin@lodgebooking.com        / AdminPassword123!");
  console.log("  Customer1: aarav.sharma@example.com      / CustomerPass123!");
  console.log("  Customer2: ananya.iyer@example.com       / CustomerPass123!");
  console.log("  Customer3: rajesh.patel@example.com      / CustomerPass123!");
  console.log("  Customer4: priya.mehta@example.com       / CustomerPass123!");
  console.log("  Customer5: vikram.singhania@example.com   / CustomerPass123!");
  console.log("  Customer6: kavita.deshmukh@example.com   / CustomerPass123!");
  console.log("  Customer7: rohan.kulkarni@example.com    / CustomerPass123!");
  console.log("  Customer8: sneha.reddy@example.com       / CustomerPass123!");
  console.log("\nSEEDED BOOKINGS (for testing):");
  console.log("  BK-SEED-0001  CONFIRMED, upcoming check-in in 3 days       — Aarav Sharma,    Room 101");
  console.log("  BK-SEED-0002  CONFIRMED + CHECKED_IN (currently staying)   — Ananya Iyer,     Rooms 201+202");
  console.log("  BK-SEED-0003  COMPLETED + CHECKED_OUT + REVIEW (5-star)    — Rajesh Patel,    Room 301");
  console.log("  BK-SEED-0004  CANCELLED + 100% REFUND                      — Aarav Sharma,    Room 302");
  console.log("  BK-SEED-0005  CANCELLED + 50% REFUND                       — Ananya Iyer,     Room 203");
  console.log("  BK-SEED-0006  PENDING HOLD (active, expires in 10 min)     — Priya Mehta,     Room 102");
  console.log("  BK-SEED-0007  PENDING HOLD (already EXPIRED)               — Rajesh Patel,    Room 303");
  console.log("  BK-SEED-0008  COMPLETED + NO_SHOW                          — Vikram Singhania, Room 304");
  console.log("  BK-SEED-0009  CONFIRMED multi-room + discount              — Rohan Kulkarni,  Rooms 103+104+204");
  console.log("  BK-SEED-0010  COMPLETED + CHECKED_OUT + REVIEW (5-star)    — Kavita Deshmukh, Room 205");
  console.log("\nROOM STATUS & IMAGES:");
  console.log("  15 Rooms across 3 floors with high-resolution Unsplash gallery images seeded.");
  console.log("  Room 105  — MAINTENANCE (with RoomBlock)");
  console.log("  Room 305  — INACTIVE");
  console.log("  Rooms 101-104, 201-205, 301-304 — ACTIVE");
  console.log("=".repeat(60));
}

main()
  .catch(e => { console.error("Seed error:", e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });

import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../src/config/prisma.js";

async function main() {
  console.log("🌱 Starting full database seed for Lodge Booking System...\n");

  // ======================================================
  // 1. SEED USERS
  // ======================================================
  console.log("👤 Seeding user accounts...");
  const adminPasswordHash = await argon2.hash("AdminPassword123!");
  const customerPasswordHash = await argon2.hash("CustomerPass123!");

  const admin = await prisma.user.upsert({
    where: { email: "admin@lodgebooking.com" },
    update: {
      role: "ADMIN",
      emailVerified: true,
      passwordHash: adminPasswordHash,
    },
    create: {
      name: "System Admin",
      email: "admin@lodgebooking.com",
      phone: "+919876543210",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
      emailVerified: true,
    },
  });

  const customer1 = await prisma.user.upsert({
    where: { email: "john.doe@example.com" },
    update: {
      role: "CUSTOMER",
      emailVerified: true,
      passwordHash: customerPasswordHash,
    },
    create: {
      name: "John Doe",
      email: "john.doe@example.com",
      phone: "+919876500001",
      passwordHash: customerPasswordHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  const customer2 = await prisma.user.upsert({
    where: { email: "sarah.smith@example.com" },
    update: {
      role: "CUSTOMER",
      emailVerified: true,
      passwordHash: customerPasswordHash,
    },
    create: {
      name: "Sarah Smith",
      email: "sarah.smith@example.com",
      phone: "+919876500002",
      passwordHash: customerPasswordHash,
      role: "CUSTOMER",
      emailVerified: true,
    },
  });

  console.log("   ✓ Admin:     admin@lodgebooking.com / AdminPassword123!");
  console.log("   ✓ Customer1: john.doe@example.com / CustomerPass123!");
  console.log("   ✓ Customer2: sarah.smith@example.com / CustomerPass123!\n");

  // ======================================================
  // 2. SEED LODGE
  // ======================================================
  console.log("🏨 Seeding physical lodge property...");
  const lodge = await prisma.lodge.upsert({
    where: { id: "lodge_primary_seed_001" },
    update: {},
    create: {
      id: "lodge_primary_seed_001",
      name: "Green Valley Sanctuary Lodge",
      description:
        "Nestled in the lush tea gardens of Munnar, Green Valley Sanctuary Lodge offers 15 tranquil physical rooms, panoramic mountain views, luxury amenities, and eco-friendly hospitality.",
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
        "1. Quiet hours are observed between 10:00 PM and 6:00 AM.\n2. Smoking is permitted in designated outdoor balconies only.\n3. Valid government photo ID required at check-in.\n4. Pets are allowed in cottage units with prior notice.",
    },
  });

  console.log(`   ✓ Lodge Created: "${lodge.name}" in ${lodge.city}, ${lodge.state}\n`);

  // ======================================================
  // 3. SEED GLOBAL AMENITIES & LODGE AMENITIES
  // ======================================================
  console.log("✨ Seeding amenities...");
  const amenityList = [
    { name: "Free High-Speed Wi-Fi", icon: "wifi" },
    { name: "Swimming Pool", icon: "pool" },
    { name: "Mountain View Balcony", icon: "mountain" },
    { name: "24/7 Power Backup", icon: "zap" },
    { name: "Complimentary Breakfast", icon: "coffee" },
    { name: "Electric Kettle & Tea Maker", icon: "coffee" },
    { name: "Air Conditioning", icon: "wind" },
    { name: "Room Service", icon: "bell" },
    { name: "Free On-Site Parking", icon: "car" },
    { name: "Spa & Wellness Center", icon: "sparkles" },
  ];

  const createdAmenities = [];
  for (const a of amenityList) {
    const am = await prisma.amenity.upsert({
      where: { name: a.name },
      update: { icon: a.icon },
      create: { name: a.name, icon: a.icon },
    });
    createdAmenities.push(am);

    await prisma.lodgeAmenity.upsert({
      where: {
        lodgeId_amenityId: {
          lodgeId: lodge.id,
          amenityId: am.id,
        },
      },
      update: {},
      create: {
        lodgeId: lodge.id,
        amenityId: am.id,
      },
    });
  }
  console.log(`   ✓ Seeded ${createdAmenities.length} global amenities linked to Lodge.\n`);

  // ======================================================
  // 4. SEED ROOM TYPES
  // ======================================================
  console.log("🏷️ Seeding room categories (RoomTypes)...");
  const typeDeluxe = await prisma.roomType.upsert({
    where: { lodgeId_slug: { lodgeId: lodge.id, slug: "deluxe-mountain-view-suite" } },
    update: {},
    create: {
      lodgeId: lodge.id,
      name: "Deluxe Mountain View Suite",
      slug: "deluxe-mountain-view-suite",
    },
  });

  const typeCottage = await prisma.roomType.upsert({
    where: { lodgeId_slug: { lodgeId: lodge.id, slug: "heritage-wooden-cottage" } },
    update: {},
    create: {
      lodgeId: lodge.id,
      name: "Heritage Wooden Cottage",
      slug: "heritage-wooden-cottage",
    },
  });

  const typeTwin = await prisma.roomType.upsert({
    where: { lodgeId_slug: { lodgeId: lodge.id, slug: "executive-twin-room" } },
    update: {},
    create: {
      lodgeId: lodge.id,
      name: "Executive Twin Room",
      slug: "executive-twin-room",
    },
  });

  console.log("   ✓ Room Types: Deluxe Mountain Suite, Heritage Wooden Cottage, Executive Twin Room\n");

  // ======================================================
  // 5. SEED 15 PHYSICAL ROOMS
  // ======================================================
  console.log("🚪 Seeding 15 physical rooms...");
  const roomsData = [
    // Deluxe Suites (Floor 1)
    { number: "101", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE", bed: "1 King Bed" },
    { number: "102", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE", bed: "1 King Bed" },
    { number: "103", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE", bed: "1 King Bed" },
    { number: "104", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "ACTIVE", bed: "1 King Bed" },
    { number: "105", type: typeDeluxe, price: 3500, adults: 2, children: 1, occ: 3, floor: 1, status: "MAINTENANCE", bed: "1 King Bed" },

    // Heritage Cottages (Floor 2)
    { number: "201", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds" },
    { number: "202", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds" },
    { number: "203", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds" },
    { number: "204", type: typeCottage, price: 5000, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds" },
    { number: "205", type: typeCottage, price: 5200, adults: 4, children: 2, occ: 6, floor: 2, status: "ACTIVE", bed: "2 King Beds + Jacuzzi" },

    // Executive Twin Rooms (Floor 3)
    { number: "301", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE", bed: "2 Single Beds" },
    { number: "302", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE", bed: "2 Single Beds" },
    { number: "303", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE", bed: "2 Single Beds" },
    { number: "304", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "ACTIVE", bed: "2 Single Beds" },
    { number: "305", type: typeTwin, price: 2500, adults: 2, children: 0, occ: 2, floor: 3, status: "INACTIVE", bed: "2 Single Beds" },
  ];

  const createdRooms = [];
  for (const r of roomsData) {
    const rm = await prisma.room.upsert({
      where: {
        lodgeId_roomNumber: {
          lodgeId: lodge.id,
          roomNumber: r.number,
        },
      },
      update: {
        pricePerNight: r.price,
        status: r.status,
      },
      create: {
        lodgeId: lodge.id,
        roomTypeId: r.type.id,
        roomNumber: r.number,
        name: `${r.type.name} #${r.number}`,
        description: `Spacious physical room ${r.number} featuring ${r.bed}, private balcony with mountain tea-estate views.`,
        pricePerNight: r.price,
        maxAdults: r.adults,
        maxChildren: r.children,
        maxOccupancy: r.occ,
        bedConfiguration: r.bed,
        floor: r.floor,
        status: r.status,
      },
    });
    createdRooms.push(rm);

    // Attach first 3 amenities to each room
    for (let i = 0; i < 3; i++) {
      if (createdAmenities[i]) {
        await prisma.roomAmenity.upsert({
          where: {
            roomId_amenityId: {
              roomId: rm.id,
              amenityId: createdAmenities[i].id,
            },
          },
          update: {},
          create: {
            roomId: rm.id,
            amenityId: createdAmenities[i].id,
          },
        });
      }
    }
  }
  console.log(`   ✓ Seeded ${createdRooms.length} physical rooms across 3 floors.\n`);

  // ======================================================
  // 6. SEED CANCELLATION RULES
  // ======================================================
  console.log("📋 Seeding lodge cancellation rules...");
  const rules = [
    { minHours: 48, percentage: "100.00" },
    { minHours: 24, percentage: "50.00" },
    { minHours: 0, percentage: "0.00" },
  ];

  for (const rule of rules) {
    await prisma.cancellationRule.upsert({
      where: {
        lodgeId_minHoursBeforeCheckIn: {
          lodgeId: lodge.id,
          minHoursBeforeCheckIn: rule.minHours,
        },
      },
      update: { refundPercentage: rule.percentage },
      create: {
        lodgeId: lodge.id,
        minHoursBeforeCheckIn: rule.minHours,
        refundPercentage: rule.percentage,
      },
    });
  }
  console.log("   ✓ Cancellation rules seeded (48h+: 100%, 24-48h: 50%, <24h: 0%).\n");

  // ======================================================
  // 7. SEED ROOM MAINTENANCE BLOCK
  // ======================================================
  console.log("🛠️ Seeding room maintenance block...");
  const maintenanceRoom = createdRooms.find((r) => r.roomNumber === "105");
  if (maintenanceRoom) {
    await prisma.roomBlock.create({
      data: {
        roomId: maintenanceRoom.id,
        startDate: new Date("2026-10-10T00:00:00.000Z"),
        endDate: new Date("2026-10-20T00:00:00.000Z"),
        reason: "Scheduled AC Overhaul & Balcony Painting",
      },
    });
    console.log("   ✓ Maintenance block scheduled on Room #105 (Oct 10 – Oct 20, 2026).\n");
  }

  // ======================================================
  // 8. SEED BOOKINGS, PAYMENTS & REFUNDS
  // ======================================================
  console.log("📜 Seeding sample reservation records & transactions...");

  const room101 = createdRooms.find((r) => r.roomNumber === "101");
  const room102 = createdRooms.find((r) => r.roomNumber === "102");
  const room201 = createdRooms.find((r) => r.roomNumber === "201");
  const room301 = createdRooms.find((r) => r.roomNumber === "301");

  // Booking 1: CONFIRMED & PAID (John Doe)
  if (room101 && room102) {
    const booking1 = await prisma.booking.upsert({
      where: { bookingNumber: "BK-SEED-CONFIRMED1" },
      update: {},
      create: {
        bookingNumber: "BK-SEED-CONFIRMED1",
        userId: customer1.id,
        contactName: "John Doe",
        contactPhone: "+919876500001",
        contactEmail: "john.doe@example.com",
        checkInDate: new Date("2026-10-15T00:00:00.000Z"),
        checkOutDate: new Date("2026-10-17T00:00:00.000Z"),
        status: "CONFIRMED",
        subtotal: 14000,
        discountAmount: 0,
        totalAmount: 14000,
        specialRequest: "Early check-in preferred if possible.",
        bookingRooms: {
          create: [
            { roomId: room101.id, pricePerNight: 3500, adults: 2, children: 1 },
            { roomId: room102.id, pricePerNight: 3500, adults: 2, children: 0 },
          ],
        },
        payments: {
          create: [
            {
              amount: 14000,
              method: "RAZORPAY",
              status: "SUCCESS",
              providerOrderId: "order_seed_001_14000",
              providerPaymentId: "pay_seed_001_14000",
            },
          ],
        },
      },
    });
    console.log(`   ✓ Booking #1 Created: ${booking1.bookingNumber} (CONFIRMED & PAID - ₹14,000)`);
  }

  // Booking 2: PENDING HOLD (Sarah Smith)
  if (room201) {
    const expTime = new Date(Date.now() + 10 * 60 * 1000); // 10 mins from now
    const booking2 = await prisma.booking.upsert({
      where: { bookingNumber: "BK-SEED-PENDING1" },
      update: {},
      create: {
        bookingNumber: "BK-SEED-PENDING1",
        userId: customer2.id,
        contactName: "Sarah Smith",
        contactPhone: "+919876500002",
        contactEmail: "sarah.smith@example.com",
        checkInDate: new Date("2026-10-25T00:00:00.000Z"),
        checkOutDate: new Date("2026-10-27T00:00:00.000Z"),
        status: "PENDING",
        expiresAt: expTime,
        subtotal: 10000,
        discountAmount: 0,
        totalAmount: 10000,
        specialRequest: "Honeymoon setup request.",
        bookingRooms: {
          create: [{ roomId: room201.id, pricePerNight: 5000, adults: 2, children: 0 }],
        },
      },
    });
    console.log(`   ✓ Booking #2 Created: ${booking2.bookingNumber} (PENDING HOLD - ₹10,000)`);
  }

  // Booking 3: CANCELLED & REFUNDED (John Doe)
  if (room301) {
    const booking3 = await prisma.booking.upsert({
      where: { bookingNumber: "BK-SEED-CANCELLED1" },
      update: {},
      create: {
        bookingNumber: "BK-SEED-CANCELLED1",
        userId: customer1.id,
        contactName: "John Doe",
        contactPhone: "+919876500001",
        contactEmail: "john.doe@example.com",
        checkInDate: new Date("2026-11-05T00:00:00.000Z"),
        checkOutDate: new Date("2026-11-07T00:00:00.000Z"),
        status: "CANCELLED",
        cancelledAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        cancellationReason: "Change of travel plans",
        subtotal: 5000,
        discountAmount: 0,
        totalAmount: 5000,
        bookingRooms: {
          create: [{ roomId: room301.id, pricePerNight: 2500, adults: 2, children: 0 }],
        },
      },
    });

    let payment3 = await prisma.payment.findFirst({
      where: { providerOrderId: "order_seed_003_5000" },
    });

    if (!payment3) {
      payment3 = await prisma.payment.create({
        data: {
          bookingId: booking3.id,
          amount: 5000,
          method: "RAZORPAY",
          status: "SUCCESS",
          providerOrderId: "order_seed_003_5000",
          providerPaymentId: "pay_seed_003_5000",
        },
      });
    }

    let refund3 = await prisma.refund.findFirst({
      where: { providerRefundId: "rfnd_seed_003_5000" },
    });

    if (!refund3) {
      await prisma.refund.create({
        data: {
          paymentId: payment3.id,
          amount: 5000,
          refundPercentage: 100,
          status: "SUCCESS",
          providerRefundId: "rfnd_seed_003_5000",
          reason: "Customer cancelled 48+ hours prior to check-in",
        },
      });
    }

    console.log(`   ✓ Booking #3 Created: ${booking3.bookingNumber} (CANCELLED & REFUNDED - ₹5,000)`);
  }

  console.log("\n✅ ALL SAMPLE DATA SEEDED SUCCESSFULLY!");
  console.log("-------------------------------------------------------");
  console.log("🔑 LOGIN CREDENTIALS FOR TESTING:");
  console.log("   Admin Portal:    admin@lodgebooking.com / AdminPassword123!");
  console.log("   Customer Portal: john.doe@example.com / CustomerPass123!");
  console.log("   Customer Portal: sarah.smith@example.com / CustomerPass123!");
  console.log("-------------------------------------------------------\n");
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

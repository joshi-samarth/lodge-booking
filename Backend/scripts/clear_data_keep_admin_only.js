import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../src/config/prisma.js";

async function main() {
  console.log("=================================================");
  console.log(" CLEARING ALL DATA & SEEDING SINGLE ADMIN USER   ");
  console.log("=================================================\n");

  console.log("Step 1: Clearing all tables in foreign-key dependency order...");

  await prisma.notificationOutbox.deleteMany({});
  console.log(" - Cleared: NotificationOutbox");

  await prisma.webhookEvent.deleteMany({});
  console.log(" - Cleared: WebhookEvent");

  await prisma.idempotencyKey.deleteMany({});
  console.log(" - Cleared: IdempotencyKey");

  await prisma.review.deleteMany({});
  console.log(" - Cleared: Review");

  await prisma.refund.deleteMany({});
  console.log(" - Cleared: Refund");

  await prisma.payment.deleteMany({});
  console.log(" - Cleared: Payment");

  await prisma.bookingRoom.deleteMany({});
  console.log(" - Cleared: BookingRoom");

  await prisma.booking.deleteMany({});
  console.log(" - Cleared: Booking");

  await prisma.roomBlock.deleteMany({});
  console.log(" - Cleared: RoomBlock");

  await prisma.roomAmenity.deleteMany({});
  console.log(" - Cleared: RoomAmenity");

  await prisma.lodgeAmenity.deleteMany({});
  console.log(" - Cleared: LodgeAmenity");

  await prisma.image.deleteMany({});
  console.log(" - Cleared: Image");

  await prisma.room.deleteMany({});
  console.log(" - Cleared: Room");

  await prisma.roomType.deleteMany({});
  console.log(" - Cleared: RoomType");

  await prisma.cancellationRule.deleteMany({});
  console.log(" - Cleared: CancellationRule");

  await prisma.lodge.deleteMany({});
  console.log(" - Cleared: Lodge");

  await prisma.amenity.deleteMany({});
  console.log(" - Cleared: Amenity");

  await prisma.otpVerification.deleteMany({});
  console.log(" - Cleared: OtpVerification");

  await prisma.session.deleteMany({});
  console.log(" - Cleared: Session");

  await prisma.user.deleteMany({});
  console.log(" - Cleared: User");

  console.log("\nStep 2: Creating single administrator credential...");

  const adminPassword = "AdminPassword123!";
  const adminEmail = "admin@lodgebooking.com";
  const adminPasswordHash = await argon2.hash(adminPassword);

  const admin = await prisma.user.create({
    data: {
      name: "System Administrator",
      email: adminEmail,
      phone: "+919876543210",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
      emailVerified: true,
      authProvider: "LOCAL",
    },
  });

  console.log(" - Admin created successfully with ID:", admin.id);

  console.log("\nStep 3: Verification of database state...");
  const userCount = await prisma.user.count();
  const lodgeCount = await prisma.lodge.count();
  const roomCount = await prisma.room.count();
  const bookingCount = await prisma.booking.count();
  const amenityCount = await prisma.amenity.count();

  console.log(` - Users count: ${userCount} (Expected: 1)`);
  console.log(` - Lodges count: ${lodgeCount} (Expected: 0)`);
  console.log(` - Rooms count: ${roomCount} (Expected: 0)`);
  console.log(` - Bookings count: ${bookingCount} (Expected: 0)`);
  console.log(` - Amenities count: ${amenityCount} (Expected: 0)`);

  console.log("\n=================================================");
  console.log(" DATABASE RESET COMPLETE");
  console.log(" Admin Credentials:");
  console.log(`   Email:    ${adminEmail}`);
  console.log(`   Password: ${adminPassword}`);
  console.log(`   Role:     ADMIN`);
  console.log("=================================================\n");
}

main()
  .catch((e) => {
    console.error("Error during database reset:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

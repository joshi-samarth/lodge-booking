import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../src/config/prisma.js";

async function main() {
  console.log("Checking current admin users...");
  const admins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    select: { id: true, name: true, email: true, role: true, phone: true }
  });
  console.log("Existing Admin Users:", admins);

  console.log("\nDeleting all operational data while preserving Admin accounts...\n");

  // Child dependencies first
  await prisma.notificationOutbox.deleteMany({});
  console.log("Cleared: NotificationOutbox");

  await prisma.webhookEvent.deleteMany({});
  console.log("Cleared: WebhookEvent");

  await prisma.idempotencyKey.deleteMany({});
  console.log("Cleared: IdempotencyKey");

  await prisma.refund.deleteMany({});
  console.log("Cleared: Refund");

  await prisma.payment.deleteMany({});
  console.log("Cleared: Payment");

  await prisma.bookingRoom.deleteMany({});
  console.log("Cleared: BookingRoom");

  await prisma.review.deleteMany({});
  console.log("Cleared: Review");

  await prisma.booking.deleteMany({});
  console.log("Cleared: Booking");

  await prisma.roomBlock.deleteMany({});
  console.log("Cleared: RoomBlock");

  await prisma.roomAmenity.deleteMany({});
  console.log("Cleared: RoomAmenity");

  await prisma.lodgeAmenity.deleteMany({});0
  console.log("Cleared: LodgeAmenity");

  await prisma.image.deleteMany({});
  console.log("Cleared: Image");

  await prisma.room.deleteMany({});
  console.log("Cleared: Room");

  await prisma.roomType.deleteMany({});
  console.log("Cleared: RoomType");

  await prisma.cancellationRule.deleteMany({});
  console.log("Cleared: CancellationRule");

  await prisma.lodge.deleteMany({});
  console.log("Cleared: Lodge");

  await prisma.amenity.deleteMany({});
  console.log("Cleared: Amenity");

  await prisma.otpVerification.deleteMany({});
  console.log("Cleared: OtpVerification");

  await prisma.session.deleteMany({});
  console.log("Cleared: Session");

  // Delete all non-admin users
  const deletedUsers = await prisma.user.deleteMany({
    where: {
      role: {
        not: "ADMIN"
      }
    }
  });
  console.log(`Cleared non-admin users: ${deletedUsers.count} removed.`);

  // If there are no admins, create the default admin account
  const remainingAdmins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    select: { id: true, name: true, email: true, role: true }
  });

  if (remainingAdmins.length === 0) {
    console.log("No admin found. Creating default admin account...");
    const adminHash = await argon2.hash("AdminPassword123!");
    const newAdmin = await prisma.user.create({
      data: {
        name: "System Admin",
        email: "admin@lodgebooking.com",
        phone: "+919876543210",
        passwordHash: adminHash,
        role: "ADMIN",
        emailVerified: true,
      },
      select: { id: true, name: true, email: true, role: true }
    });
    console.log("Created default admin:", newAdmin);
    console.log("Default admin credentials: admin@lodgebooking.com / AdminPassword123!");
  } else {
    console.log("Kept existing admin(s):", remainingAdmins);
  }

  console.log("\nCleanup complete! Only admin account(s) remain in the database.\n");
}

main()
  .catch((err) => {
    console.error("Cleanup error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import "dotenv/config";
import { prisma } from "../src/config/prisma.js";

async function reset() {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging") {
    console.error("CRITICAL ERROR: Database reset is strictly prohibited in production and staging environments.");
    process.exit(1);
  }
  if (process.env.ALLOW_DESTRUCTIVE_DATABASE_OPERATIONS !== "true" && process.env.NODE_ENV !== "test") {
    console.error("SAFETY GUARD: Destructive database reset rejected. Set ALLOW_DESTRUCTIVE_DATABASE_OPERATIONS=true in an isolated test/development environment to proceed.");
    process.exit(1);
  }

  console.log("Clearing all data from the database...\n");
  
  // Delete in dependency order (children first)
  await prisma.notificationOutbox.deleteMany({});
  console.log("   Cleared: NotificationOutbox");
  await prisma.webhookEvent.deleteMany({});
  console.log("   Cleared: WebhookEvent");
  await prisma.idempotencyKey.deleteMany({});
  console.log("   Cleared: IdempotencyKey");
  await prisma.refund.deleteMany({});
  console.log("   Cleared: Refund");
  await prisma.payment.deleteMany({});
  console.log("   Cleared: Payment");
  await prisma.bookingRoom.deleteMany({});
  console.log("   Cleared: BookingRoom");
  await prisma.review.deleteMany({});
  console.log("   Cleared: Review");
  await prisma.booking.deleteMany({});
  console.log("   Cleared: Booking");
  await prisma.roomBlock.deleteMany({});
  console.log("   Cleared: RoomBlock");
  await prisma.roomAmenity.deleteMany({});
  console.log("   Cleared: RoomAmenity");
  await prisma.lodgeAmenity.deleteMany({});
  console.log("   Cleared: LodgeAmenity");
  await prisma.image.deleteMany({});
  console.log("   Cleared: Image");
  await prisma.room.deleteMany({});
  console.log("   Cleared: Room");
  await prisma.roomType.deleteMany({});
  console.log("   Cleared: RoomType");
  await prisma.cancellationRule.deleteMany({});
  console.log("   Cleared: CancellationRule");
  await prisma.lodge.deleteMany({});
  console.log("   Cleared: Lodge");
  await prisma.amenity.deleteMany({});
  console.log("   Cleared: Amenity");
  await prisma.otpVerification.deleteMany({});
  console.log("   Cleared: OtpVerification");
  await prisma.session.deleteMany({});
  console.log("   Cleared: Session");
  await prisma.user.deleteMany({});
  console.log("   Cleared: User");

  console.log("\nAll tables cleared.\n");
}

reset()
  .catch(e => { console.error("Reset error:", e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });

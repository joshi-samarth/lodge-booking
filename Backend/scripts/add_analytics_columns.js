import { prisma } from "../src/config/prisma.js";

async function addAnalyticsColumns() {
  try {
    console.log("Checking columns for Booking, Payment, Refund...");

    // Check Booking
    const bookingCols = await prisma.$queryRawUnsafe("DESCRIBE Booking;");
    const bFields = bookingCols.map(c => c.Field);
    if (!bFields.includes("confirmedAt")) {
      console.log("Adding confirmedAt to Booking...");
      await prisma.$executeRawUnsafe("ALTER TABLE `Booking` ADD COLUMN `confirmedAt` DATETIME(3) NULL;");
      await prisma.$executeRawUnsafe("CREATE INDEX `Booking_confirmedAt_idx` ON `Booking`(`confirmedAt`);");
    } else {
      console.log("Booking already has confirmedAt.");
    }

    // Check Payment
    const paymentCols = await prisma.$queryRawUnsafe("DESCRIBE Payment;");
    const pFields = paymentCols.map(c => c.Field);
    if (!pFields.includes("capturedAt")) {
      console.log("Adding capturedAt to Payment...");
      await prisma.$executeRawUnsafe("ALTER TABLE `Payment` ADD COLUMN `capturedAt` DATETIME(3) NULL;");
      await prisma.$executeRawUnsafe("CREATE INDEX `Payment_capturedAt_idx` ON `Payment`(`capturedAt`);");
    } else {
      console.log("Payment already has capturedAt.");
    }

    // Check Refund
    const refundCols = await prisma.$queryRawUnsafe("DESCRIBE Refund;");
    const rFields = refundCols.map(c => c.Field);
    if (!rFields.includes("completedAt")) {
      console.log("Adding completedAt to Refund...");
      await prisma.$executeRawUnsafe("ALTER TABLE `Refund` ADD COLUMN `completedAt` DATETIME(3) NULL;");
      await prisma.$executeRawUnsafe("CREATE INDEX `Refund_completedAt_idx` ON `Refund`(`completedAt`);");
    } else {
      console.log("Refund already has completedAt.");
    }

    console.log("✅ Analytics schema columns verified/added successfully!");
  } catch (err) {
    console.error("Schema alteration error:", err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

addAnalyticsColumns();

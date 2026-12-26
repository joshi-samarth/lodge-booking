-- Receptionist role + front-desk (walk-in / phone) bookings with offline payments

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'RECEPTIONIST';

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'CARD';
ALTER TYPE "PaymentMethod" ADD VALUE 'BANK_TRANSFER';

-- CreateEnum
CREATE TYPE "BookingSource" AS ENUM ('ONLINE', 'WALK_IN');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "source" "BookingSource" NOT NULL DEFAULT 'ONLINE',
ADD COLUMN "createdById" UUID;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "referenceNumber" TEXT,
ADD COLUMN "collectedById" UUID;

-- AlterTable
ALTER TABLE "Refund" ADD COLUMN "processedById" UUID;

-- CreateIndex
CREATE INDEX "Booking_source_createdAt_idx" ON "Booking"("source", "createdAt");

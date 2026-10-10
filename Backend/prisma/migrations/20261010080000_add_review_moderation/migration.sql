-- AlterTable
ALTER TABLE `Review`
    ADD COLUMN `title` VARCHAR(191) NULL,
    ADD COLUMN `isPublished` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `moderatedAt` DATETIME(3) NULL,
    ADD COLUMN `moderatedById` VARCHAR(191) NULL,
    ADD COLUMN `moderationReason` TEXT NULL;

-- CreateIndex
CREATE INDEX `Review_isPublished_idx` ON `Review`(`isPublished`);

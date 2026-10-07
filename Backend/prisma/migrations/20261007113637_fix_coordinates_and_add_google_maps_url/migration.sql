/*
  Warnings:

  - You are about to alter the column `latitude` on the `lodge` table. The data in that column could be lost. The data in that column will be cast from `Decimal(10,7)` to `Decimal(9,6)`.
  - You are about to alter the column `longitude` on the `lodge` table. The data in that column could be lost. The data in that column will be cast from `Decimal(10,7)` to `Decimal(9,6)`.

*/
-- AlterTable
ALTER TABLE `lodge` ADD COLUMN `googleMapsUrl` VARCHAR(2048) NULL,
    MODIFY `latitude` DECIMAL(9, 6) NULL,
    MODIFY `longitude` DECIMAL(9, 6) NULL;

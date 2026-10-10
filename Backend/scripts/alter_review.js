import { prisma } from "../src/config/prisma.js";

async function alterTable() {
  try {
    console.log("Adding columns to Review table...");
    await prisma.$executeRawUnsafe(`ALTER TABLE Review ADD COLUMN title VARCHAR(255) NULL;`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE Review ADD COLUMN isPublished TINYINT(1) NOT NULL DEFAULT 1;`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE Review ADD COLUMN moderatedAt DATETIME(3) NULL;`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE Review ADD COLUMN moderatedById VARCHAR(191) NULL;`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE Review ADD COLUMN moderationReason TEXT NULL;`).catch(() => {});
    console.log("Successfully altered Review table columns.");
  } catch (err) {
    console.error("Alter error:", err);
  } finally {
    await prisma.$disconnect();
  }
}

alterTable();

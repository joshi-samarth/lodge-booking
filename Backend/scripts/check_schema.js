import { prisma } from "../src/config/prisma.js";

async function run() {
  try {
    const cols = await prisma.$queryRawUnsafe("DESCRIBE Review;");
    console.log("Current Review table columns:", cols.map(c => c.Field));

    const fields = cols.map(c => c.Field);
    if (!fields.includes("title")) {
      console.log("Adding missing columns to Review table...");
      await prisma.$executeRawUnsafe(`
        ALTER TABLE \`Review\`
          ADD COLUMN \`title\` VARCHAR(191) NULL,
          ADD COLUMN \`isPublished\` BOOLEAN NOT NULL DEFAULT true,
          ADD COLUMN \`moderatedAt\` DATETIME(3) NULL,
          ADD COLUMN \`moderatedById\` VARCHAR(191) NULL,
          ADD COLUMN \`moderationReason\` TEXT NULL;
      `);
      await prisma.$executeRawUnsafe(`
        CREATE INDEX \`Review_isPublished_idx\` ON \`Review\`(\`isPublished\`);
      `);
      console.log("Successfully altered Review table!");
    } else {
      console.log("Review table already has required columns.");
    }
  } catch (err) {
    console.error("Migration check error:", err);
  } finally {
    await prisma.$disconnect();
  }
}

run();

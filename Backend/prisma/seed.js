import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../src/config/prisma.js";

async function main() {
  console.log("🌱 Seeding admin account...");

  const adminEmail = "admin@lodgebooking.com";
  const adminPassword = "AdminPassword123!";

  const passwordHash = await argon2.hash(adminPassword);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: "ADMIN",
      emailVerified: true,
      passwordHash: passwordHash,
    },
    create: {
      name: "System Admin",
      email: adminEmail,
      passwordHash: passwordHash,
      role: "ADMIN",
      emailVerified: true,
    },
  });

  console.log("✅ Admin account ready:");
  console.log(`   Email:    ${admin.email}`);
  console.log(`   Password: ${adminPassword}`);
  console.log(`   Role:     ${admin.role}`);
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

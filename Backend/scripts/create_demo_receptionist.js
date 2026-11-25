/**
 * Creates (or restores) the demo receptionist account WITHOUT touching any other data.
 *
 *   npm run seed:receptionist
 *
 * Login: receptionist@lodgebooking.com / Reception123!
 * Running it again re-activates the account and resets the password to the demo one.
 */
import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../src/config/prisma.js";

const DEMO = {
  name: "Demo Receptionist",
  email: "receptionist@lodgebooking.com",
  phone: "+919812345670",
  password: "Reception123!",
};

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: DEMO.email } });
  if (existing && existing.role !== "RECEPTIONIST") {
    throw new Error(`${DEMO.email} already exists with role ${existing.role}; refusing to change it.`);
  }

  const passwordHash = await argon2.hash(DEMO.password);
  const user = await prisma.user.upsert({
    where: { email: DEMO.email },
    update: { passwordHash, isActive: true, emailVerified: true },
    create: {
      name: DEMO.name,
      email: DEMO.email,
      phone: DEMO.phone,
      passwordHash,
      role: "RECEPTIONIST",
      emailVerified: true,
      isActive: true,
    },
  });

  console.log(`${existing ? "Restored" : "Created"} demo receptionist (${user.id})`);
  console.log(`   Login: ${DEMO.email} / ${DEMO.password}`);
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

import { prisma } from "../src/config/prisma.js";

async function clean() {
  console.log("Cleaning test lodges created during test runs...");
  // Find all lodges that are NOT the primary seed lodge
  const testLodges = await prisma.lodge.findMany({
    where: {
      id: { not: "lodge_primary_seed_001" },
    },
  });

  for (const lodge of testLodges) {
    console.log(`Removing leftover test lodge: ${lodge.name} (${lodge.id})`);
    await prisma.roomBlock.deleteMany({ where: { room: { lodgeId: lodge.id } } });
    await prisma.bookingRoom.deleteMany({ where: { room: { lodgeId: lodge.id } } });
    await prisma.roomAmenity.deleteMany({ where: { room: { lodgeId: lodge.id } } });
    await prisma.room.deleteMany({ where: { lodgeId: lodge.id } });
    await prisma.roomType.deleteMany({ where: { lodgeId: lodge.id } });
    await prisma.lodgeAmenity.deleteMany({ where: { lodgeId: lodge.id } });
    await prisma.image.deleteMany({ where: { lodgeId: lodge.id } });
    await prisma.cancellationRule.deleteMany({ where: { lodgeId: lodge.id } });
    await prisma.lodge.delete({ where: { id: lodge.id } });
  }

  // Clean test users
  await prisma.user.deleteMany({
    where: {
      email: {
        notIn: [
          "admin@lodgebooking.com",
          "john.doe@example.com",
          "sarah.smith@example.com",
        ],
      },
    },
  });

  console.log("Cleanup done. Database strictly contains the single official client lodge.");
  await prisma.$disconnect();
}

clean().catch(console.error);

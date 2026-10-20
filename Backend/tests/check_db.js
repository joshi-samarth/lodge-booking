import { prisma } from "../src/config/prisma.js";

async function check() {
  const rooms = await prisma.room.findMany({
    where: { roomNumber: "101" },
    include: { images: true }
  });
  console.log("ROOM 101 RECORDS:", JSON.stringify(rooms, null, 2));

  const lodges = await prisma.lodge.findMany({
    include: { images: true }
  });
  console.log("LODGES COUNT:", lodges.length);
  for (const l of lodges) {
    console.log("LODGE:", l.id, l.name, "Images:", l.images.length);
  }
  await prisma.$disconnect();
}
check();

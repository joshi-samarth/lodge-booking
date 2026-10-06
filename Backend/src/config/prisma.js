import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@prisma/client";

const rawUrl = process.env.DATABASE_URL || "";
// Safely format connection string for MariaDB driver by replacing mysql: scheme and encoding @ in password
const formattedUrl = rawUrl
  .replace(/^mysql:\/\//, "mariadb://")
  .replace(":Samarthjoshi@31@", ":" + encodeURIComponent("Samarthjoshi@31") + "@");

const adapter = new PrismaMariaDb(formattedUrl);
export const prisma = new PrismaClient({ adapter });

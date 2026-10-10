import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@prisma/client";

const rawUrl = process.env.DATABASE_URL || "";
const formattedUrl = rawUrl
  .replace(/^mysql:\/\//, "mariadb://")
  .replace("connection_limit=", "connectionLimit=")
  .replace(":Samarthjoshi@31@", ":" + encodeURIComponent("Samarthjoshi@31") + "@");

const connectionLimit = process.env.NODE_ENV === "test" ? 5 : 10;
const adapter = new PrismaMariaDb(formattedUrl, { connectionLimit });
export const prisma = new PrismaClient({ adapter });

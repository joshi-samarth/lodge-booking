import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";

const connectionString = process.env.DATABASE_URL || "";
const max = process.env.NODE_ENV === "test" ? 5 : 10;

const pool = new pg.Pool({
  connectionString,
  max,
});

pool.on("error", (err) => {
  console.error("Unexpected error on idle PostgreSQL client", err);
});

const adapter = new PrismaPg(pool);
export const prisma = new PrismaClient({ adapter });

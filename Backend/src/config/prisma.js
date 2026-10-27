import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";
import { config } from "./index.js";

const connectionString = config.databaseUrl || process.env.DATABASE_URL || "";
const max = config.nodeEnv === "test" ? 5 : 10;

const pool = new pg.Pool({
  connectionString,
  max,
});

pool.on("error", (err) => {
  console.error("Unexpected error on idle PostgreSQL client", err);
});

const adapter = new PrismaPg(pool);
export const prisma = new PrismaClient({ adapter });

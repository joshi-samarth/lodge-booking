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
  connectionTimeoutMillis: 10000, // Fail fast if Neon connection cannot be established within 10s
  idleTimeoutMillis: 30000,       // Close idle connections after 30s to prevent stale serverless connections
});

pool.on("error", (err) => {
  console.error("Unexpected error on idle PostgreSQL client", err);
});

const adapter = new PrismaPg(pool);
export const prisma = new PrismaClient({ adapter });

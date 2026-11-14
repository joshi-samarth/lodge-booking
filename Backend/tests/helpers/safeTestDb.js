/**
 * Safety guard for tests that delete data.
 *
 * Many integration tests start by wiping whole tables (lodges, rooms, bookings, ...). Running one against your
 * development database silently destroys its data. Import this file FIRST in any such test:
 *
 *   import "./helpers/safeTestDb.js";
 *
 * Rules:
 *   - If TEST_DATABASE_URL is set, tests use it instead of DATABASE_URL (the recommended setup).
 *   - Otherwise the database name must contain "test" (e.g. lodge_booking_test).
 *   - ALLOW_DESTRUCTIVE_TESTS=true overrides the check for people who knowingly use a throwaway database.
 *
 * It must run before src/config/* is imported, which ES module import order guarantees when it is the first import.
 */
import "dotenv/config";

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

export function getDatabaseName(url = process.env.DATABASE_URL) {
  try {
    return new URL(url).pathname.replace(/^\//, "");
  } catch {
    return "";
  }
}

export function isSafeTestDatabase(env = process.env) {
  if (env.ALLOW_DESTRUCTIVE_TESTS === "true") return true;
  return /test/i.test(getDatabaseName(env.DATABASE_URL));
}

if (!isSafeTestDatabase()) {
  const name = getDatabaseName() || "(unreadable DATABASE_URL)";
  throw new Error(
    [
      `Refusing to run: this test deletes data, and DATABASE_URL points at "${name}", which does not look like a test database.`,
      "Create a separate database (for example lodge_booking_test), then either:",
      "  - set TEST_DATABASE_URL to it (recommended), or",
      "  - name the database so it contains \"test\", or",
      "  - set ALLOW_DESTRUCTIVE_TESTS=true if this database really is disposable.",
    ].join("\n")
  );
}

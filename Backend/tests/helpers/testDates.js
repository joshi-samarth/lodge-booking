/**
 * Stay dates for tests that were written with fixed November 2026 dates.
 *
 * Those dates are now in the past, so the (correct) "check-in cannot be in the past" validation rejects them.
 * Rather than weakening that validation, every fixed date is moved forward by the SAME number of days, so the
 * earliest one (2026-11-01) lands FUTURE_LEAD_DAYS after today in the lodge timezone. The spacing between dates
 * (adjacent stays, overlaps, exclusive check-out boundaries) is preserved exactly.
 *
 *   futureDate("2026-11-10")  ->  e.g. "2027-01-21"
 */
const ANCHOR = "2026-11-01";
// Far enough ahead to clear the literal Jan-May 2027 dates some suites (b7) use for their own rooms.
const FUTURE_LEAD_DAYS = 240;
const DAY_MS = 24 * 60 * 60 * 1000;

function utcMidnight(ymd) {
  return Date.parse(`${ymd}T00:00:00.000Z`);
}

const todayIst = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const OFFSET_DAYS = Math.round((utcMidnight(todayIst) + FUTURE_LEAD_DAYS * DAY_MS - utcMidnight(ANCHOR)) / DAY_MS);

/** Shifts a fixture date (YYYY-MM-DD) into the future, keeping its distance to every other fixture date. */
export function futureDate(fixtureYmd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fixtureYmd)) throw new Error(`futureDate expects YYYY-MM-DD, got ${fixtureYmd}`);
  return new Date(utcMidnight(fixtureYmd) + OFFSET_DAYS * DAY_MS).toISOString().slice(0, 10);
}

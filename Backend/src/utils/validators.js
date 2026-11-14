/**
 * Validates Google Maps share/location links.
 * Accepts HTTPS Google Maps URLs (maps.google.com, google.com/maps, maps.app.goo.gl, goo.gl/maps).
 * Rejects javascript:, http:, non-Google hosts, lookalike domains.
 */
export function isValidGoogleMapsUrl(val) {
  if (val === null || val === undefined || val === "") return true;
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (!trimmed) return true;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;

    const hostname = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    if (hostname === "maps.app.goo.gl") {
      return true;
    }
    if (hostname === "goo.gl" && pathname.startsWith("/maps")) {
      return true;
    }
    if (hostname === "maps.google.com") {
      return true;
    }
    if ((hostname === "www.google.com" || hostname === "google.com") && pathname.startsWith("/maps")) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Validates phone numbers. Accepts 7 to 15 digits with optional + prefix, dashes, spaces.
 * Supports Indian 10-digit mobile numbers as well as landlines & international contact numbers.
 */
export function isValidPhone(val) {
  if (!val || typeof val !== "string") return false;
  const cleaned = val.trim().replace(/[\s\-()]/g, "");
  return /^(\+)?\d{7,15}$/.test(cleaned);
}

/**
 * Normalizes phone numbers to standard representation (e.g. +91 9876543210 or trimmed international number).
 */
export function normalizePhone(val) {
  if (!val || typeof val !== "string") return val;
  const cleaned = val.trim().replace(/[\s\-()]/g, "");
  const matchIndian = cleaned.match(/^(\+?91)?([6-9]\d{9})$/);
  if (matchIndian) {
    return `+91 ${matchIndian[2]}`;
  }
  return val.trim();
}

/**
 * True when the value is a well-formed UUID (the format of every id column in this database).
 * Used for ids that arrive inside a request BODY list: a malformed id there is simply an id that does not exist,
 * and must get the endpoint's normal "unknown id" answer instead of a database cast error.
 */
export function isUuid(val) {
  return typeof val === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

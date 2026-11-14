/**
 * Pure helpers for the customer booking journey.
 * Nothing here talks to the network; the backend remains the source of truth
 * for availability, price and hold state.
 */

export const BOOKING_STAGES = [
  { id: 'select', label: 'Choose rooms' },
  { id: 'review', label: 'Details and review' },
  { id: 'payment', label: 'Payment' },
];

const DRAFT_KEY = 'lodge_checkout_draft';
const HOLD_KEY = 'lodge_active_hold';

/** Maximum guests a room can take. Returns 0 when the API did not supply a capacity. */
export function getRoomCapacity(room) {
  const cap = Number(room?.maxOccupancy);
  if (Number.isFinite(cap) && cap > 0) return cap;
  const adults = Number(room?.maxAdults) || 0;
  const children = Number(room?.maxChildren) || 0;
  return adults + children;
}

/**
 * Summarises how well the selected rooms cover the party.
 * @returns {{ totalGuests:number, capacity:number, shortBy:number, spare:number, isEnough:boolean }}
 */
export function summarizeCapacity(selectedRooms, adults, children) {
  const totalGuests = (Number(adults) || 0) + (Number(children) || 0);
  const capacity = (selectedRooms || []).reduce((sum, r) => sum + getRoomCapacity(r), 0);
  const shortBy = Math.max(0, totalGuests - capacity);
  return {
    totalGuests,
    capacity,
    shortBy,
    spare: Math.max(0, capacity - totalGuests),
    isEnough: selectedRooms?.length > 0 && shortBy === 0,
  };
}

/** Estimated (display only) total for the selection. Payment always uses the backend total. */
export function estimateTotal(selectedRooms, nights) {
  const n = Number(nights) > 0 ? Number(nights) : 1;
  return (selectedRooms || []).reduce((sum, r) => sum + (Number(r.pricePerNight) || 0) * n, 0);
}

/** Human readable guest label, e.g. "2 adults, 1 child". */
export function formatGuests(adults, children) {
  const a = Number(adults) || 0;
  const c = Number(children) || 0;
  const parts = [`${a} ${a === 1 ? 'adult' : 'adults'}`];
  if (c > 0) parts.push(`${c} ${c === 1 ? 'child' : 'children'}`);
  return parts.join(', ');
}

/** Formats YYYY-MM-DD as e.g. "Tue, 10 Nov" without timezone drift. */
export function formatStayDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return dateStr || '';
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function safeParse(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* ----------------------- Checkout draft (guest details) ----------------------- */

/** Fields that are safe to keep in sessionStorage while the tab is open. */
export function saveCheckoutDraft(draft) {
  try {
    const safe = {};
    for (const key of ['contactName', 'contactEmail', 'countryCode', 'contactPhone', 'specialRequest']) {
      if (typeof draft[key] === 'string') safe[key] = draft[key];
    }
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(safe));
  } catch {
    // storage unavailable; the form still works
  }
}

export function loadCheckoutDraft() {
  try {
    const parsed = safeParse(sessionStorage.getItem(DRAFT_KEY));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearCheckoutDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

/* ----------------------- Active hold pointer ----------------------- */

/**
 * Remember only the id of the active hold, never prices.
 * On reload the hold is re-fetched from the backend before it is trusted.
 */
export function saveActiveHold(bookingId) {
  try {
    if (bookingId) sessionStorage.setItem(HOLD_KEY, JSON.stringify({ bookingId }));
  } catch {
    // ignore
  }
}

export function loadActiveHold() {
  try {
    const parsed = safeParse(sessionStorage.getItem(HOLD_KEY));
    return parsed?.bookingId ? String(parsed.bookingId) : null;
  } catch {
    return null;
  }
}

export function clearActiveHold() {
  try {
    sessionStorage.removeItem(HOLD_KEY);
  } catch {
    // ignore
  }
}

/** True while a PENDING hold has not yet reached its expiry. */
export function isHoldLive(booking, now = Date.now()) {
  if (!booking || booking.status !== 'PENDING' || !booking.expiresAt) return false;
  return new Date(booking.expiresAt).getTime() > now;
}

const toDateKey = (value) => {
  if (!value) return '';
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
};

/**
 * True when a held booking is for exactly the rooms and dates the guest has selected right now.
 * A leftover hold from an earlier attempt must not drag a new booking straight to the payment step.
 */
export function holdMatchesSelection(booking, roomIds = [], checkIn, checkOut) {
  if (!booking || roomIds.length === 0) return false;
  const lines = booking.bookingRooms || booking.rooms || [];
  const heldIds = lines.map((r) => String(r.roomId ?? r.room?.id ?? r.id)).sort();
  const wantedIds = roomIds.map(String).sort();
  if (heldIds.length !== wantedIds.length || heldIds.some((id, i) => id !== wantedIds[i])) return false;
  return (
    toDateKey(booking.checkInDate ?? booking.checkIn) === toDateKey(checkIn) &&
    toDateKey(booking.checkOutDate ?? booking.checkOut) === toDateKey(checkOut)
  );
}

/** Validation for the guest details form. Returns an object of field errors (empty when valid). */
export function validateGuestDetails({ contactName, contactEmail, countryCode, contactPhone }) {
  const errors = {};
  if (!String(contactName || '').trim()) errors.name = 'Enter the name of the primary guest.';
  const email = String(contactEmail || '').trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  const digits = String(contactPhone || '').replace(/\D/g, '');
  if (!digits) {
    errors.phone = 'Enter a mobile number.';
  } else if (countryCode === '+91') {
    if (digits.length !== 10) errors.phone = 'Enter a 10-digit Indian mobile number.';
    else if (!/^[6-9]/.test(digits)) errors.phone = 'Indian mobile numbers start with 6, 7, 8 or 9.';
  } else if (digits.length < 7 || digits.length > 14) {
    errors.phone = 'Enter a phone number with 7 to 14 digits.';
  }
  return errors;
}

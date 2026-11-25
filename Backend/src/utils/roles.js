/**
 * Central role definitions.
 *
 * CUSTOMER     – books online for themselves.
 * RECEPTIONIST – front-desk staff: walk-in/phone bookings, desk payments, check-in/out, booking lookup.
 *                No refunds, pricing, lodge/room configuration, analytics or staff management.
 * ADMIN        – everything.
 */
export const ROLES = Object.freeze({
  CUSTOMER: "CUSTOMER",
  ADMIN: "ADMIN",
  RECEPTIONIST: "RECEPTIONIST",
});

export const ALL_ROLES = Object.freeze(Object.values(ROLES));

/** Roles that work the front desk and may see every booking. */
export const STAFF_ROLES = Object.freeze([ROLES.ADMIN, ROLES.RECEPTIONIST]);

/** Payment methods that can be recorded at the desk (never go through Razorpay). */
export const OFFLINE_PAYMENT_METHODS = Object.freeze(["CASH", "UPI", "CARD", "BANK_TRANSFER"]);

export const isValidRole = (role) => typeof role === "string" && ALL_ROLES.includes(role);
export const isAdmin = (user) => user?.role === ROLES.ADMIN;
export const isReceptionist = (user) => user?.role === ROLES.RECEPTIONIST;
export const isStaff = (user) => STAFF_ROLES.includes(user?.role);

/**
 * Shared account that owns front-desk bookings made for guests without an email address.
 * The `.invalid` TLD is reserved (RFC 2606), so nothing is ever delivered there, and the account is created
 * inactive, so it can never log in.
 */
export const WALK_IN_GUEST_EMAIL = "walk-in-guest@frontdesk.invalid";

/** True for an address no notification should ever be sent to. */
export const isUndeliverableEmail = (email) =>
  !email || typeof email !== "string" || email.trim() === "" || email.toLowerCase().endsWith(".invalid");

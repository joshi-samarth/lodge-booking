/**
 * Role helpers shared by routing, navigation and pages.
 * The backend is the authority on permissions; these only decide what the UI shows.
 */
export const ROLES = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  ADMIN: 'ADMIN',
  RECEPTIONIST: 'RECEPTIONIST',
});

export const STAFF_ROLES = Object.freeze([ROLES.ADMIN, ROLES.RECEPTIONIST]);

export const isAdmin = (user) => user?.role === ROLES.ADMIN;
export const isReceptionist = (user) => user?.role === ROLES.RECEPTIONIST;
export const isStaff = (user) => STAFF_ROLES.includes(user?.role);

/** Where each role lands after signing in. */
export function homePathForRole(role) {
  if (role === ROLES.ADMIN) return '/admin';
  if (role === ROLES.RECEPTIONIST) return '/admin/front-desk';
  return '/';
}

export const ROLE_LABELS = Object.freeze({
  [ROLES.ADMIN]: 'Administrator',
  [ROLES.RECEPTIONIST]: 'Receptionist',
  [ROLES.CUSTOMER]: 'Guest',
});

/** Payment methods the front desk can record. */
export const DESK_PAYMENT_METHODS = Object.freeze([
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
]);

export const PAYMENT_METHOD_LABELS = Object.freeze({
  RAZORPAY: 'Online (Razorpay)',
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
});

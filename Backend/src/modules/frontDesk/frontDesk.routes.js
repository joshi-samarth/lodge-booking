import { Router } from "express";
import { frontDeskController } from "./frontDesk.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { frontDeskLimiter } from "../../middlewares/rateLimiter.middleware.js";
import { createWalkInBookingSchema, recordDeskPaymentSchema } from "./frontDesk.schema.js";
import { STAFF_ROLES } from "../../utils/roles.js";

const router = Router();

/**
 * @route POST /front-desk/bookings
 * @desc Book rooms for a walk-in / phone guest; pay now (cash, UPI, card, bank transfer) or pay later
 * @access Private (ADMIN, RECEPTIONIST)
 */
router.post(
  "/bookings",
  authenticate,
  authorizeRoles(...STAFF_ROLES),
  frontDeskLimiter,
  validateRequest(createWalkInBookingSchema),
  frontDeskController.createWalkInBooking
);

/**
 * @route POST /front-desk/bookings/:bookingId/payments
 * @desc Record the desk payment for a "pay later" front-desk booking
 * @access Private (ADMIN, RECEPTIONIST)
 */
router.post(
  "/bookings/:bookingId/payments",
  authenticate,
  authorizeRoles(...STAFF_ROLES),
  frontDeskLimiter,
  validateRequest(recordDeskPaymentSchema),
  frontDeskController.recordDeskPayment
);

export default router;

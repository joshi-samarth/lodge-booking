import { Router } from "express";
import { bookingController } from "./booking.controller.js";
import { paymentController } from "../payment/payment.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  createBookingSchema,
  getUserBookingsSchema,
  getAdminBookingsSchema,
  getBookingDetailsSchema,
  cancelBookingSchema,
} from "./booking.schema.js";
import { createPaymentOrderSchema } from "../payment/payment.schema.js";

const router = Router();

/**
 * @route POST /bookings
 * @desc Create atomic reservation hold for one or more physical rooms
 * @access Private (Authenticated CUSTOMER or ADMIN)
 */
router.post(
  "/",
  authenticate,
  validateRequest(createBookingSchema),
  bookingController.createBooking
);

/**
 * @route GET /bookings/me
 * @desc List authenticated user's own bookings
 * @access Private (Authenticated CUSTOMER)
 */
router.get(
  "/me",
  authenticate,
  validateRequest(getUserBookingsSchema),
  bookingController.getUserBookings
);

/**
 * @route GET /bookings/admin
 * @desc List all lodge bookings for admin management
 * @access Private (ADMIN only)
 */
router.get(
  "/admin",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(getAdminBookingsSchema),
  bookingController.getAdminBookings
);

/**
 * @route GET /bookings/:bookingId
 * @desc Get single booking details (Customer own booking / Admin any)
 * @access Private (Authenticated CUSTOMER or ADMIN)
 */
router.get(
  "/:bookingId",
  authenticate,
  validateRequest(getBookingDetailsSchema),
  bookingController.getBookingDetails
);

/**
 * @route GET /bookings/:bookingId/cancellation-preview
 * @desc Preview cancellation policy evaluation & refund estimation
 * @access Private (Authenticated CUSTOMER or ADMIN)
 */
router.get(
  "/:bookingId/cancellation-preview",
  authenticate,
  validateRequest(getBookingDetailsSchema),
  bookingController.getCancellationPreview
);

/**
 * @route POST /bookings/:bookingId/payment-order
 * @desc Create Razorpay payment order for booking
 * @access Private (Authenticated CUSTOMER or ADMIN)
 */
router.post(
  "/:bookingId/payment-order",
  authenticate,
  validateRequest(createPaymentOrderSchema),
  paymentController.createPaymentOrder
);

/**
 * @route POST /bookings/:bookingId/cancel
 * @desc Cancel booking and release inventory
 * @access Private (Authenticated CUSTOMER or ADMIN)
 */
router.post(
  "/:bookingId/cancel",
  authenticate,
  validateRequest(cancelBookingSchema),
  bookingController.cancelBooking
);

export default router;

import { Router } from "express";
import { bookingController } from "./booking.controller.js";
import { paymentController } from "../payment/payment.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { bookingLimiter, paymentLimiter } from "../../middlewares/rateLimiter.middleware.js";
import {
  createBookingSchema,
  getUserBookingsSchema,
  getAdminBookingsSchema,
  getBookingDetailsSchema,
  cancelBookingSchema,
  checkInBookingSchema,
  checkOutBookingSchema,
  noShowBookingSchema,
} from "./booking.schema.js";
import { createPaymentOrderSchema } from "../payment/payment.schema.js";

const router = Router();
export const adminBookingRouter = Router();

/**
 * @route POST /bookings
 * @desc Create atomic reservation hold for one or more physical rooms
 * @access Private (Authenticated CUSTOMER or ADMIN)
 */
router.post(
  "/",
  authenticate,
  bookingLimiter,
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
 * @route POST /bookings/admin/:bookingId/check-in
 * @desc Check in guest(s) for a confirmed booking
 * @access Private (ADMIN only)
 */
router.post(
  "/admin/:bookingId/check-in",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(checkInBookingSchema),
  bookingController.checkInBooking
);

/**
 * @route POST /bookings/admin/:bookingId/check-out
 * @desc Check out guest(s) for a booking
 * @access Private (ADMIN only)
 */
router.post(
  "/admin/:bookingId/check-out",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(checkOutBookingSchema),
  bookingController.checkOutBooking
);

/**
 * @route POST /bookings/admin/:bookingId/no-show
 * @desc Mark confirmed booking as no-show
 * @access Private (ADMIN only)
 */
router.post(
  "/admin/:bookingId/no-show",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(noShowBookingSchema),
  bookingController.noShowBooking
);

/**
 * Routes mounted at /admin
 */
adminBookingRouter.get(
  "/bookings",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(getAdminBookingsSchema),
  bookingController.getAdminBookings
);

adminBookingRouter.post(
  "/bookings/:bookingId/check-in",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(checkInBookingSchema),
  bookingController.checkInBooking
);

adminBookingRouter.post(
  "/bookings/:bookingId/check-out",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(checkOutBookingSchema),
  bookingController.checkOutBooking
);

adminBookingRouter.post(
  "/bookings/:bookingId/no-show",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(noShowBookingSchema),
  bookingController.noShowBooking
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
 * @route GET /bookings/:bookingId/confirmation-pdf
 * @desc Download confirmed booking confirmation PDF
 * @access Private (Authenticated CUSTOMER or ADMIN)
 */
router.get(
  "/:bookingId/confirmation-pdf",
  authenticate,
  validateRequest(getBookingDetailsSchema),
  bookingController.downloadConfirmationPdf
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
  paymentLimiter,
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

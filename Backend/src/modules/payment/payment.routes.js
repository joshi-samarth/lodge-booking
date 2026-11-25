import { Router } from "express";
import { paymentController } from "./payment.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { paymentLimiter } from "../../middlewares/rateLimiter.middleware.js";
import {
  verifyPaymentSchema,
  webhookSchema,
  adminRefundSchema,
  reconcileSchema,
} from "./payment.schema.js";

const paymentRouter = Router();
const webhookRouter = Router();
const adminPaymentRouter = Router();

/**
 * @route POST /payments/verify
 * @desc Verify Razorpay checkout signature and confirm booking atomically
 * @access Private (Authenticated CUSTOMER)
 */
paymentRouter.post(
  "/verify",
  authenticate,
  authorizeRoles("CUSTOMER", "ADMIN"),
  paymentLimiter,
  validateRequest(verifyPaymentSchema),
  paymentController.verifyPayment
);

/**
 * @route POST /payments/failure
 * @desc Record a failed payment attempt (hold is kept so the guest can retry; it expires on its own)
 * @access Private (Authenticated CUSTOMER)
 */
paymentRouter.post(
  "/failure",
  authenticate,
  authorizeRoles("CUSTOMER", "ADMIN"),
  paymentController.recordPaymentFailure
);

/**
 * @route POST /webhooks/razorpay
 * @desc Razorpay webhook listener for payment/refund events
 * @access Public (Signature verified via rawBody)
 */
webhookRouter.post(
  "/razorpay",
  validateRequest(webhookSchema),
  paymentController.handleRazorpayWebhook
);

/**
 * @route POST /admin/bookings/:bookingId/refund
 * @desc Process admin refund via Razorpay (online payments) or settle an offline refund by hand (cash/UPI/card/bank)
 * @access Private (ADMIN only). Receptionists can never move money out.
 */
adminPaymentRouter.post(
  "/bookings/:bookingId/refund",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(adminRefundSchema),
  paymentController.processRefund
);

/**
 * @route POST /admin/payments/reconcile
 * @desc Reconcile payment statuses with Razorpay provider
 * @access Private (ADMIN only)
 */
adminPaymentRouter.post(
  "/payments/reconcile",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(reconcileSchema),
  paymentController.reconcilePayments
);

export { paymentRouter, webhookRouter, adminPaymentRouter };

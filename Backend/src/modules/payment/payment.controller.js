import { paymentService } from "./payment.service.js";

export class PaymentController {
  /**
   * POST /bookings/:bookingId/payment-order
   * Create or retrieve Razorpay payment order for booking hold
   */
  async createPaymentOrder(req, res, next) {
    try {
      const { bookingId } = req.params;
      const result = await paymentService.createPaymentOrder({
        userId: req.user.id,
        userRole: req.user.role,
        bookingId,
      });

      return res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  /**
   * POST /payments/verify
   * Verify Razorpay checkout signature and confirm booking atomically
   */
  async verifyPayment(req, res, next) {
    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
      const result = await paymentService.verifyCheckoutPayment({
        userId: req.user.id,
        userRole: req.user.role,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
      });

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  /**
   * POST /payments/failure
   * Record a failed payment attempt. The hold and the open order are kept so the guest can retry.
   */
  async recordPaymentFailure(req, res, next) {
    try {
      const { razorpay_order_id, error_description } = req.body;
      const result = await paymentService.recordPaymentFailure({
        providerOrderId: razorpay_order_id,
        errorDescription: error_description,
        actor: { id: req.user.id, role: req.user.role },
      });

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  /**
   * POST /webhooks/razorpay
   * Public webhook endpoint for Razorpay payment/refund notifications
   */
  async handleRazorpayWebhook(req, res, next) {
    try {
      const signature = req.headers["x-razorpay-signature"];
      const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body));
      const webhookEventId = req.headers["x-razorpay-event-id"];

      const result = await paymentService.processRazorpayWebhook({
        rawBody,
        signature,
        payload: req.body,
        webhookEventId,
      });

      return res.status(200).json({
        status: "ok",
        received: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  /**
   * POST /admin/bookings/:bookingId/refund
   * Execute admin refund via Razorpay and internal ledger
   */
  async processRefund(req, res, next) {
    try {
      const { bookingId } = req.params;
      const { amount, reason, discretionary, payoutReference } = req.body || {};

      const result = await paymentService.processAdminRefund({
        adminId: req.user.id,
        bookingId,
        refundAmount: amount,
        discretionary,
        payoutReference,
        reason,
      });

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  /**
   * POST /admin/payments/reconcile
   * Reconcile payment states against provider
   */
  async reconcilePayments(req, res, next) {
    try {
      const { bookingId } = req.body || {};
      const result = await paymentService.reconcilePayments({
        adminId: req.user.id,
        bookingId,
        lookupOnly: req.body?.lookupOnly === true,
      });

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }
}

export const paymentController = new PaymentController();

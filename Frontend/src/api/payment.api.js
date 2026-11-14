import { apiClient } from './axios.js';

export const paymentApi = {
  /**
   * Create or retrieve Razorpay payment order for booking hold (POST /bookings/:bookingId/payment-order)
   * @param {string} bookingId
   */
  async createPaymentOrder(bookingId) {
    const response = await apiClient.post(`/bookings/${bookingId}/payment-order`);
    return response.data;
  },

  /**
   * Verify Razorpay checkout signature and confirm booking atomically (POST /payments/verify)
   * @param {Object} data { razorpay_order_id, razorpay_payment_id, razorpay_signature }
   */
  async verifyPayment(data) {
    const response = await apiClient.post('/payments/verify', data);
    return response.data;
  },

  /**
   * Report a failed payment attempt (POST /payments/failure). The hold is kept so the guest can retry.
   * @param {Object} data { razorpay_order_id, error_description }
   */
  async recordPaymentFailure(data) {
    const response = await apiClient.post('/payments/failure', data);
    return response.data;
  },

  /**
   * Process admin refund via Razorpay & update ledger (POST /admin/bookings/:bookingId/refund)
   * @param {string} bookingId
   * @param {Object} data { amount, reason }
   */
  async processAdminRefund(bookingId, data = {}) {
    const response = await apiClient.post(`/admin/bookings/${bookingId}/refund`, data);
    return response.data;
  },

  /**
   * Reconcile payment statuses with Razorpay provider (POST /admin/payments/reconcile)
   * @param {Object} [data] { bookingId }
   */
  async reconcilePayments(data = {}) {
    const response = await apiClient.post('/admin/payments/reconcile', data);
    return response.data;
  },
};


import { apiClient } from './axios.js';

export const bookingApi = {
  /**
   * Create an atomic reservation hold (POST /bookings)
   * @param {Object} data { checkIn, checkOut, roomIds, guestCount, contactName, contactPhone, contactEmail, specialRequest }
   * @param {string} [idempotencyKey]
   */
  async createBooking(data, idempotencyKey = null) {
    const headers = {};
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    const response = await apiClient.post('/bookings', data, { headers });
    return response.data;
  },

  /**
   * Get single booking details (GET /bookings/:bookingId)
   * @param {string} bookingId
   */
  async getBookingDetails(bookingId) {
    const response = await apiClient.get(`/bookings/${bookingId}`);
    return response.data;
  },

  /**
   * List customer's own bookings (GET /bookings/me)
   * @param {Object} params { page, limit, status }
   */
  async getUserBookings(params = {}) {
    const response = await apiClient.get('/bookings/me', { params });
    return response.data;
  },

  /**
   * List all lodge bookings for admin management (GET /bookings/admin)
   * @param {Object} params { page, limit, status, search }
   */
  async getAdminBookings(params = {}) {
    const response = await apiClient.get('/bookings/admin', { params });
    return response.data;
  },

  /**
   * Preview cancellation eligibility & refund calculations (GET /bookings/:bookingId/cancellation-preview)
   * @param {string} bookingId
   */
  async getCancellationPreview(bookingId) {
    const response = await apiClient.get(`/bookings/${bookingId}/cancellation-preview`);
    return response.data;
  },

  /**
   * Cancel booking and release physical room inventory (POST /bookings/:bookingId/cancel)
   * @param {string} bookingId
   * @param {Object} [data] { reason }
   */
  async cancelBooking(bookingId, data = {}) {
    const response = await apiClient.post(`/bookings/${bookingId}/cancel`, data);
    return response.data;
  },
};


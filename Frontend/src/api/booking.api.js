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

  /**
   * Check in guest(s) for a confirmed booking (POST /admin/bookings/:bookingId/check-in)
   * @param {string} bookingId
   * @param {Object} [data] { roomIds }
   */
  async checkInBooking(bookingId, data = {}) {
    const response = await apiClient.post(`/admin/bookings/${bookingId}/check-in`, data);
    return response.data;
  },

  /**
   * Check out guest(s) for a booking (POST /admin/bookings/:bookingId/check-out)
   * @param {string} bookingId
   * @param {Object} [data] { roomIds }
   */
  async checkOutBooking(bookingId, data = {}) {
    const response = await apiClient.post(`/admin/bookings/${bookingId}/check-out`, data);
    return response.data;
  },

  /**
   * Mark confirmed booking as no-show (POST /admin/bookings/:bookingId/no-show)
   * @param {string} bookingId
   * @param {Object} [data] { reason }
   */
  async noShowBooking(bookingId, data = {}) {
    const response = await apiClient.post(`/admin/bookings/${bookingId}/no-show`, data);
    return response.data;
  },

  /**
   * Download authoritative booking confirmation PDF (GET /bookings/:bookingId/confirmation-pdf)
   * @param {string} bookingId
   * @param {string} [bookingNumber]
   */
  async downloadConfirmationPdf(bookingId, bookingNumber) {
    const response = await apiClient.get(`/bookings/${bookingId}/confirmation-pdf`, {
      responseType: 'blob',
    });

    const blob = new Blob([response.data], { type: 'application/pdf' });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;

    const safeNumber = String(bookingNumber || bookingId).replace(/[^a-zA-Z0-9_-]/g, '');
    link.setAttribute('download', `Booking-${safeNumber}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);
    return true;
  },
};



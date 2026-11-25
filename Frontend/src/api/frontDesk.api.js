import { apiClient } from './axios.js';

export const frontDeskApi = {
  /**
   * Book rooms for a walk-in / phone guest (POST /front-desk/bookings)
   * @param {Object} data { checkIn, checkOut, roomIds, guestCount, guestName, guestPhone, guestEmail?,
   *   specialRequest?, paymentMode: 'PAY_NOW'|'PAY_LATER', paymentMethod?, paymentReference? }
   */
  async createWalkInBooking(data) {
    const response = await apiClient.post('/front-desk/bookings', data);
    return response.data;
  },

  /**
   * Record the desk payment for a pay-later front-desk booking (POST /front-desk/bookings/:id/payments)
   * @param {string} bookingId
   * @param {Object} data { method, amount, referenceNumber? }
   */
  async recordDeskPayment(bookingId, data) {
    const response = await apiClient.post(`/front-desk/bookings/${bookingId}/payments`, data);
    return response.data;
  },
};

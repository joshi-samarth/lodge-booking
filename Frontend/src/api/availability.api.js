import { apiClient } from './axios.js';

export const availabilityApi = {
  /**
   * Search date-based physical room availability.
   * Public endpoint GET /availability
   * @param {Object} params { checkIn, checkOut, adults, children, roomTypeId, lodgeId, page, limit }
   */
  async getAvailability(params = {}) {
    const response = await apiClient.get('/availability', { params });
    return response.data;
  },
};

import { apiClient } from './axios.js';

export const availabilityApi = {
  // Only a complete result can be used to release rooms from a selection.
  async getAllAvailableRooms(params) {
    const first = await availabilityApi.getAvailability({ ...params, page: 1, limit: 100 });
    const rooms = [...first.data.rooms];
    const pages = first.data.pagination.totalPages;
    for (let page = 2; page <= pages; page++) {
      const next = await availabilityApi.getAvailability({ ...params, page, limit: 100 });
      rooms.push(...next.data.rooms);
    }
    return { ...first, data: { ...first.data, rooms } };
  },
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

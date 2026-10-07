import { apiClient } from './axios.js';

export const roomTypeApi = {
  /**
   * Get room types for a lodge
   */
  async getRoomTypesByLodge(lodgeId) {
    const response = await apiClient.get(`/lodges/${lodgeId}/room-types`);
    return response.data;
  },

  /**
   * Create room type category (ADMIN)
   */
  async createRoomType(lodgeId, data) {
    const response = await apiClient.post(`/lodges/${lodgeId}/room-types`, data);
    return response.data;
  },

  /**
   * Update room type (ADMIN)
   */
  async updateRoomType(id, data) {
    const response = await apiClient.patch(`/room-types/${id}`, data);
    return response.data;
  },

  /**
   * Delete room type (ADMIN)
   */
  async deleteRoomType(id) {
    const response = await apiClient.delete(`/room-types/${id}`);
    return response.data;
  },
};

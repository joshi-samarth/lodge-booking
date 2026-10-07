import { apiClient } from './axios.js';

export const roomBlockApi = {
  /**
   * Get all scheduled maintenance blocks for a physical room
   */
  async getRoomBlocks(roomId) {
    const response = await apiClient.get(`/rooms/${roomId}/blocks`);
    return response.data;
  },

  /**
   * Create a new room maintenance block (ADMIN)
   */
  async createRoomBlock(roomId, data) {
    const response = await apiClient.post(`/rooms/${roomId}/blocks`, data);
    return response.data;
  },

  /**
   * Update an existing room maintenance block (ADMIN)
   */
  async updateRoomBlock(id, data) {
    const response = await apiClient.patch(`/room-blocks/${id}`, data);
    return response.data;
  },

  /**
   * Delete a room maintenance block (ADMIN)
   */
  async deleteRoomBlock(id) {
    const response = await apiClient.delete(`/room-blocks/${id}`);
    return response.data;
  },
};

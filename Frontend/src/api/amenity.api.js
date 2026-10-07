import { apiClient } from './axios.js';

export const amenityApi = {
  /**
   * Get all global amenities
   */
  async getAllAmenities() {
    const response = await apiClient.get('/amenities');
    return response.data;
  },

  /**
   * Create global amenity (ADMIN)
   */
  async createAmenity(data) {
    const response = await apiClient.post('/amenities', data);
    return response.data;
  },

  /**
   * Update amenity (ADMIN)
   */
  async updateAmenity(id, data) {
    const response = await apiClient.patch(`/amenities/${id}`, data);
    return response.data;
  },

  /**
   * Delete amenity safely (ADMIN)
   */
  async deleteAmenity(id) {
    const response = await apiClient.delete(`/amenities/${id}`);
    return response.data;
  },
};

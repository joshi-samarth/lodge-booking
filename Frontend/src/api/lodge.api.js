import { apiClient } from './axios.js';

export const lodgeApi = {
  /**
   * Get list of lodges
   */
  async getLodges() {
    const response = await apiClient.get('/lodges');
    return response.data;
  },

  async getAllLodges() {
    return this.getLodges();
  },

  /**
   * Get single lodge by ID
   */
  async getLodgeById(id) {
    const response = await apiClient.get(`/lodges/${id}`);
    return response.data;
  },

  /**
   * Create initial lodge (ADMIN)
   */
  async createLodge(data) {
    const response = await apiClient.post('/lodges', data);
    return response.data;
  },

  /**
   * Update lodge details (ADMIN)
   */
  async updateLodge(id, data) {
    const response = await apiClient.patch(`/lodges/${id}`, data);
    return response.data;
  },

  /**
   * Get amenities assigned to a lodge
   */
  async getLodgeAmenities(lodgeId) {
    const response = await apiClient.get(`/lodges/${lodgeId}/amenities`);
    return response.data;
  },

  /**
   * Replace complete lodge amenity assignment (ADMIN)
   */
  async updateLodgeAmenities(lodgeId, amenityIds) {
    const response = await apiClient.put(`/lodges/${lodgeId}/amenities`, { amenityIds });
    return response.data;
  },
};

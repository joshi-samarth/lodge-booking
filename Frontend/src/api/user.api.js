import { apiClient } from './axios.js';

export const userApi = {
  /**
   * Get safe profile of currently authenticated user
   */
  async getProfile() {
    const response = await apiClient.get('/users/me');
    return response.data;
  },

  /**
   * Update profile fields (name, phone)
   * @param {Object} data - { name?, phone? }
   */
  async updateProfile(data) {
    const response = await apiClient.patch('/users/me', data);
    return response.data;
  },
};

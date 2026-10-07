import { apiClient } from './axios.js';

export const cancellationRuleApi = {
  /**
   * Get cancellation rules for a lodge (Public/Admin)
   */
  async getCancellationRules(lodgeId) {
    const response = await apiClient.get(`/lodges/${lodgeId}/cancellation-rules`);
    return response.data;
  },

  /**
   * Create a cancellation rule (ADMIN)
   */
  async createCancellationRule(lodgeId, data) {
    const response = await apiClient.post(`/lodges/${lodgeId}/cancellation-rules`, data);
    return response.data;
  },

  /**
   * Update a cancellation rule (ADMIN)
   */
  async updateCancellationRule(id, data) {
    const response = await apiClient.patch(`/cancellation-rules/${id}`, data);
    return response.data;
  },

  /**
   * Delete a cancellation rule (ADMIN)
   */
  async deleteCancellationRule(id) {
    const response = await apiClient.delete(`/cancellation-rules/${id}`);
    return response.data;
  },

  /**
   * Evaluate cancellation policy threshold for testing (ADMIN)
   */
  async previewCancellationRule(lodgeId, { checkInDate, cancellationTime }) {
    const response = await apiClient.post(`/lodges/${lodgeId}/cancellation-rules/preview`, {
      checkInDate,
      cancellationTime,
    });
    return response.data;
  },
};

import { apiClient } from './axios.js';

export const reviewApi = {
  /**
   * Submit a new review for a completed booking (POST /reviews)
   * @param {Object} data { bookingId, rating, title, body }
   */
  async createReview(data) {
    const response = await apiClient.post('/reviews', data);
    return response.data;
  },

  /**
   * Get current user's own reviews (GET /reviews/me)
   * @param {Object} params { page, limit }
   */
  async getUserReviews(params = {}) {
    const response = await apiClient.get('/reviews/me', { params });
    return response.data;
  },

  /**
   * Update an existing review (PATCH /reviews/:id)
   * @param {string} reviewId
   * @param {Object} data { rating, title, body }
   */
  async updateReview(reviewId, data) {
    const response = await apiClient.patch(`/reviews/${reviewId}`, data);
    return response.data;
  },

  /**
   * Delete a review (DELETE /reviews/:id)
   * @param {string} reviewId
   */
  async deleteReview(reviewId) {
    const response = await apiClient.delete(`/reviews/${reviewId}`);
    return response.data;
  },

  /**
   * Get published reviews for a lodge (GET /lodges/:lodgeId/reviews)
   * @param {string} lodgeId
   * @param {Object} params { page, limit, minRating }
   */
  async getLodgeReviews(lodgeId, params = {}) {
    const response = await apiClient.get(`/lodges/${lodgeId}/reviews`, { params });
    return response.data;
  },

  /**
   * Get rating summary for a lodge (GET /lodges/:lodgeId/reviews/summary)
   * @param {string} lodgeId
   */
  async getLodgeRatingSummary(lodgeId) {
    const response = await apiClient.get(`/lodges/${lodgeId}/reviews/summary`);
    return response.data;
  },
};

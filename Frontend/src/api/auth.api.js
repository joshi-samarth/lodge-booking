import { apiClient } from './axios.js';

export const authApi = {
  /**
   * Register a new user
   * @param {Object} data - { name, email, password, phone? }
   */
  async register(data) {
    const response = await apiClient.post('/auth/register', data);
    return response.data;
  },

  /**
   * Verify user email using 6-digit OTP code
   * @param {Object} data - { email, otp }
   */
  async verifyEmail(data) {
    const response = await apiClient.post('/auth/verify-email', data);
    return response.data;
  },

  /**
   * Resend email verification OTP
   * @param {Object} data - { email }
   */
  async resendOtp(data) {
    const response = await apiClient.post('/auth/resend-otp', data);
    return response.data;
  },

  /**
   * Authenticate user with email and password
   * @param {Object} data - { email, password }
   */
  async login(data) {
    const response = await apiClient.post('/auth/login', data);
    return response.data;
  },

  /**
   * Authenticate user using Google credential ID token
   * @param {Object} data - { credential }
   */
  async googleLogin(data) {
    const response = await apiClient.post('/auth/google', data);
    return response.data;
  },

  /**
   * Refresh short-lived access token using HttpOnly refresh cookie
   */
  async refresh() {
    const response = await apiClient.post('/auth/refresh');
    return response.data;
  },

  /**
   * Fetch current authenticated user profile
   * @param {string} [accessToken] - Optional Bearer access token for manual calls
   */
  async getMe(accessToken) {
    const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
    const response = await apiClient.get('/auth/me', { headers });
    return response.data;
  },

  /**
   * Revoke session and clear refresh cookie
   */
  async logout() {
    const response = await apiClient.post('/auth/logout');
    return response.data;
  },

  /**
   * Request password reset OTP email
   * @param {Object} data - { email }
   */
  async forgotPassword(data) {
    const response = await apiClient.post('/auth/forgot-password', data);
    return response.data;
  },

  /**
   * Reset user password with valid OTP
   * @param {Object} data - { email, otp, newPassword }
   */
  async resetPassword(data) {
    const response = await apiClient.post('/auth/reset-password', data);
    return response.data;
  },
};

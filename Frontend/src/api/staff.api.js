import { apiClient } from './axios.js';

/** Receptionist account management (ADMIN only) */
export const staffApi = {
  async listStaff() {
    const response = await apiClient.get('/admin/staff');
    return response.data;
  },

  /** @param {Object} data { name, email, phone?, password } */
  async createStaff(data) {
    const response = await apiClient.post('/admin/staff', data);
    return response.data;
  },

  /** @param {Object} data { name?, phone?, isActive? } */
  async updateStaff(id, data) {
    const response = await apiClient.patch(`/admin/staff/${id}`, data);
    return response.data;
  },

  /** Permanent removal; refused (409) once the receptionist has handled bookings or payments */
  async deleteStaff(id) {
    const response = await apiClient.delete(`/admin/staff/${id}`);
    return response.data;
  },

  async resetPassword(id, newPassword) {
    const response = await apiClient.post(`/admin/staff/${id}/reset-password`, { newPassword });
    return response.data;
  },
};

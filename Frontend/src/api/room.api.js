import { apiClient } from './axios.js';

/**
 * Page size that returns every room of the lodge in one request (the backend caps `limit` at 50).
 * Without it the API answers with its default page of 10, and pages that list "all rooms" silently
 * leave out rooms 11 and up.
 */
export const ALL_ROOMS_LIMIT = 50;

export const roomApi = {
  /**
   * Get all physical rooms (Public/Admin filter)
   */
  async getRooms(params = {}) {
    const response = await apiClient.get('/rooms', { params });
    return response.data;
  },

  /**
   * Get physical rooms for a lodge
   */
  async getRoomsByLodge(lodgeId, params = {}) {
    const response = await apiClient.get(`/lodges/${lodgeId}/rooms`, { params });
    return response.data;
  },

  /**
   * Get single physical room details
   */
  async getRoomById(id) {
    const response = await apiClient.get(`/rooms/${id}`);
    return response.data;
  },

  /**
   * Create physical room (ADMIN)
   */
  async createRoom(lodgeId, data) {
    const response = await apiClient.post(`/lodges/${lodgeId}/rooms`, data);
    return response.data;
  },

  /**
   * Update physical room details (ADMIN)
   */
  async updateRoom(id, data) {
    const response = await apiClient.patch(`/rooms/${id}`, data);
    return response.data;
  },

  /**
   * Update room status (ADMIN)
   */
  async updateRoomStatus(id, status) {
    const response = await apiClient.patch(`/rooms/${id}/status`, { status });
    return response.data;
  },

  /**
   * Delete physical room safely (ADMIN)
   */
  async deleteRoom(id) {
    const response = await apiClient.delete(`/rooms/${id}`);
    return response.data;
  },

  /**
   * Get amenities assigned to a room
   */
  async getRoomAmenities(roomId) {
    const response = await apiClient.get(`/rooms/${roomId}/amenities`);
    return response.data;
  },

  /**
   * Replace complete room amenity assignment (ADMIN)
   */
  async updateRoomAmenities(roomId, amenityIds) {
    const response = await apiClient.put(`/rooms/${roomId}/amenities`, { amenityIds });
    return response.data;
  },
};

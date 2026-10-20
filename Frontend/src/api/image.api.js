import { apiClient } from './axios.js';

function toFormData(data) {
  if (data instanceof FormData) {
    return data;
  }
  const formData = new FormData();
  const files = Array.isArray(data) ? data : [data];
  files.forEach((file) => {
    if (file) {
      formData.append('images', file);
    }
  });
  return formData;
}

export const imageApi = {
  /**
   * Get public/admin image gallery for a lodge
   */
  async getLodgeImages(lodgeId) {
    const response = await apiClient.get(`/lodges/${lodgeId}/images`);
    return response.data;
  },

  /**
   * Upload images for a lodge (ADMIN)
   */
  async uploadLodgeImages(lodgeId, data, onUploadProgress) {
    const formData = toFormData(data);
    const response = await apiClient.post(`/lodges/${lodgeId}/images`, formData, {
      headers: {
        'Content-Type': undefined,
      },
      onUploadProgress,
    });
    return response.data;
  },

  /**
   * Get image gallery for a physical room
   */
  async getRoomImages(roomId) {
    const response = await apiClient.get(`/rooms/${roomId}/images`);
    return response.data;
  },

  /**
   * Upload images for a physical room (ADMIN)
   */
  async uploadRoomImages(roomId, data, onUploadProgress) {
    const formData = toFormData(data);
    const response = await apiClient.post(`/rooms/${roomId}/images`, formData, {
      headers: {
        'Content-Type': undefined,
      },
      onUploadProgress,
    });
    return response.data;
  },

  /**
   * Mark an image as primary for its owner (ADMIN)
   */
  async setPrimaryImage(imageId) {
    const response = await apiClient.patch(`/images/${imageId}/primary`);
    return response.data;
  },

  /**
   * Reorder image list for a lodge or room (ADMIN)
   */
  async reorderImages({ ownerType, ownerId, imageIds }) {
    const response = await apiClient.put('/images/reorder', {
      ownerType,
      ownerId,
      imageIds,
    });
    return response.data;
  },

  /**
   * Delete an image safely (ADMIN)
   */
  async deleteImage(imageId) {
    const response = await apiClient.delete(`/images/${imageId}`);
    return response.data;
  },
};

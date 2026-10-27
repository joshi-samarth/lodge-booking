import axios from 'axios';
import { getAccessToken, setAccessToken, clearAccessToken, notifyAuthFailure } from './tokenStore.js';

const baseURL = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/api';

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Single-flight refresh lock / shared promise
let refreshPromise = null;

/**
 * Performs a single-flight token refresh request.
 * If multiple requests call this concurrently, all await the same single HTTP request.
 * @returns {Promise<string>} newAccessToken
 */
export async function singleFlightRefresh() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      // Use direct axios call to avoid interceptor recursion
      const response = await axios.post(
        `${baseURL}/auth/refresh`,
        {},
        {
          withCredentials: true,
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      const newAccessToken = response.data?.data?.accessToken;
      if (!newAccessToken) {
        throw new Error('No access token returned from refresh');
      }

      setAccessToken(newAccessToken);
      return newAccessToken;
    } catch (error) {
      clearAccessToken();
      throw error;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

// Attach access token to outgoing API requests
apiClient.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Automatic 401 token refresh & single retry interceptor
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      const url = originalRequest.url || '';
      const isAuthEndpoint =
        url.includes('/auth/login') ||
        url.includes('/auth/google') ||
        url.includes('/auth/register') ||
        url.includes('/auth/refresh') ||
        url.includes('/auth/logout');

      if (!isAuthEndpoint) {
        originalRequest._retry = true;

        try {
          const newToken = await singleFlightRefresh();
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(originalRequest);
        } catch (refreshError) {
          notifyAuthFailure();
          return Promise.reject(refreshError);
        }
      }
    }

    return Promise.reject(error);
  }
);

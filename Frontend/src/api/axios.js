import axios from 'axios';
import { getAccessToken, setAccessToken, clearAccessToken, notifyAuthFailure } from './tokenStore.js';

// Production builds always go through the same-origin /api proxy (Vercel rewrite / nginx) unless VITE_API_URL
// says otherwise. Calling the API domain directly makes the refresh cookie a third-party cookie, which
// browsers block or drop, so the refresh fails with 401 and the user is signed out after 15 minutes.
// VITE_API_BASE_URL (direct backend URL) is only honoured in development.
const baseURL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? '/api' : import.meta.env.VITE_API_BASE_URL) ||
  '/api';

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Single-flight refresh lock / shared promise
let refreshPromise = null;

// Waits before retrying a refresh that failed for a temporary reason (server waking up, 429, network drop)
const TRANSIENT_RETRY_DELAYS_MS = [1000, 2500, 5000];
// Another tab may have rotated the shared refresh cookie a moment ago; one quick retry picks up the new cookie
const COOKIE_RACE_RETRY_DELAY_MS = 400;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * True only when the server explicitly rejected the refresh token (invalid, revoked or expired session).
 * Network errors, timeouts, 429 and 5xx are temporary and must NOT sign the user out.
 * @param {unknown} error
 */
export function isSessionRejection(error) {
  const status = error?.response?.status;
  return status === 401 || status === 403;
}

async function requestRefresh() {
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
  return newAccessToken;
}

async function refreshWithRetry() {
  // A signed-in tab that gets a 401 may just have lost a rotation race with another tab
  const hadSession = Boolean(getAccessToken());
  let cookieRaceRetried = !hadSession;
  let transientAttempts = 0;

  for (;;) {
    try {
      return await requestRefresh();
    } catch (error) {
      if (isSessionRejection(error)) {
        if (!cookieRaceRetried) {
          cookieRaceRetried = true;
          await sleep(COOKIE_RACE_RETRY_DELAY_MS);
          continue;
        }
        throw error;
      }
      if (transientAttempts >= TRANSIENT_RETRY_DELAYS_MS.length) {
        throw error;
      }
      await sleep(TRANSIENT_RETRY_DELAYS_MS[transientAttempts]);
      transientAttempts += 1;
    }
  }
}

/**
 * Performs a single-flight token refresh request.
 * If multiple requests call this concurrently, all await the same single HTTP request.
 * Temporary failures are retried; the session is only cleared when the server rejects the refresh token.
 * @returns {Promise<string>} newAccessToken
 */
export async function singleFlightRefresh() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const newAccessToken = await refreshWithRetry();
      setAccessToken(newAccessToken);
      return newAccessToken;
    } catch (error) {
      if (isSessionRejection(error)) {
        clearAccessToken();
      }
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
          // Only end the session when the server rejected it; a temporary outage keeps the user signed in
          if (isSessionRejection(refreshError)) {
            notifyAuthFailure();
          }
          return Promise.reject(refreshError);
        }
      }
    }

    return Promise.reject(error);
  }
);

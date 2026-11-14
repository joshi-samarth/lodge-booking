let accessToken = null;
let authFailureHandler = null;
const tokenListeners = new Set();

const emitTokenChange = () => {
  tokenListeners.forEach((listener) => {
    try {
      listener(accessToken);
    } catch {
      // A misbehaving subscriber must never break authentication
    }
  });
};

/**
 * Returns the current in-memory access token.
 * @returns {string|null}
 */
export const getAccessToken = () => {
  return accessToken;
};

/**
 * Stores the access token in memory and tells subscribers (e.g. the proactive refresh timer).
 * @param {string|null} token
 */
export const setAccessToken = (token) => {
  accessToken = token || null;
  emitTokenChange();
};

/**
 * Clears the in-memory access token.
 */
export const clearAccessToken = () => {
  setAccessToken(null);
};

/**
 * Subscribe to access token changes. Returns an unsubscribe function.
 * @param {(token: string|null) => void} listener
 */
export const onAccessTokenChange = (listener) => {
  tokenListeners.add(listener);
  return () => tokenListeners.delete(listener);
};

/**
 * Reads the expiry (ms since epoch) from a JWT access token without verifying it.
 * Only used to schedule a refresh in good time; the server still verifies every token.
 * @param {string|null} [token]
 * @returns {number|null}
 */
export const getAccessTokenExpiry = (token = accessToken) => {
  if (!token) return null;
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = JSON.parse(json)?.exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
};

/**
 * Registers a handler to be invoked when authentication fails (e.g. session expired)
 * @param {Function} handler
 */
export const setOnAuthFailure = (handler) => {
  authFailureHandler = handler;
};

/**
 * Notifies registered auth failure handler and clears in-memory token.
 */
export const notifyAuthFailure = () => {
  clearAccessToken();
  if (typeof authFailureHandler === 'function') {
    authFailureHandler();
  }
};

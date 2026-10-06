let accessToken = null;
let authFailureHandler = null;

/**
 * Returns the current in-memory access token.
 * @returns {string|null}
 */
export const getAccessToken = () => {
  return accessToken;
};

/**
 * Stores the access token in memory.
 * @param {string|null} token
 */
export const setAccessToken = (token) => {
  accessToken = token || null;
};

/**
 * Clears the in-memory access token.
 */
export const clearAccessToken = () => {
  accessToken = null;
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
  accessToken = null;
  if (typeof authFailureHandler === 'function') {
    authFailureHandler();
  }
};

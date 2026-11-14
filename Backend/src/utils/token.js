import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { config } from "../config/index.js";

/**
 * Generates a short-lived JWT access token with sub (userId) and role.
 * @param {Object} payload - { sub: string, role: string }
 * @returns {string} JWT access token string
 */
export const generateAccessToken = (payload) => {
  return jwt.sign(payload, config.jwt.accessSecret, {
    algorithm: "HS256",
    expiresIn: config.jwt.accessExpiresIn,
  });
};

/**
 * Verifies a JWT access token.
 * Explicitly pins allowed algorithm to HS256 to prevent algorithm confusion attacks.
 * @param {string} token
 * @returns {Object} Decoded payload
 */
export const verifyAccessToken = (token) => {
  return jwt.verify(token, config.jwt.accessSecret, {
    algorithms: ["HS256"],
  });
};

/**
 * Generates a cryptographically secure opaque refresh token.
 * @returns {string} High-entropy hex string
 */
export const generateRefreshToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

/**
 * Hashes a refresh token using deterministic SHA-256 for storage and lookup.
 * @param {string} token
 * @returns {string} Hex-encoded SHA-256 hash
 */
export const hashRefreshToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

/**
 * Returns configuration options for the HttpOnly refresh token cookie.
 * In production HTTPS with cross-site frontend/backend, SameSite=None and Secure=true are enforced.
 * In development, SameSite=Lax and Secure=false allow standard localhost interactions.
 * The cookie path is configurable (REFRESH_COOKIE_PATH, default "/") so it is also sent when the API is
 * reached through a reverse proxy prefix such as /api.
 * @returns {Object} Cookie options object
 */
export const getRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: config.cookieSecure ? "none" : "lax",
  path: config.refreshToken.cookiePath,
  maxAge: config.refreshToken.expiresInDays * 24 * 60 * 60 * 1000,
});

// Options for clearing the cookie: same attributes as when it was set, minus maxAge
const clearCookieOptions = (path) => {
  const { httpOnly, secure, sameSite } = getRefreshCookieOptions();
  return { httpOnly, secure, sameSite, path };
};

/**
 * Sets the refresh cookie and removes the legacy cookie that older builds stored under path "/auth".
 * A stale cookie with the longer path is sent first by browsers and would shadow the new one,
 * so existing sessions would fail to refresh until it is cleared.
 * @param {import("express").Response} res
 * @param {string} rawRefreshToken
 */
export const setRefreshCookie = (res, rawRefreshToken) => {
  const options = getRefreshCookieOptions();
  // Real cookie first: simple clients (and tests) read the first `refreshToken=` Set-Cookie header
  res.cookie(config.refreshToken.cookieName, rawRefreshToken, options);
  if (options.path !== "/auth") {
    res.clearCookie(config.refreshToken.cookieName, clearCookieOptions("/auth"));
  }
};

/**
 * Clears the refresh cookie (current and legacy path).
 * @param {import("express").Response} res
 */
export const clearRefreshCookie = (res) => {
  const currentPath = getRefreshCookieOptions().path;
  res.clearCookie(config.refreshToken.cookieName, clearCookieOptions(currentPath));
  if (currentPath !== "/auth") {
    res.clearCookie(config.refreshToken.cookieName, clearCookieOptions("/auth"));
  }
};

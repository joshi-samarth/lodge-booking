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
    expiresIn: config.jwt.accessExpiresIn,
  });
};

/**
 * Verifies a JWT access token.
 * @param {string} token
 * @returns {Object} Decoded payload
 */
export const verifyAccessToken = (token) => {
  return jwt.verify(token, config.jwt.accessSecret);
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
 * @returns {Object} Cookie options object
 */
export const getRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: config.nodeEnv === "production",
  sameSite: "lax",
  path: "/",
  maxAge: config.refreshToken.expiresInDays * 24 * 60 * 60 * 1000,
});

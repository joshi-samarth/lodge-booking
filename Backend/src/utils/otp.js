import crypto from "node:crypto";
import { config } from "../config/index.js";

/**
 * Generates a cryptographically secure 6-digit OTP.
 * @returns {string} 6-digit OTP string
 */
export const generateOtp = () => {
  const num = crypto.randomInt(100000, 1000000);
  return num.toString();
};

/**
 * Hashes a raw OTP string using HMAC-SHA256 with the server OTP secret.
 * @param {string} otp
 * @returns {string} Hex-encoded hash
 */
export const hashOtp = (otp) => {
  return crypto
    .createHmac("sha256", config.otpSecret)
    .update(otp)
    .digest("hex");
};

/**
 * Compares a raw OTP against a stored OTP hash in constant time.
 * @param {string} otp
 * @param {string} storedHash
 * @returns {boolean}
 */
export const verifyOtpHash = (otp, storedHash) => {
  if (!otp || !storedHash) return false;
  const hashToCompare = hashOtp(otp);
  const bufA = Buffer.from(hashToCompare, "hex");
  const bufB = Buffer.from(storedHash, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

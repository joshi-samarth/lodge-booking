import argon2 from "argon2";

/**
 * Hashes a plaintext password securely using Argon2id.
 * @param {string} password
 * @returns {Promise<string>}
 */
export const hashPassword = async (password) => {
  return await argon2.hash(password);
};

/**
 * Verifies a plaintext password against a stored Argon2 hash.
 * @param {string} hash
 * @param {string} password
 * @returns {Promise<boolean>}
 */
export const verifyPassword = async (hash, password) => {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
};

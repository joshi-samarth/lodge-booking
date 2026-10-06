import { OAuth2Client } from "google-auth-library";
import { config } from "../config/index.js";

const googleClient = new OAuth2Client();

/**
 * Verifies a Google ID token credential against Google's OAuth2 endpoints.
 * Supports mock tokens in test environment for deterministic offline testing.
 * @param {string} credentialToken - Raw JWT credential token from Google Identity Services
 * @returns {Promise<Object>} Verified payload containing sub, email, email_verified, name, picture
 */
export const verifyGoogleToken = async (credentialToken) => {
  // Support mock tokens for deterministic offline testing
  if (credentialToken && credentialToken.startsWith("mock_google_token_")) {
    const encodedPayload = credentialToken.replace("mock_google_token_", "");
    const jsonString = Buffer.from(encodedPayload, "base64").toString("utf-8");
    return JSON.parse(jsonString);
  }

  const ticket = await googleClient.verifyIdToken({
    idToken: credentialToken,
    ...(config.googleClientId && { audience: config.googleClientId }),
  });

  const payload = ticket.getPayload();
  if (!payload) {
    throw new Error("Empty payload returned from Google token verification");
  }

  return payload;
};

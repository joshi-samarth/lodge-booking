import { OAuth2Client } from "google-auth-library";
import { config } from "../config/index.js";
import { logger } from "./logger.js";
import { maskEmail } from "../services/email.service.js";

const googleClient = new OAuth2Client();

/**
 * Verifies a Google ID token credential against Google's OAuth2 endpoints.
 * Supports mock tokens in test environment for deterministic offline testing.
 * Logs structured verification events without leaking raw Google tokens or secrets.
 * @param {string} credentialToken - Raw JWT credential token from Google Identity Services
 * @returns {Promise<Object>} Verified payload containing sub, email, email_verified, name, picture
 */
export const verifyGoogleToken = async (credentialToken) => {
  const rawToken = (credentialToken || "").trim();
  const sanitizedAudience = (config.googleClientId || "").replace(/^["']|["']$/g, "").trim();

  logger.info(
    {
      event: "auth.google.verification.started",
      audience: sanitizedAudience || "[NOT_CONFIGURED]",
    },
    "Verifying Google ID token credential..."
  );

  // Mock tokens exist for the automated test suite ONLY. They used to be accepted in every environment except
  // "production", so a deployment running with NODE_ENV unset/"development" let anyone sign in as any email
  // (Google sign-in links to an existing account by email, including the admin's).
  if (rawToken && rawToken.startsWith("mock_google_token_")) {
    if (process.env.NODE_ENV !== "test") {
      logger.warn({ event: "auth.google.mock_token_rejected", nodeEnv: process.env.NODE_ENV || "(unset)" }, "Rejected mock Google token outside the test environment");
      throw new Error("Mock Google tokens are only accepted when NODE_ENV=test");
    }
    logger.info(
      { event: "auth.google.verification.success", mode: "mock" },
      "Google ID token verified (mock mode)."
    );
    const encodedPayload = rawToken.replace("mock_google_token_", "");
    const jsonString = Buffer.from(encodedPayload, "base64").toString("utf-8");
    return JSON.parse(jsonString);
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: rawToken,
      ...(sanitizedAudience && { audience: sanitizedAudience }),
    });

    const payload = ticket.getPayload();
    if (!payload) {
      throw new Error("Empty payload returned from Google token verification");
    }

    logger.info(
      {
        event: "auth.google.verification.success",
        sub: payload.sub,
        email: maskEmail(payload.email),
        email_verified: payload.email_verified,
      },
      "Google ID token verified successfully."
    );

    return payload;
  } catch (error) {
    logger.error(
      {
        event: "auth.google.verification.failed",
        audience: config.googleClientId || "[NOT_CONFIGURED]",
        errorCode: error.code,
        errorMessage: error.message,
      },
      "Google ID token verification failed."
    );
    throw error;
  }
};

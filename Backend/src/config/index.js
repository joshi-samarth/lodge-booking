import "dotenv/config";
import { logger } from "../utils/logger.js";

export const config = {
  port: process.env.PORT ? Number(process.env.PORT) : 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  otpSecret: process.env.OTP_SECRET || "default_otp_secret_key_change_in_production",
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || "default_jwt_access_secret_change_in_production",
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  },
  refreshToken: {
    expiresInDays: process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS ? Number(process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS) : 7,
    cookieName: "refreshToken",
  },
  email: {
    from: process.env.EMAIL_FROM || "noreply@lodgebooking.com",
    smtp: {
      host: process.env.SMTP_HOST || process.env.EMAIL_HOST || "",
      port: process.env.SMTP_PORT || process.env.EMAIL_PORT ? Number(process.env.SMTP_PORT || process.env.EMAIL_PORT) : 587,
      user: process.env.SMTP_USER || process.env.EMAIL_USER || "",
      pass: process.env.SMTP_PASS || process.env.EMAIL_PASS || "",
    },
  },
};

/**
 * Validates critical environment configuration at startup
 */
export function validateConfig() {
  const missingVars = [];

  if (!process.env.DATABASE_URL) missingVars.push("DATABASE_URL");
  if (!process.env.OTP_SECRET) missingVars.push("OTP_SECRET");
  if (!process.env.JWT_ACCESS_SECRET) missingVars.push("JWT_ACCESS_SECRET");
  if (!config.googleClientId) missingVars.push("GOOGLE_CLIENT_ID");

  const smtpHost = config.email.smtp.host;
  const smtpUser = config.email.smtp.user;
  const smtpPass = config.email.smtp.pass;

  if (!smtpHost || !smtpUser || !smtpPass) {
    logger.warn(
      {
        hasHost: Boolean(smtpHost),
        hasUser: Boolean(smtpUser),
        hasPass: Boolean(smtpPass),
      },
      "SMTP environment configuration is incomplete. Email notifications will fall back to mock mode."
    );
  } else {
    logger.info(
      {
        host: smtpHost,
        port: config.email.smtp.port,
        user: smtpUser,
        from: config.email.from,
      },
      "SMTP environment configuration loaded."
    );
  }

  if (missingVars.length > 0) {
    logger.warn({ missingVars }, "Some recommended environment variables are missing from .env");
  }
}
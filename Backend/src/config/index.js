import "dotenv/config";
import { logger } from "../utils/logger.js";

/**
 * Safely parses and normalizes a comma-separated list of origins or single origin URLs.
 * Trims whitespace, quotes, removes trailing slashes, validates http/https scheme,
 * and produces exact normalized origin strings (scheme + hostname + optional port).
 *
 * @param {string|string[]} rawOrigins - Comma-separated origin list or array of origins
 * @param {string} [fallbackUrl] - Optional single fallback URL (e.g. FRONTEND_URL)
 * @param {string} [nodeEnv] - Current runtime environment (e.g. process.env.NODE_ENV)
 * @returns {string[]} Normalized list of allowed origins
 */
export function parseAllowedOrigins(rawOrigins, fallbackUrl, nodeEnv = process.env.NODE_ENV) {
  const originsSet = new Set();
  const candidates = [];

  if (Array.isArray(rawOrigins)) {
    candidates.push(...rawOrigins);
  } else if (rawOrigins && typeof rawOrigins === "string") {
    candidates.push(...rawOrigins.split(","));
  }

  if (fallbackUrl && typeof fallbackUrl === "string") {
    candidates.push(...fallbackUrl.split(","));
  }

  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const cleaned = candidate.trim().replace(/^["']|["']$/g, "").trim();
    if (!cleaned) continue;

    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        originsSet.add(parsed.origin);
      }
    } catch {
      // Ignore syntactically invalid URLs safely
    }
  }

  // In non-production environments (development and test), include standard local dev origins
  if (nodeEnv !== "production") {
    const devDefaults = [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:8080",
      "http://127.0.0.1:8080",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ];
    for (const devOrigin of devDefaults) {
      originsSet.add(devOrigin);
    }
  }

  return Array.from(originsSet);
}

/**
 * Checks whether an incoming request Origin is allowed against the trusted list.
 * Performs exact normalized string comparison. Avoids wildcards and permissive substring matches.
 *
 * @param {string} origin - Incoming Origin header value
 * @param {string[]} allowedList - Array of normalized allowed origin strings
 * @returns {boolean} True if origin matches an allowed origin exactly
 */
export function isOriginAllowed(origin, allowedList = []) {
  if (!origin || typeof origin !== "string") return false;
  const cleaned = origin.trim();
  if (!cleaned) return false;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return allowedList.includes(parsed.origin);
  } catch {
    return false;
  }
}

const nodeEnv = process.env.NODE_ENV || "development";
const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/^["']|["']$/g, "").trim();
const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS, frontendUrl, nodeEnv);

const cookieSecureEnv = process.env.COOKIE_SECURE;
const cookieSecure = cookieSecureEnv !== undefined
  ? cookieSecureEnv === "true"
  // Secure (SameSite=None) cookies everywhere except local development/test, so deployments that use a
  // custom NODE_ENV (e.g. "deployment" or "staging") still get a working cross-site refresh cookie.
  : !["development", "test"].includes(nodeEnv);

export const config = {
  port: process.env.PORT ? Number(process.env.PORT) : 3000,
  nodeEnv,
  databaseUrl: (process.env.DATABASE_URL || "").trim(),
  directUrl: (process.env.DIRECT_URL || "").trim(),
  frontendUrl,
  allowedOrigins,
  cookieSecure,
  googleClientId: (process.env.GOOGLE_CLIENT_ID || "").replace(/^["']|["']$/g, "").trim(),
  googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || "").replace(/^["']|["']$/g, "").trim(),
  googleCallbackUrl: (process.env.GOOGLE_CALLBACK_URL || "").replace(/^["']|["']$/g, "").trim(),
  otpSecret: process.env.OTP_SECRET || "default_otp_secret_key_change_in_production",
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || "default_jwt_access_secret_change_in_production",
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  },
  refreshToken: {
    expiresInDays: process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS ? Number(process.env.REFRESH_TOKEN_EXPIRES_IN_DAYS) : 7,
    cookieName: "refreshToken",
    // Path the browser sends the refresh cookie to. "/" works both when the frontend calls the API directly
    // and when it is proxied under /api (Vercel/Nginx rewrite). A fixed "/auth" is never sent to "/api/auth/*".
    cookiePath: (process.env.REFRESH_COOKIE_PATH || "/").trim() || "/",
  },
  email: {
    from: process.env.EMAIL_FROM || "City Lodge <noreply@lodgebooking.com>",
    provider: (process.env.EMAIL_PROVIDER || "console").toLowerCase(),
    brevo: {
      apiKey: (process.env.BREVO_API_KEY || "").replace(/^["']|["']$/g, "").trim(),
      senderEmail: (process.env.BREVO_SENDER_EMAIL || "").replace(/^["']|["']$/g, "").trim(),
    },
    resendApiKey: (process.env.RESEND_API_KEY || "").replace(/^["']|["']$/g, "").trim(),
    testRecipient: (process.env.NOTIFICATION_TEST_RECIPIENT || process.env.RESEND_TEST_RECIPIENT || "").replace(/^["']|["']$/g, "").trim(),
    smtp: {
      host: process.env.SMTP_HOST || process.env.EMAIL_HOST || "",
      port: process.env.SMTP_PORT || process.env.EMAIL_PORT ? Number(process.env.SMTP_PORT || process.env.EMAIL_PORT) : 587,
      user: process.env.SMTP_USER || process.env.EMAIL_USER || "",
      pass: process.env.SMTP_PASS || process.env.EMAIL_PASS || "",
    },
  },
  booking: {
    // How long unpaid rooms stay reserved at checkout. Must be a positive whole number of minutes.
    holdDurationMinutes: (() => {
      const minutes = parseInt(process.env.BOOKING_HOLD_DURATION_MINUTES, 10);
      return Number.isInteger(minutes) && minutes > 0 ? minutes : 6;
    })(),
  },
  workers: {
    enabled: process.env.WORKERS_ENABLED === "true" || process.env.ENABLE_WORKERS === "true",
    holdExpirationEnabled: process.env.HOLD_EXPIRATION_WORKER_ENABLED === "true",
    notificationEnabled: process.env.NOTIFICATION_WORKER_ENABLED === "true",
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
    apiKey: process.env.CLOUDINARY_API_KEY || "",
    apiSecret: process.env.CLOUDINARY_API_SECRET || "",
  },
  razorpay: {
    keyId: (process.env.RAZORPAY_KEY_ID || "").replace(/^["']|["']$/g, "").trim(),
    keySecret: (process.env.RAZORPAY_KEY_SECRET || "").replace(/^["']|["']$/g, "").trim(),
    webhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || "").replace(/^["']|["']$/g, "").trim(),
  },
  notification: {
    workerEnabled: process.env.NOTIFICATION_WORKER_ENABLED === "true" || process.env.WORKERS_ENABLED === "true",
    pollIntervalMs: process.env.NOTIFICATION_POLL_INTERVAL_MS ? Number(process.env.NOTIFICATION_POLL_INTERVAL_MS) : 10000,
    batchSize: process.env.NOTIFICATION_BATCH_SIZE ? Number(process.env.NOTIFICATION_BATCH_SIZE) : 10,
    maxAttempts: process.env.NOTIFICATION_MAX_ATTEMPTS ? Number(process.env.NOTIFICATION_MAX_ATTEMPTS) : 5,
    lodgeTimezone: process.env.LODGE_TIMEZONE || "Asia/Kolkata",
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

  if (config.nodeEnv === "production") {
    const prodMissing = [];
    if (!process.env.DATABASE_URL) prodMissing.push("DATABASE_URL");
    if (!process.env.OTP_SECRET || config.otpSecret === "default_otp_secret_key_change_in_production") {
      prodMissing.push("OTP_SECRET (default development secret prohibited)");
    }
    if (!process.env.JWT_ACCESS_SECRET || config.jwt.accessSecret === "default_jwt_access_secret_change_in_production") {
      prodMissing.push("JWT_ACCESS_SECRET (default development secret prohibited)");
    }
    if (!config.googleClientId) prodMissing.push("GOOGLE_CLIENT_ID");
    if (!config.allowedOrigins || config.allowedOrigins.length === 0) {
      prodMissing.push("ALLOWED_ORIGINS or FRONTEND_URL");
    }

    // Payments must never run in mock mode in production: with missing keys the server would accept
    // payments that were never made. Placeholder values copied from .env.example count as missing.
    const isPlaceholder = (value) => !value || /your[_-]|dummy|changeme|placeholder/i.test(value);
    if (isPlaceholder(config.razorpay.keyId)) prodMissing.push("RAZORPAY_KEY_ID (real key required)");
    if (isPlaceholder(config.razorpay.keySecret)) prodMissing.push("RAZORPAY_KEY_SECRET (real secret required)");
    if (isPlaceholder(config.razorpay.webhookSecret)) prodMissing.push("RAZORPAY_WEBHOOK_SECRET (real secret required)");

    if (prodMissing.length > 0) {
      const errMessage = `FATAL: Production configuration validation failed. Insecure or missing secrets: ${prodMissing.join(", ")}`;
      logger.error({ event: "config.production_validation_failed", prodMissing }, errMessage);
      throw new Error(errMessage);
    }
  }

  const { cloudName, apiKey, apiSecret } = config.cloudinary;
  if (!cloudName || !apiKey || !apiSecret) {
    logger.warn(
      {
        hasCloudName: Boolean(cloudName),
        hasApiKey: Boolean(apiKey),
        hasApiSecret: Boolean(apiSecret),
      },
      "Cloudinary environment configuration is incomplete. Image uploads will operate in mock mode if unconfigured."
    );
  } else {
    logger.info(
      {
        cloudName,
        hasApiKey: Boolean(apiKey),
        hasApiSecret: Boolean(apiSecret),
      },
      "Cloudinary configuration loaded successfully."
    );
  }

  if (config.email.provider === "console") {
    logger.info(
      {
        provider: "console",
        from: config.email.from,
      },
      "Console email provider active. External delivery disabled; transactional emails will be simulated and logged."
    );
  } else if (config.email.provider === "brevo") {
    if (!config.email.brevo?.apiKey) {
      logger.warn(
        {
          provider: "brevo",
          from: config.email.from,
        },
        "EMAIL_PROVIDER is 'brevo' but BREVO_API_KEY is not configured."
      );
    } else {
      logger.info(
        {
          provider: "brevo",
          from: config.email.from,
          hasApiKey: true,
          hasSenderEmail: Boolean(config.email.brevo.senderEmail),
        },
        "Brevo email provider configured successfully."
      );
    }
  } else if (config.email.provider === "resend") {
    if (!config.email.resendApiKey) {
      logger.warn(
        {
          provider: "resend",
          from: config.email.from,
        },
        "EMAIL_PROVIDER is 'resend' but RESEND_API_KEY is not configured. Email service will run in simulated mock mode."
      );
    } else {
      logger.info(
        {
          provider: "resend",
          from: config.email.from,
          hasApiKey: true,
          testRecipient: config.email.testRecipient ? "[CONFIGURED]" : "None",
        },
        "Resend email provider configured successfully."
      );
    }
  } else {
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
  }

  if (missingVars.length > 0) {
    logger.warn({ missingVars }, "Some recommended environment variables are missing from .env");
  }
}

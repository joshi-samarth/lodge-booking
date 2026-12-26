import rateLimit from "express-rate-limit";

/**
 * PRODUCTION ARCHITECTURE NOTE:
 * The in-memory store used here provides per-process rate limiting on a single Node.js instance.
 * In a distributed, multi-instance deployment topology (e.g., behind a load balancer),
 * rate limiting would be enforced via an external shared cache (such as Redis or Memcached)
 * or at an API Gateway / Cloudflare reverse proxy layer.
 * 
 * In automated test suites (NODE_ENV === 'test'), rate limiting is bypassed by default to avoid
 * spurious 429 errors across 240+ integration tests, unless the request explicitly requests
 * rate limit evaluation via the "X-Test-Rate-Limit: true" header.
 */

const shouldSkip = (req) => {
  // CORS preflights are not real API calls; counting them used up the budget twice as fast
  if (req.method === "OPTIONS") {
    return true;
  }
  // Always evaluate if explicitly requested for security tests
  if (req.headers["x-test-rate-limit"] === "true") {
    return false;
  }
  // Automatically bypass in test environments so integration suites run smoothly
  if (
    process.env.NODE_ENV === "test" ||
    process.env.RATE_LIMIT_DISABLED === "true" ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((arg) => typeof arg === "string" && arg.includes("test"))
  ) {
    return true;
  }
  return false;
};

/**
 * Strict rate limiter for sensitive authentication mutations (login, register, reset, google auth)
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // 15 requests per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkip,
  message: {
    success: false,
    message: "Too many authentication attempts from this IP. Please try again after 15 minutes.",
  },
});

/**
 * Strict rate limiter for OTP requests and resends to prevent SMS/email bombing
 */
export const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5, // 5 OTP generation/verification attempts per window
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkip,
  message: {
    success: false,
    message: "Too many OTP requests from this IP. Please wait 10 minutes before requesting another code.",
  },
});

/**
 * Limiter for session refresh calls
 */
export const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkip,
  message: {
    success: false,
    message: "Too many token refresh requests. Please try again later.",
  },
});

/**
 * Limiter for atomic booking creations to mitigate reservation flooding attacks
 */
export const bookingLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkip,
  message: {
    success: false,
    message: "Too many booking requests from this IP. Please wait a few moments before trying again.",
  },
});

/**
 * Limiter for front-desk staff actions (walk-in bookings, desk payments).
 * Keyed by the authenticated staff account rather than the IP: every desk in the lodge usually shares one public IP,
 * so an IP-based limit would throttle the whole team at once. Must run after `authenticate`.
 */
export const frontDeskLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkip,
  keyGenerator: (req) => `staff:${req.user?.id || "anonymous"}`,
  message: {
    success: false,
    message: "Too many front-desk requests. Please wait a few moments before trying again.",
  },
});

/**
 * Limiter for payment order creation and verification
 */
export const paymentLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkip,
  message: {
    success: false,
    message: "Too many payment operations. Please wait a few moments before trying again.",
  },
});

/**
 * General API limiter as an overarching baseline DoS safeguard
 */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Local development (hot reload, polling pages) easily exceeds the production budget
  max: process.env.NODE_ENV === "production" ? 500 : 5000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: shouldSkip,
  message: {
    success: false,
    message: "Too many requests to the lodge booking API. Please slow down.",
  },
});

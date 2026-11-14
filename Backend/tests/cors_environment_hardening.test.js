import { test, describe } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { config, parseAllowedOrigins, isOriginAllowed, validateConfig } from "../src/config/index.js";
import { getRefreshCookieOptions } from "../src/utils/token.js";

const request = supertest(app);

describe("CORS, CSRF Defense & Centralized Environment Hardening Suite", () => {
  // =========================================================================
  // 1. ALLOWED ORIGINS PARSING & NORMALIZATION TESTS
  // =========================================================================
  describe("1. Allowed Origins Parsing and Normalization", () => {
    test("Parses comma-separated list of origins with various whitespaces and quotes", () => {
      const raw = ' "http://localhost:5173" , http://localhost:8080 , \'https://citylodge.com\' ';
      const parsed = parseAllowedOrigins(raw, null, "production");

      assert.ok(parsed.includes("http://localhost:5173"));
      assert.ok(parsed.includes("http://localhost:8080"));
      assert.ok(parsed.includes("https://citylodge.com"));
      assert.equal(parsed.length, 3);
    });

    test("Normalizes trailing slashes and paths to origin only", () => {
      const raw = "http://localhost:8080/api/v1/,https://citylodge.com/dashboard";
      const parsed = parseAllowedOrigins(raw, null, "production");

      assert.ok(parsed.includes("http://localhost:8080"));
      assert.ok(parsed.includes("https://citylodge.com"));
      assert.equal(parsed.length, 2);
    });

    test("Safely rejects invalid URLs and non-http/https protocols", () => {
      const raw = "not-a-valid-url,javascript:alert(1),data:text/html,http://valid-site.com";
      const parsed = parseAllowedOrigins(raw, null, "production");

      assert.deepEqual(parsed, ["http://valid-site.com"]);
    });

    test("Falls back to FRONTEND_URL when provided", () => {
      const parsed = parseAllowedOrigins(null, "http://localhost:3000", "production");
      assert.deepEqual(parsed, ["http://localhost:3000"]);
    });

    test("Injects development defaults in non-production environments", () => {
      const parsed = parseAllowedOrigins("https://custom-dev.local", null, "development");
      assert.ok(parsed.includes("https://custom-dev.local"));
      assert.ok(parsed.includes("http://localhost:5173"));
      assert.ok(parsed.includes("http://localhost:8080"));
      assert.ok(parsed.includes("http://localhost:3000"));
    });
  });

  // =========================================================================
  // 2. EXACT ORIGIN VALIDATION LOGIC TESTS
  // =========================================================================
  describe("2. Origin Matching & Security Boundary Checks", () => {
    const allowed = ["http://localhost:5173", "http://localhost:8080", "https://citylodge.com"];

    test("Allows exact normalized origins", () => {
      assert.equal(isOriginAllowed("http://localhost:5173", allowed), true);
      assert.equal(isOriginAllowed("http://localhost:8080", allowed), true);
      assert.equal(isOriginAllowed("https://citylodge.com", allowed), true);
    });

    test("Normalizes trailing slash on incoming origin before checking", () => {
      assert.equal(isOriginAllowed("http://localhost:8080/", allowed), true);
    });

    test("Rejects lookalike and subdomain prefix/suffix spoofing (no substring matching)", () => {
      assert.equal(isOriginAllowed("http://localhost:8080.attacker.com", allowed), false);
      assert.equal(isOriginAllowed("http://attacker.com/localhost:8080", allowed), false);
      assert.equal(isOriginAllowed("https://notcitylodge.com", allowed), false);
      assert.equal(isOriginAllowed("https://citylodge.com.attacker.com", allowed), false);
    });

    test("Rejects unknown malicious origins", () => {
      assert.equal(isOriginAllowed("http://malicious-phishing-site.com", allowed), false);
      assert.equal(isOriginAllowed("null", allowed), false);
      assert.equal(isOriginAllowed("", allowed), false);
      assert.equal(isOriginAllowed(null, allowed), false);
      assert.equal(isOriginAllowed(undefined, allowed), false);
    });
  });

  // =========================================================================
  // 3. EXPRESS CORS PREFLIGHT & ORIGIN REJECTION INTEGRATION TESTS
  // =========================================================================
  describe("3. Express CORS & Preflight Integration", () => {
    test("Preflight OPTIONS from allowed local Vite origin (localhost:5173) succeeds", async () => {
      const res = await request
        .options("/health")
        .set("Origin", "http://localhost:5173")
        .set("Access-Control-Request-Method", "GET");

      assert.equal(res.status, 204);
      assert.equal(res.headers["access-control-allow-origin"], "http://localhost:5173");
      assert.equal(res.headers["access-control-allow-credentials"], "true");
    });

    test("Preflight OPTIONS from allowed local Docker origin (localhost:8080) succeeds", async () => {
      const res = await request
        .options("/health")
        .set("Origin", "http://localhost:8080")
        .set("Access-Control-Request-Method", "POST");

      assert.equal(res.status, 204);
      assert.equal(res.headers["access-control-allow-origin"], "http://localhost:8080");
      assert.equal(res.headers["access-control-allow-credentials"], "true");
    });

    test("Request from disallowed origin is rejected with 403 Forbidden and CORS violation message", async () => {
      const res = await request
        .get("/health")
        .set("Origin", "http://malicious-site.example.com");

      assert.equal(res.status, 403);
      assert.match(res.body.message, /cors policy violation: origin not allowed/i);
    });

    test("Request without Origin header (server-to-server or direct internal request) is allowed", async () => {
      const res = await request.get("/health");
      assert.equal(res.status, 200);
      assert.equal(res.body.status, "ok");
    });
  });

  // =========================================================================
  // 4. CSRF DEFENSE & STATE-CHANGING REQUEST ROUTING TESTS
  // =========================================================================
  describe("4. CSRF Defense on State-Changing Endpoints", () => {
    test("POST /auth/register with allowed Origin localhost:8080 reaches route handler (validation error, not CORS error)", async () => {
      const res = await request
        .post("/auth/register")
        .set("Origin", "http://localhost:8080")
        .send({}); // empty body triggers zod schema validation

      // Must NOT be 403 CORS policy violation
      assert.notEqual(res.status, 403);
      assert.equal(res.status, 400); // 400 Validation Error
      assert.equal(res.body.success, false);
      assert.ok(res.body.errors || res.body.message);
    });

    test("POST /auth/login with allowed Referer localhost:8080 reaches route handler", async () => {
      const res = await request
        .post("/auth/login")
        .set("Referer", "http://localhost:8080/login")
        .send({ email: "invalid-email-format", password: "short" });

      assert.notEqual(res.status, 403);
      assert.equal(res.status, 400); // Validation error
    });

    test("POST /auth/login with disallowed Origin is rejected with 403 Forbidden", async () => {
      const res = await request
        .post("/auth/login")
        .set("Origin", "http://evil-attacker.com")
        .send({ email: "test@example.com", password: "Password123!" });

      assert.equal(res.status, 403);
      assert.match(res.body.message, /cors policy violation/i);
    });

    test("POST /auth/login with disallowed Referer is rejected with 403 Forbidden", async () => {
      const res = await request
        .post("/auth/login")
        .set("Referer", "http://evil-attacker.com/fake-login")
        .send({ email: "test@example.com", password: "Password123!" });

      assert.equal(res.status, 403);
      assert.match(res.body.message, /cors policy violation/i);
    });
  });

  // =========================================================================
  // 5. COOKIE AND ENVIRONMENT HARDENING CONFIGURATION TESTS
  // =========================================================================
  describe("5. Cookie & Environment Hardening Configuration", () => {
    // The path is configurable (REFRESH_COOKIE_PATH, default "/") so the cookie also reaches the API behind the
    // Vercel /api proxy; it used to be hard-coded to "/auth". See utils/token.js.
    test("Cookie options enforce HttpOnly, the configured path, and valid maxAge", () => {
      const cookieOpts = getRefreshCookieOptions();
      assert.equal(cookieOpts.httpOnly, true);
      assert.equal(cookieOpts.path, config.refreshToken.cookiePath);
      assert.ok(cookieOpts.maxAge > 0);
    });

    test("validateConfig passes with current valid development configuration", () => {
      assert.doesNotThrow(() => {
        validateConfig();
      });
    });

    test("validateConfig fails clearly in production mode when mandatory secrets are absent", () => {
      const prevEnv = process.env.NODE_ENV;
      const prevOtp = process.env.OTP_SECRET;

      try {
        config.nodeEnv = "production";
        delete process.env.OTP_SECRET;
        config.otpSecret = "default_otp_secret_key_change_in_production";

        assert.throws(
          () => validateConfig(),
          /FATAL: Production configuration validation failed/
        );
      } finally {
        config.nodeEnv = prevEnv;
        process.env.OTP_SECRET = prevOtp;
        config.otpSecret = prevOtp;
      }
    });
  });
});

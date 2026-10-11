import pino from "pino";
import pinoHttp from "pino-http";
import crypto from "crypto";

const isDev = (process.env.NODE_ENV || "development") === "development";

const redactPaths = [
  "password",
  "confirmPassword",
  "newPassword",
  "oldPassword",
  "otp",
  "otpHash",
  "token",
  "accessToken",
  "refreshToken",
  "credential",
  "idToken",
  "code",
  "pass",
  "emailPass",
  "EMAIL_PASS",
  "SMTP_PASS",
  "headers.authorization",
  "headers.cookie",
  "req.headers.authorization",
  "req.headers.cookie",
  "razorpay_signature",
  "razorpaySignature",
  "signature",
  "keySecret",
  "webhookSecret",
  "apiSecret",
  "*.password",
  "*.confirmPassword",
  "*.newPassword",
  "*.otp",
  "*.otpHash",
  "*.token",
  "*.accessToken",
  "*.refreshToken",
  "*.credential",
  "*.idToken",
  "*.pass",
  "*.emailPass",
  "*.razorpay_signature",
  "*.razorpaySignature",
  "*.signature",
  "*.keySecret",
  "*.webhookSecret",
  "*.apiSecret",
];

export const logger = pino({
  level: process.env.LOG_LEVEL || (isDev ? "debug" : "info"),
  redact: {
    paths: redactPaths,
    censor: "[REDACTED]",
  },
  transport: isDev
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
          ignore: "pid,hostname",
        },
      }
    : undefined,
});

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req) => req.headers["x-request-id"] || crypto.randomUUID(),
  customAttributeKeys: {
    req: "req",
    res: "res",
    err: "err",
    responseTime: "duration",
  },
  serializers: {
    req: (req) => ({
      id: req.id,
      method: req.method,
      url: req.url,
      query: req.query,
      // Intentionally omit headers to prevent cookie/token leakage
    }),
    res: (res) => ({
      statusCode: res.statusCode,
    }),
  },
});

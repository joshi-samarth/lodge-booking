export const config = {
  port: process.env.PORT || 3000,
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
      host: process.env.SMTP_HOST || "",
      port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587,
      user: process.env.SMTP_USER || "",
      pass: process.env.SMTP_PASS || "",
    },
  },
};
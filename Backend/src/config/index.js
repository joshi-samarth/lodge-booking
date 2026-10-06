export const config = {
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  otpSecret: process.env.OTP_SECRET || "default_otp_secret_key_change_in_production",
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
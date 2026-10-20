import nodemailer from "nodemailer";
import { config } from "../config/index.js";
import { AUTH_CONSTANTS } from "../modules/auth/auth.constants.js";
import { logger } from "../utils/logger.js";

/**
 * Safely masks an email address for structured logging (e.g. m***8@gmail.com).
 * @param {string} email
 * @returns {string}
 */
export function maskEmail(email) {
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return "[REDACTED_EMAIL]";
  }
  const [user, domain] = email.split("@");
  if (user.length <= 2) {
    return `${user[0]}***@${domain}`;
  }
  return `${user[0]}***${user[user.length - 1]}@${domain}`;
}

class EmailService {
  constructor() {
    this.transporter = null;
    this.isMock = false;
  }

  /**
   * Retrieves or initializes the Nodemailer transporter.
   * Uses configured SMTP settings if provided; otherwise falls back to a development mock.
   */
  getTransporter() {
    if (!this.transporter) {
      const isConsoleProvider = (config.email.provider || "").toLowerCase() === "console";
      const { host, port, user, pass } = config.email.smtp;

      if (!isConsoleProvider && host && user && pass) {
        const isSecure = port === 465;
        this.isMock = false;
        this.isConsole = false;

        this.transporter = nodemailer.createTransport({
          host,
          port,
          secure: isSecure, // true for 465, false for 587 (STARTTLS)
          requireTLS: !isSecure, // Require STARTTLS for 587
          auth: {
            user,
            pass,
          },
          tls: {
            rejectUnauthorized: config.nodeEnv === "production",
          },
        });
      } else {
        // Console provider or development/test fallback when SMTP is not configured
        this.isMock = true;
        this.isConsole = true;
        this.transporter = {
          sendMail: async (mailOptions) => {
            const rawPreview = mailOptions.text
              ? mailOptions.text
              : (mailOptions.html ? mailOptions.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "");
            const sanitizedPreview = rawPreview.slice(0, 160);

            const attachmentInfo = (mailOptions.attachments || []).map((a) => ({
              filename: a.filename,
              contentType: a.contentType || "application/octet-stream",
              bytes: a.content ? (Buffer.isBuffer(a.content) ? a.content.length : a.content.length) : 0,
            }));

            logger.info(
              {
                event: "email.console.simulated",
                mode: "console",
                to: maskEmail(mailOptions.to),
                subject: mailOptions.subject,
                preview: sanitizedPreview,
                attachments: attachmentInfo,
                simulated: true,
              },
              `[CONSOLE EMAIL SIMULATED] To: ${maskEmail(mailOptions.to)} | Subject: "${mailOptions.subject}"${
                attachmentInfo.length > 0 ? ` | Attached: ${attachmentInfo.map((a) => a.filename).join(", ")}` : ""
              }`
            );
            return {
              messageId: `console-simulated-${Date.now()}`,
              accepted: [maskEmail(mailOptions.to)],
              simulated: true,
            };

          },
          verify: async () => true,
        };
      }
    }
    return this.transporter;
  }

  /**
   * Safe SMTP connectivity diagnostic tool.
   * Verifies SMTP connection and authentication without leaking credentials.
   */
  async verifyConnection() {
    const isConsoleProvider = (config.email.provider || "").toLowerCase() === "console";
    if (isConsoleProvider || this.isConsole) {
      logger.info(
        { event: "email.console.verified", provider: "console", simulated: true },
        "Console email provider active — simulated delivery enabled, external SMTP bypassed."
      );
      return { success: true, isMock: true, provider: "console" };
    }

    const { host, port, user } = config.email.smtp;
    const maskedUser = maskEmail(user);

    logger.info(
      {
        event: "email.smtp.verify.started",
        host: host || "mock",
        port,
        user: maskedUser,
      },
      "Verifying SMTP connection..."
    );

    const transporter = this.getTransporter();

    if (this.isMock) {
      logger.info(
        { event: "email.smtp.verify.success", mode: "mock" },
        "SMTP verification bypassed (using mock transporter)."
      );
      return { success: true, isMock: true };
    }

    try {
      await transporter.verify();
      logger.info(
        {
          event: "email.smtp.verify.success",
          host,
          port,
          user: maskedUser,
        },
        "SMTP connection and authentication verified successfully."
      );
      return { success: true, isMock: false };
    } catch (error) {
      logger.error(
        {
          event: "email.smtp.verify.failed",
          host,
          port,
          user: maskedUser,
          errorCode: error.code,
          errorMessage: error.message,
        },
        "SMTP connection verification failed."
      );
      return { success: false, isMock: false, error };
    }
  }

  /**
   * Centralized helper to send emails with structured event logging.
   */
  async sendMailInternal({ to, subject, html, text, purpose, attachments }) {
    const maskedTo = maskEmail(to);

    logger.info(
      {
        event: "auth.email.send.started",
        purpose,
        to: maskedTo,
        subject,
        hasAttachments: Boolean(attachments && attachments.length > 0),
      },
      `Sending ${purpose} email to ${maskedTo}`
    );

    const transporter = this.getTransporter();

    try {
      const fromAddress = config.email.from || "noreply@lodgebooking.com";
      const formattedFrom = fromAddress.includes("<")
        ? fromAddress
        : `"Lodge Booking" <${fromAddress}>`;

      const mailOptions = {
        from: formattedFrom,
        to,
        subject,
        html,
        text,
        attachments: attachments || [],
      };

      const info = await transporter.sendMail(mailOptions);

      logger.info(
        {
          event: "auth.email.send.accepted",
          purpose,
          to: maskedTo,
          messageId: info.messageId,
          accepted: info.accepted || [maskedTo],
          response: info.response,
        },
        `Email accepted by server for ${maskedTo}`
      );

      return info;
    } catch (error) {
      logger.error(
        {
          event: "auth.email.send.failed",
          purpose,
          to: maskedTo,
          errorCode: error.code,
          errorMessage: error.message,
        },
        `Failed to send ${purpose} email to ${maskedTo}`
      );
      throw error;
    }
  }

  /**
   * Sends an email verification OTP to the user.
   * @param {Object} params
   * @param {string} params.email
   * @param {string} params.name
   * @param {string} params.otp
   */
  async sendVerificationOtp({ email, name, otp }) {
    const html = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #1a365d;">Welcome to Lodge Booking, ${name || "Guest"}!</h2>
        <p>Thank you for registering with us. Please use the verification code below to verify your email address:</p>
        <div style="background-color: #f7fafc; padding: 16px; text-align: center; border-radius: 6px; margin: 24px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #2b6cb0;">${otp}</span>
        </div>
        <p style="color: #4a5568; font-size: 14px;">This code will expire in ${AUTH_CONSTANTS.OTP_EXPIRY_MINUTES} minutes.</p>
        <p style="color: #718096; font-size: 12px; margin-top: 30px;">If you did not register for a Lodge Booking account, please disregard this email.</p>
      </div>
    `;

    return await this.sendMailInternal({
      to: email,
      subject: "Verify Your Email - Lodge Booking",
      html,
      purpose: "EMAIL_VERIFICATION",
    });
  }

  /**
   * Sends a password reset OTP to the user.
   * @param {Object} params
   * @param {string} params.email
   * @param {string} params.name
   * @param {string} params.otp
   */
  async sendPasswordResetOtp({ email, name, otp }) {
    const html = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #1a365d;">Password Reset Request</h2>
        <p>Hello ${name || "Guest"},</p>
        <p>We received a request to reset your password for your Lodge Booking account. Please use the verification code below to reset your password:</p>
        <div style="background-color: #f7fafc; padding: 16px; text-align: center; border-radius: 6px; margin: 24px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #e53e3e;">${otp}</span>
        </div>
        <p style="color: #4a5568; font-size: 14px;">This code will expire in ${AUTH_CONSTANTS.OTP_EXPIRY_MINUTES} minutes.</p>
        <p style="color: #718096; font-size: 12px; margin-top: 30px;">If you did not request a password reset, please ignore this email. Your password will remain unchanged.</p>
      </div>
    `;

    return await this.sendMailInternal({
      to: email,
      subject: "Password Reset Request - Lodge Booking",
      html,
      purpose: "PASSWORD_RESET",
    });
  }
}

export const emailService = new EmailService();

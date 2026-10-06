import nodemailer from "nodemailer";
import { config } from "../config/index.js";
import { AUTH_CONSTANTS } from "../modules/auth/auth.constants.js";

class EmailService {
  constructor() {
    this.transporter = null;
  }

  /**
   * Retrieves or initializes the Nodemailer transporter.
   * Uses configured SMTP settings if provided; otherwise falls back to a development mock.
   */
  getTransporter() {
    if (!this.transporter) {
      if (config.email.smtp.host && config.email.smtp.user) {
        this.transporter = nodemailer.createTransport({
          host: config.email.smtp.host,
          port: config.email.smtp.port,
          secure: config.email.smtp.port === 465,
          auth: {
            user: config.email.smtp.user,
            pass: config.email.smtp.pass,
          },
        });
      } else {
        // Fallback for development / test when SMTP is not configured
        this.transporter = {
          sendMail: async (_mailOptions) => {
            return { messageId: `mock-${Date.now()}` };
          },
        };
      }
    }
    return this.transporter;
  }

  /**
   * Sends an email verification OTP to the user.
   * @param {Object} params
   * @param {string} params.email
   * @param {string} params.name
   * @param {string} params.otp
   */
  async sendVerificationOtp({ email, name, otp }) {
    const transporter = this.getTransporter();

    const mailOptions = {
      from: config.email.from,
      to: email,
      subject: "Verify Your Email - Lodge Booking",
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
          <h2 style="color: #1a365d;">Welcome to Lodge Booking, ${name || "Guest"}!</h2>
          <p>Thank you for registering with us. Please use the verification code below to verify your email address:</p>
          <div style="background-color: #f7fafc; padding: 16px; text-align: center; border-radius: 6px; margin: 24px 0;">
            <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #2b6cb0;">${otp}</span>
          </div>
          <p style="color: #4a5568; font-size: 14px;">This code will expire in ${AUTH_CONSTANTS.OTP_EXPIRY_MINUTES} minutes.</p>
          <p style="color: #718096; font-size: 12px; margin-top: 30px;">If you did not register for a Lodge Booking account, please disregard this email.</p>
        </div>
      `,
    };

    return await transporter.sendMail(mailOptions);
  }

  /**
   * Sends a password reset OTP to the user.
   * @param {Object} params
   * @param {string} params.email
   * @param {string} params.name
   * @param {string} params.otp
   */
  async sendPasswordResetOtp({ email, name, otp }) {
    const transporter = this.getTransporter();

    const mailOptions = {
      from: config.email.from,
      to: email,
      subject: "Password Reset Request - Lodge Booking",
      html: `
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
      `,
    };

    return await transporter.sendMail(mailOptions);
  }
}

export const emailService = new EmailService();

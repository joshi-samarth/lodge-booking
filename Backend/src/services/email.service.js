import nodemailer from "nodemailer";
import { Resend } from "resend";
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

/**
 * Normalizes and formats a From email address into RFC-compliant "Name" <email> format.
 * @param {string} fromStr
 * @returns {string}
 */
export function formatFromAddress(fromStr) {
  if (!fromStr || typeof fromStr !== "string") {
    return '"Lodge Booking" <onboarding@resend.dev>';
  }
  const trimmed = fromStr.trim();
  if (trimmed.includes("<") && trimmed.includes(">")) {
    return trimmed;
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return `"Lodge Booking" <${trimmed}>`;
  }
  const match = trimmed.match(/^(.*?)\s*([^\s@]+@[^\s@]+\.[^\s@]+)$/);
  if (match) {
    const name = match[1].trim() || "Lodge Booking";
    const email = match[2].trim();
    return `"${name}" <${email}>`;
  }
  return trimmed;
}

class EmailService {
  constructor() {
    this.transporter = null;
    this.resendClient = null;
    this.isMock = false;
    this.isConsole = false;
  }

  /**
   * Retrieves or initializes the Resend client instance.
   */
  getResendClient() {
    if (!this.resendClient) {
      const apiKey = config.email.resendApiKey;
      if (apiKey) {
        this.resendClient = new Resend(apiKey);
      }
    }
    return this.resendClient;
  }

  /**
   * Retrieves or initializes the Nodemailer transporter.
   * Uses configured SMTP settings if provided; otherwise falls back to a development console mock.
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
   * Safe email connectivity diagnostic tool.
   * Verifies Resend or SMTP credentials without leaking secrets.
   */
  async verifyConnection() {
    const provider = (config.email.provider || "console").toLowerCase();

    // 1. Console provider
    if (provider === "console") {
      logger.info(
        { event: "email.console.verified", provider: "console", simulated: true },
        "Console email provider active — simulated delivery enabled, external network delivery bypassed."
      );
      return { success: true, isMock: true, provider: "console" };
    }

    // 2. Resend provider
    if (provider === "resend") {
      const apiKey = config.email.resendApiKey;
      if (!apiKey) {
        logger.warn(
          { event: "email.resend.verify.missing_key", provider: "resend", isMock: true },
          "Resend provider active but RESEND_API_KEY is not configured (mock simulation enabled)."
        );
        return {
          success: false,
          isMock: true,
          provider: "resend",
          error: "Missing RESEND_API_KEY",
        };
      }

      logger.info(
        { event: "email.resend.verify.started", provider: "resend" },
        "Verifying Resend credentials and domain status..."
      );

      const resend = this.getResendClient();
      try {
        const domainsRes = await resend.domains.list();
        if (domainsRes.error) {
          logger.error(
            {
              event: "email.resend.verify.failed",
              errorCode: domainsRes.error.statusCode,
              errorMessage: domainsRes.error.message,
            },
            `Resend verification failed: ${domainsRes.error.message}`
          );
          return {
            success: false,
            provider: "resend",
            isMock: false,
            error: domainsRes.error.message,
          };
        }

        const domainList = domainsRes.data?.data || domainsRes.data || [];
        const fromAddress = config.email.from || "";
        const fromDomain = fromAddress.includes("@")
          ? fromAddress.split("@")[1].replace(/[>]/g, "").trim().toLowerCase()
          : "";

        const matchedDomain = domainList.find(
          (d) => d.name?.toLowerCase() === fromDomain
        );
        const isDomainVerified = matchedDomain ? matchedDomain.status === "verified" : false;

        logger.info(
          {
            event: "email.resend.verify.success",
            provider: "resend",
            fromDomain,
            isDomainVerified,
            totalDomains: domainList.length,
          },
          `Resend API verified successfully. Sender domain "${fromDomain || "none"}" verified: ${isDomainVerified}`
        );

        return {
          success: true,
          provider: "resend",
          isMock: false,
          isDomainVerified,
          domains: domainList.map((d) => ({ name: d.name, status: d.status })),
        };
      } catch (err) {
        logger.error(
          { event: "email.resend.verify.exception", errorMessage: err.message },
          `Resend verification exception: ${err.message}`
        );
        return { success: false, provider: "resend", isMock: false, error: err.message };
      }
    }

    // 3. Brevo provider
    if (provider === "brevo") {
      const apiKey = config.email.brevo?.apiKey;
      if (!apiKey) {
        logger.warn(
          { event: "email.brevo.verify.missing_key", provider: "brevo" },
          "Brevo provider active but BREVO_API_KEY is not configured in .env."
        );
        return {
          success: false,
          provider: "brevo",
          error: "Missing BREVO_API_KEY",
        };
      }

      logger.info(
        { event: "email.brevo.verify.started", provider: "brevo" },
        "Verifying Brevo credentials and account status..."
      );

      try {
        const response = await fetch("https://api.brevo.com/v3/senders", {
          method: "GET",
          headers: {
            accept: "application/json",
            "api-key": apiKey,
          },
        });

        if (response.ok) {
          const data = await response.json();
          const sendersList = data.senders || [];
          logger.info(
            {
              event: "email.brevo.verify.success",
              provider: "brevo",
              totalSenders: sendersList.length,
            },
            `Brevo API verified successfully (${sendersList.length} sender(s) configured).`
          );
          return { success: true, provider: "brevo", senders: sendersList };
        }

        // If 401, the API key itself is invalid
        if (response.status === 401) {
          const data = await response.json().catch(() => ({}));
          logger.error(
            {
              event: "email.brevo.verify.failed",
              status: 401,
              message: data.message || "Invalid API key",
            },
            `Brevo verification failed: ${data.message || "Invalid API key"}`
          );
          return {
            success: false,
            provider: "brevo",
            error: data.message || "Invalid API key",
          };
        }

        // If 403, key is valid but scoped specifically to transactional email sending
        logger.info(
          {
            event: "email.brevo.verify.transactional_ready",
            provider: "brevo",
          },
          "Brevo API key active and ready for transactional email delivery."
        );
        return { success: true, provider: "brevo" };
      } catch (err) {
        logger.error(
          { event: "email.brevo.verify.exception", errorMessage: err.message },
          `Brevo verification network error: ${err.message}`
        );
        return { success: false, provider: "brevo", error: err.message };
      }
    }

    // 4. SMTP provider fallback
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
      return { success: true, isMock: true, provider: "smtp" };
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
      return { success: true, isMock: false, provider: "smtp" };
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
      return { success: false, isMock: false, provider: "smtp", error };
    }
  }

  /**
   * Centralized helper to send emails with structured event logging.
   * Supports Resend, Console, and SMTP providers seamlessly.
   */
  async sendMailInternal({ to, subject, html, text, purpose, attachments }) {
    const maskedTo = maskEmail(to);
    const provider = (config.email.provider || "console").toLowerCase();

    logger.info(
      {
        event: "email.send.started",
        provider,
        purpose,
        to: maskedTo,
        subject,
        hasAttachments: Boolean(attachments && attachments.length > 0),
      },
      `Sending ${purpose} email to ${maskedTo} via ${provider}`
    );

    const defaultFrom = provider === "resend"
      ? "Lodge Booking <onboarding@resend.dev>"
      : (config.email.smtp.user ? `City Lodge <${config.email.smtp.user}>` : "noreply@lodgebooking.com");

    let resolvedFrom = config.email.from || defaultFrom;
    if (provider === "smtp" && resolvedFrom.includes("@resend.dev") && config.email.smtp.user) {
      resolvedFrom = `City Lodge <${config.email.smtp.user}>`;
    }
    const formattedFrom = formatFromAddress(resolvedFrom);

    // ── Resend Provider ────────────────────────────────────────────────────────
    if (provider === "resend") {
      const apiKey = config.email.resendApiKey;
      const resend = this.getResendClient();

      if (!apiKey || !resend) {
        // Safe mock fallback when RESEND_API_KEY is not configured
        const rawPreview = text
          ? text
          : (html ? html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "");
        const sanitizedPreview = rawPreview.slice(0, 160);

        const attachmentInfo = (attachments || []).map((a) => ({
          filename: a.filename,
          bytes: a.content ? (Buffer.isBuffer(a.content) ? a.content.length : a.content.length) : 0,
        }));

        logger.info(
          {
            event: "email.resend.simulated",
            provider: "resend",
            to: maskedTo,
            subject,
            preview: sanitizedPreview,
            attachments: attachmentInfo,
            simulated: true,
          },
          `[RESEND SIMULATED] To: ${maskedTo} | Subject: "${subject}"${
            attachmentInfo.length > 0 ? ` | Attached: ${attachmentInfo.map((a) => a.filename).join(", ")}` : ""
          }`
        );

        return {
          messageId: `resend-simulated-${Date.now()}`,
          provider: "resend",
          accepted: [to],
          simulated: true,
        };
      }

      // Format attachments for Resend SDK
      const resendAttachments = (attachments || []).map((a) => ({
        filename: a.filename,
        content: a.content, // Buffer is supported natively by Resend SDK
      }));

      try {
        const { data, error } = await resend.emails.send({
          from: formattedFrom,
          to: Array.isArray(to) ? to : [to],
          subject,
          html,
          text,
          attachments: resendAttachments.length > 0 ? resendAttachments : undefined,
        });

        if (error) {
          const err = new Error(error.message || "Resend email send error");
          err.statusCode = error.statusCode;
          err.name = error.name;
          logger.error(
            {
              event: "email.resend.failed",
              provider: "resend",
              purpose,
              to: maskedTo,
              errorCode: error.statusCode,
              errorMessage: error.message,
            },
            `Resend delivery rejected for ${maskedTo}: ${error.message}`
          );
          throw err;
        }

        logger.info(
          {
            event: "email.resend.accepted",
            provider: "resend",
            purpose,
            to: maskedTo,
            messageId: data?.id,
          },
          `Resend accepted email for ${maskedTo} (messageId: ${data?.id})`
        );

        return {
          messageId: data?.id || `resend-${Date.now()}`,
          provider: "resend",
          accepted: [to],
          simulated: false,
        };
      } catch (err) {
        logger.error(
          {
            event: "email.resend.error",
            provider: "resend",
            purpose,
            to: maskedTo,
            errorMessage: err.message,
          },
          `Resend delivery failed for ${purpose} email to ${maskedTo}: ${err.message}`
        );
        throw err;
      }
    }

    // ── Brevo Provider ────────────────────────────────────────────────────────
    if (provider === "brevo") {
      const apiKey = config.email.brevo?.apiKey;

      if (!apiKey) {
        const errMessage = "BREVO_API_KEY is not configured in environment variables.";
        logger.error({ event: "email.brevo.missing_key", provider: "brevo", purpose, to: maskedTo }, errMessage);
        throw new Error(errMessage);
      }

      // Parse sender email and name
      let senderName = "City Lodge";
      let senderEmail = config.email.brevo?.senderEmail || "";
      const fromMatch = (config.email.from || "").match(/^(.*?)\s*<([^\s@]+@[^\s@]+\.[^\s@]+)>$/);
      if (fromMatch) {
        senderName = fromMatch[1].replace(/["']/g, "").trim() || senderName;
        senderEmail = fromMatch[2].trim() || senderEmail;
      } else if (config.email.from && config.email.from.includes("@")) {
        senderEmail = config.email.from.replace(/["']/g, "").trim();
      }

      // Format attachments for Brevo REST API: [{ name, content: base64 }]
      const brevoAttachments = (attachments || []).map((a) => {
        let base64Content = "";
        if (Buffer.isBuffer(a.content)) {
          base64Content = a.content.toString("base64");
        } else if (typeof a.content === "string") {
          base64Content = Buffer.from(a.content).toString("base64");
        }
        return {
          name: a.filename || a.name || "attachment",
          content: base64Content,
        };
      });

      const recipientList = Array.isArray(to) ? to : [to];

      const brevoPayload = {
        sender: {
          name: senderName,
          email: senderEmail,
        },
        to: recipientList.map((addr) => ({ email: addr })),
        subject,
        htmlContent: html,
        ...(text ? { textContent: text } : {}),
        ...(brevoAttachments.length > 0 ? { attachment: brevoAttachments } : {}),
      };

      try {
        const response = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            accept: "application/json",
            "api-key": apiKey,
            "content-type": "application/json",
          },
          body: JSON.stringify(brevoPayload),
        });

        const data = await response.json();

        if (!response.ok) {
          const err = new Error(data.message || `Brevo delivery rejected (status ${response.status})`);
          err.statusCode = response.status;
          err.code = data.code;
          logger.error(
            {
              event: "email.brevo.failed",
              provider: "brevo",
              purpose,
              to: maskedTo,
              errorCode: data.code,
              errorMessage: data.message,
            },
            `Brevo delivery rejected for ${maskedTo}: ${data.message}`
          );
          throw err;
        }

        logger.info(
          {
            event: "email.brevo.accepted",
            provider: "brevo",
            purpose,
            to: maskedTo,
            messageId: data.messageId,
          },
          `Brevo accepted email for ${maskedTo} (messageId: ${data.messageId})`
        );

        return {
          messageId: data.messageId || `brevo-${Date.now()}`,
          provider: "brevo",
          accepted: recipientList,
          simulated: false,
        };
      } catch (err) {
        logger.error(
          {
            event: "email.brevo.error",
            provider: "brevo",
            purpose,
            to: maskedTo,
            errorMessage: err.message,
          },
          `Brevo send failed for ${purpose} email to ${maskedTo}: ${err.message}`
        );
        throw err;
      }
    }

    // ── Console / SMTP Provider ────────────────────────────────────────────────
    const transporter = this.getTransporter();

    try {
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
          event: "email.send.accepted",
          provider: this.isConsole ? "console" : "smtp",
          purpose,
          to: maskedTo,
          messageId: info.messageId,
          accepted: info.accepted || [maskedTo],
          simulated: Boolean(info.simulated),
          response: info.response,
        },
        `Email accepted by ${this.isConsole ? "console" : "SMTP"} server for ${maskedTo}`
      );

      return {
        messageId: info.messageId,
        provider: this.isConsole ? "console" : "smtp",
        accepted: info.accepted || [to],
        simulated: Boolean(info.simulated),
        response: info.response,
      };
    } catch (error) {
      logger.error(
        {
          event: "email.send.failed",
          provider: this.isConsole ? "console" : "smtp",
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
      text: `Welcome to Lodge Booking, ${name || "Guest"}! Your verification code is: ${otp}. This code will expire in ${AUTH_CONSTANTS.OTP_EXPIRY_MINUTES} minutes.`,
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
      text: `Hello ${name || "Guest"}, your password reset code is: ${otp}. This code will expire in ${AUTH_CONSTANTS.OTP_EXPIRY_MINUTES} minutes.`,
      purpose: "PASSWORD_RESET",
    });
  }
}

export const emailService = new EmailService();

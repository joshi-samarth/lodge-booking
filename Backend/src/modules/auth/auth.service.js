import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { hashPassword } from "../../utils/password.js";
import { generateOtp, hashOtp, verifyOtpHash } from "../../utils/otp.js";
import { emailService } from "../../services/email.service.js";
import { AUTH_CONSTANTS } from "./auth.constants.js";

export class AuthService {
  /**
   * Register a new user and generate/send email verification OTP.
   * @param {Object} input - Validated registration body
   */
  async register(input) {
    const normalizedEmail = input.email.toLowerCase().trim();

    // 1. Check whether email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new AppError("User with this email already exists", 400);
    }

    // 2. Securely hash password
    const passwordHash = await hashPassword(input.password);

    // 3. Create User in database
    const user = await prisma.user.create({
      data: {
        name: input.name.trim(),
        email: normalizedEmail,
        passwordHash,
        phone: input.phone ? input.phone.trim() : null,
        emailVerified: false,
        authProvider: "LOCAL",
      },
    });

    // 4. Generate cryptographically secure OTP
    const rawOtp = generateOtp();
    const otpHash = hashOtp(rawOtp);
    const expiresAt = new Date(
      Date.now() + AUTH_CONSTANTS.OTP_EXPIRY_MINUTES * 60 * 1000
    );

    // 5. Store OtpVerification in database
    await prisma.otpVerification.create({
      data: {
        userId: user.id,
        otpHash,
        purpose: "EMAIL_VERIFICATION",
        expiresAt,
        attempts: 0,
      },
    });

    // 6. Send verification email (handle external service failure safely)
    try {
      await emailService.sendVerificationOtp({
        email: user.email,
        name: user.name,
        otp: rawOtp,
      });
    } catch (error) {
      console.error("Failed to send verification email during registration:", error);
    }

    // 7. Return safe response without sensitive fields
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      message: "Registration successful. Please verify your email with the verification code sent to your email address.",
    };
  }

  /**
   * Verify email address using submitted OTP.
   * @param {Object} input - Validated verify-email body
   */
  async verifyEmail(input) {
    const normalizedEmail = input.email.toLowerCase().trim();

    // 1. Find user by normalized email
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new AppError("Invalid email or verification code", 400);
    }

    // 2. Check if already verified
    if (user.emailVerified) {
      throw new AppError("Email is already verified. You can log in.", 400);
    }

    // 3. Find latest EMAIL_VERIFICATION OTP record for this user
    const otpRecord = await prisma.otpVerification.findFirst({
      where: {
        userId: user.id,
        purpose: "EMAIL_VERIFICATION",
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord || otpRecord.usedAt !== null) {
      throw new AppError("Invalid or expired verification code", 400);
    }

    // 4. Check expired OTP
    if (otpRecord.expiresAt < new Date()) {
      throw new AppError("Verification code has expired. Please request a new code.", 400);
    }

    // 5. Check attempt count
    if (otpRecord.attempts >= AUTH_CONSTANTS.OTP_MAX_ATTEMPTS) {
      throw new AppError("Maximum verification attempts exceeded. Please request a new verification code.", 400);
    }

    // 6. Compare submitted OTP securely with stored hash
    const isValid = verifyOtpHash(input.otp, otpRecord.otpHash);

    if (!isValid) {
      const updatedAttempts = otpRecord.attempts + 1;
      await prisma.otpVerification.update({
        where: { id: otpRecord.id },
        data: { attempts: updatedAttempts },
      });

      if (updatedAttempts >= AUTH_CONSTANTS.OTP_MAX_ATTEMPTS) {
        throw new AppError("Maximum verification attempts exceeded. Please request a new verification code.", 400);
      }

      throw new AppError("Invalid verification code", 400);
    }

    // 7. On success: update User and OtpVerification atomically
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      }),
      prisma.otpVerification.update({
        where: { id: otpRecord.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return {
      message: "Email verified successfully.",
    };
  }

  /**
   * Resend verification OTP with cooldown/rate-limit protection.
   * @param {Object} input - Validated resend-otp body
   */
  async resendOtp(input) {
    const normalizedEmail = input.email.toLowerCase().trim();

    // 1. Find user by normalized email
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      // Prevent email enumeration
      return {
        message: "If an account exists with this email, a verification code has been sent.",
      };
    }

    // 2. If already verified, do not unnecessarily issue another OTP
    if (user.emailVerified) {
      return {
        message: "Email is already verified. You can log in.",
      };
    }

    // 3. Application-level resend cooldown protection
    const latestOtp = await prisma.otpVerification.findFirst({
      where: {
        userId: user.id,
        purpose: "EMAIL_VERIFICATION",
      },
      orderBy: { createdAt: "desc" },
    });

    if (latestOtp) {
      const timeSinceCreatedMs = Date.now() - new Date(latestOtp.createdAt).getTime();
      const cooldownMs = AUTH_CONSTANTS.RESEND_COOLDOWN_SECONDS * 1000;

      if (timeSinceCreatedMs < cooldownMs) {
        const remainingSeconds = Math.ceil((cooldownMs - timeSinceCreatedMs) / 1000);
        throw new AppError(`Please wait ${remainingSeconds} seconds before requesting a new verification code.`, 429);
      }
    }

    // 4. Invalidate/expire previous active verification OTPs
    await prisma.otpVerification.updateMany({
      where: {
        userId: user.id,
        purpose: "EMAIL_VERIFICATION",
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: {
        expiresAt: new Date(),
      },
    });

    // 5. Generate new secure OTP and store hash
    const rawOtp = generateOtp();
    const otpHash = hashOtp(rawOtp);
    const expiresAt = new Date(
      Date.now() + AUTH_CONSTANTS.OTP_EXPIRY_MINUTES * 60 * 1000
    );

    await prisma.otpVerification.create({
      data: {
        userId: user.id,
        otpHash,
        purpose: "EMAIL_VERIFICATION",
        expiresAt,
        attempts: 0,
      },
    });

    // 6. Send verification email
    try {
      await emailService.sendVerificationOtp({
        email: user.email,
        name: user.name,
        otp: rawOtp,
      });
    } catch (error) {
      console.error("Failed to resend verification email:", error);
      throw new AppError("Failed to send verification email. Please try again later.", 500);
    }

    return {
      message: "Verification code sent successfully. Please check your email.",
    };
  }

  async login(_input) {
    throw new AppError("Method not implemented - A5 login pending", 501);
  }

  async forgotPassword(_input) {
    throw new AppError("Method not implemented - A10 forgot password pending", 501);
  }

  async resetPassword(_input) {
    throw new AppError("Method not implemented - A10 reset password pending", 501);
  }
}

export const authService = new AuthService();
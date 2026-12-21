import { prisma } from "../../config/prisma.js";
import { config } from "../../config/index.js";
import { AppError } from "../../utils/appError.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import { generateOtp, hashOtp, verifyOtpHash } from "../../utils/otp.js";
import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from "../../utils/token.js";
import { verifyGoogleToken } from "../../utils/google.js";
import { emailService, maskEmail } from "../../services/email.service.js";
import { AUTH_CONSTANTS } from "./auth.constants.js";
import { logger } from "../../utils/logger.js";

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

    // A guest account the front desk created for a walk-in booking (no password, no Google link, never verified)
    // can be claimed by registering with the same email. Ownership is still proven by the email OTP below, and
    // the account cannot log in until it is verified.
    const isClaimableGuestAccount =
      existingUser &&
      existingUser.role === "CUSTOMER" &&
      existingUser.isActive &&
      !existingUser.passwordHash &&
      !existingUser.googleId &&
      !existingUser.emailVerified;

    if (existingUser && !isClaimableGuestAccount) {
      throw new AppError("User with this email already exists", 400);
    }

    // 2. Securely hash password
    const passwordHash = await hashPassword(input.password);

    // 3. Create User in database (or claim the front-desk guest account)
    const userData = {
      name: input.name.trim(),
      passwordHash,
      phone: input.phone ? input.phone.trim() : existingUser?.phone || null,
      emailVerified: false,
      authProvider: "LOCAL",
    };
    const user = isClaimableGuestAccount
      ? await prisma.user.update({ where: { id: existingUser.id }, data: userData })
      : await prisma.user.create({ data: { ...userData, email: normalizedEmail } });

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

    logger.info(
      {
        event: "auth.otp.created",
        purpose: "EMAIL_VERIFICATION",
        userId: user.id,
        email: maskEmail(user.email),
        expiresAt,
      },
      "Email verification OTP created for user registration."
    );

    // 6. Send verification email
    try {
      await emailService.sendVerificationOtp({
        email: user.email,
        name: user.name,
        otp: rawOtp,
      });
    } catch (error) {
      logger.error(
        {
          event: "auth.email.send.failed",
          userId: user.id,
          email: maskEmail(user.email),
          errorMessage: error.message,
        },
        "Failed to send verification email during registration."
      );
    }

    // 7. Return safe response without sensitive fields
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      message:
        "Registration successful. Please verify your email with the verification code sent to your email address.",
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
      throw new AppError(
        "Maximum verification attempts exceeded. Please request a new verification code.",
        400
      );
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
        throw new AppError(
          "Maximum verification attempts exceeded. Please request a new verification code.",
          400
        );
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
        throw new AppError(
          `Please wait ${remainingSeconds} seconds before requesting a new verification code.`,
          429
        );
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

    logger.info(
      {
        event: "auth.otp.created",
        purpose: "EMAIL_VERIFICATION",
        userId: user.id,
        email: maskEmail(user.email),
        expiresAt,
      },
      "Resend email verification OTP created."
    );

    // 6. Send verification email
    try {
      await emailService.sendVerificationOtp({
        email: user.email,
        name: user.name,
        otp: rawOtp,
      });
    } catch (error) {
      logger.error(
        {
          event: "auth.email.send.failed",
          userId: user.id,
          email: maskEmail(user.email),
          errorMessage: error.message,
        },
        "Failed to resend verification email."
      );
      throw new AppError("Failed to send verification email. Please try again later.", 500);
    }

    return {
      message: "Verification code sent successfully. Please check your email.",
    };
  }

  /**
   * Authenticate user, check email verification, create Session and return tokens.
   * @param {Object} input - { email, password }
   */
  async login(input) {
    const normalizedEmail = input.email.toLowerCase().trim();

    // 1. Find user by email
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !user.passwordHash) {
      throw new AppError("Invalid email or password", 401);
    }

    // 2. Verify password securely
    const isPasswordValid = await verifyPassword(user.passwordHash, input.password);
    if (!isPasswordValid) {
      throw new AppError("Invalid email or password", 401);
    }

    // Deactivated (e.g. former staff) accounts cannot sign in. Checked after the password so it reveals nothing.
    if (!user.isActive) {
      throw new AppError("This account has been deactivated. Please contact the administrator.", 403);
    }

    // 3. Require email verification before allowing login
    if (!user.emailVerified) {
      throw new AppError(
        "Email is not verified. Please verify your email before logging in.",
        403
      );
    }

    // 4. Generate JWT access token
    const accessToken = generateAccessToken({
      sub: user.id,
      role: user.role,
    });

    // 5. Generate secure opaque refresh token & calculate session expiration
    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(rawRefreshToken);
    const expiresAt = new Date(
      Date.now() + config.refreshToken.expiresInDays * 24 * 60 * 60 * 1000
    );

    // 6. Create Session record
    await prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash,
        expiresAt,
      },
    });

    // 7. Return safe information
    return {
      accessToken,
      rawRefreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        emailVerified: user.emailVerified,
        profileImage: user.profileImage,
      },
    };
  }

  /**
   * Authenticate user using verified Google credential ID token.
   * Handles user creation, safe account linking, and session creation.
   * @param {Object} input - { credential }
   */
  async googleAuth(input) {
    let payload;
    try {
      payload = await verifyGoogleToken(input.credential);
    } catch (err) {
      throw new AppError(err?.message || "Invalid or unverified Google token", 401);
    }

    if (!payload || !payload.email || !payload.sub) {
      throw new AppError("Invalid Google identity payload", 401);
    }

    if (!payload.email_verified) {
      throw new AppError("Google email is not verified", 401);
    }

    const normalizedEmail = payload.email.toLowerCase().trim();
    const googleSub = payload.sub;

    // 1. Check for existing User by googleId
    let user = await prisma.user.findUnique({
      where: { googleId: googleSub },
    });

    if (user && user.email !== normalizedEmail) {
      throw new AppError("Google identity conflict detected", 400);
    }

    // 2. If not found by googleId, check by normalized email
    if (!user) {
      const existingEmailUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (existingEmailUser) {
        if (existingEmailUser.googleId && existingEmailUser.googleId !== googleSub) {
          throw new AppError("Account is already linked to a different Google account", 400);
        }

        // Safe Account Linking: link googleId to the existing user (role, bookings, etc. are kept).
        // The password is kept only if the owner had already proven the address. An UNVERIFIED account may
        // have been pre-registered by someone else with the victim's email ("pre-account hijacking"): Google
        // now proves who owns the inbox, so that unproven password and any sessions are discarded.
        const wasUnverified = !existingEmailUser.emailVerified;
        user = await prisma.$transaction(async (tx) => {
          if (wasUnverified) {
            await tx.session.updateMany({
              where: { userId: existingEmailUser.id, revokedAt: null },
              data: { revokedAt: new Date() },
            });
            await tx.otpVerification.updateMany({
              where: { userId: existingEmailUser.id, usedAt: null },
              data: { expiresAt: new Date() },
            });
          }
          return tx.user.update({
            where: { id: existingEmailUser.id },
            data: {
              googleId: googleSub,
              emailVerified: true,
              profileImage: existingEmailUser.profileImage || payload.picture || null,
              ...(wasUnverified ? { passwordHash: null, authProvider: "GOOGLE" } : {}),
            },
          });
        });

        if (wasUnverified && existingEmailUser.passwordHash) {
          logger.warn(
            { event: "auth.google.unverified_password_discarded", userId: existingEmailUser.id, email: maskEmail(normalizedEmail) },
            "Google sign-in linked to an unverified account; its unproven password was removed."
          );
        }
      } else {
        // Create new Google User
        user = await prisma.user.create({
          data: {
            name: payload.name || "Google User",
            email: normalizedEmail,
            googleId: googleSub,
            passwordHash: null,
            authProvider: "GOOGLE",
            emailVerified: true,
            profileImage: payload.picture || null,
            role: "CUSTOMER", // All self-registered users are CUSTOMER
          },
        });
      }
    }

    if (!user.isActive) {
      throw new AppError("This account has been deactivated. Please contact the administrator.", 403);
    }

    // 3. Create Session & Tokens using exact same infrastructure as normal login
    const accessToken = generateAccessToken({
      sub: user.id,
      role: user.role,
    });

    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(rawRefreshToken);
    const expiresAt = new Date(
      Date.now() + config.refreshToken.expiresInDays * 24 * 60 * 60 * 1000
    );

    await prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash,
        expiresAt,
      },
    });

    logger.info(
      {
        event: "auth.google.session.created",
        userId: user.id,
        role: user.role,
        email: maskEmail(user.email),
      },
      "Google authentication session created successfully."
    );

    return {
      accessToken,
      rawRefreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        emailVerified: user.emailVerified,
        profileImage: user.profileImage,
      },
    };
  }

  /**
   * Refresh access token and rotate refresh token session.
   * @param {string} rawRefreshToken - Raw token from HttpOnly cookie
   */
  async refresh(rawRefreshToken) {
    if (!rawRefreshToken) {
      throw new AppError("Refresh token missing", 401);
    }

    // 1. Hash received refresh token for deterministic lookup
    const refreshTokenHash = hashRefreshToken(rawRefreshToken);

    // 2. Find matching Session
    const session = await prisma.session.findUnique({
      where: { refreshTokenHash },
      include: { user: true },
    });

    // 3. Validate session state
    if (!session) {
      throw new AppError("Invalid or expired session", 401);
    }

    if (session.revokedAt !== null) {
      throw new AppError("Session has been revoked", 401);
    }

    if (session.expiresAt < new Date()) {
      throw new AppError("Session has expired", 401);
    }

    // 4. Check user validity
    if (!session.user || !session.user.emailVerified || !session.user.isActive) {
      throw new AppError("User is not authorized", 401);
    }

    // 5. Rotate Refresh Token: update existing session with new token hash & new expiry
    const newRawRefreshToken = generateRefreshToken();
    const newRefreshTokenHash = hashRefreshToken(newRawRefreshToken);
    const newExpiresAt = new Date(
      Date.now() + config.refreshToken.expiresInDays * 24 * 60 * 60 * 1000
    );

    await prisma.session.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: newRefreshTokenHash,
        expiresAt: newExpiresAt,
      },
    });

    // 6. Generate new access token
    const accessToken = generateAccessToken({
      sub: session.user.id,
      role: session.user.role,
    });

    return {
      accessToken,
      newRawRefreshToken,
    };
  }

  /**
   * Fetch safe profile of currently authenticated user.
   * @param {string} userId
   */
  async getMe(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      authProvider: user.authProvider,
      hasPassword: Boolean(user.passwordHash),
      emailVerified: user.emailVerified,
      isActive: user.isActive,
      profileImage: user.profileImage,
      createdAt: user.createdAt,
    };
  }

  /**
   * Revoke current session identified by refresh token cookie.
   * @param {string} rawRefreshToken
   */
  async logout(rawRefreshToken) {
    if (rawRefreshToken) {
      const refreshTokenHash = hashRefreshToken(rawRefreshToken);

      const session = await prisma.session.findUnique({
        where: { refreshTokenHash },
      });

      if (session && session.revokedAt === null) {
        await prisma.session.update({
          where: { id: session.id },
          data: { revokedAt: new Date() },
        });
      }
    }

    return {
      message: "Logged out successfully.",
    };
  }

  /**
   * Request password reset OTP. Account-enumeration safe.
   * @param {Object} input - { email }
   */
  async forgotPassword(input) {
    const GENERIC_RESPONSE = {
      message: "If an account exists for this email, password reset instructions have been sent.",
    };

    const normalizedEmail = input.email.toLowerCase().trim();

    // 1. Look up user by email
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // 2. Prevent account enumeration (a deactivated account gets the same generic answer and no code)
    if (!user || !user.isActive) {
      logger.info(
        { event: "auth.forgot_password.nonexistent_email", email: maskEmail(normalizedEmail) },
        "Forgot password requested for non-existent email."
      );
      return GENERIC_RESPONSE;
    }

    // 3. Application-level resend cooldown protection
    const latestOtp = await prisma.otpVerification.findFirst({
      where: {
        userId: user.id,
        purpose: "PASSWORD_RESET",
      },
      orderBy: { createdAt: "desc" },
    });

    if (latestOtp) {
      const timeSinceCreatedMs = Date.now() - new Date(latestOtp.createdAt).getTime();
      const cooldownMs = AUTH_CONSTANTS.RESEND_COOLDOWN_SECONDS * 1000;

      if (timeSinceCreatedMs < cooldownMs) {
        const remainingSeconds = Math.ceil((cooldownMs - timeSinceCreatedMs) / 1000);
        throw new AppError(
          `Please wait ${remainingSeconds} seconds before requesting a new password reset code.`,
          429
        );
      }
    }

    // 4. Invalidate/expire previous active PASSWORD_RESET OTPs for this user
    await prisma.otpVerification.updateMany({
      where: {
        userId: user.id,
        purpose: "PASSWORD_RESET",
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: {
        expiresAt: new Date(),
      },
    });

    // 5. Generate secure OTP and store HMAC hash
    const rawOtp = generateOtp();
    const otpHash = hashOtp(rawOtp);
    const expiresAt = new Date(
      Date.now() + AUTH_CONSTANTS.OTP_EXPIRY_MINUTES * 60 * 1000
    );

    await prisma.otpVerification.create({
      data: {
        userId: user.id,
        otpHash,
        purpose: "PASSWORD_RESET",
        expiresAt,
        attempts: 0,
      },
    });

    logger.info(
      {
        event: "auth.otp.created",
        purpose: "PASSWORD_RESET",
        userId: user.id,
        email: maskEmail(user.email),
        expiresAt,
      },
      "Password reset OTP created."
    );

    // 6. Send password reset email. A send failure is logged but must not change the response:
    // the endpoint always answers the same way so it cannot be used to find out which emails have accounts.
    try {
      await emailService.sendPasswordResetOtp({
        email: user.email,
        name: user.name,
        otp: rawOtp,
      });
    } catch (error) {
      logger.error(
        {
          event: "auth.email.send.failed",
          userId: user.id,
          email: maskEmail(user.email),
          errorMessage: error.message,
        },
        "Failed to send password reset email."
      );
    }

    return GENERIC_RESPONSE;
  }

  /**
   * Reset user password using valid PASSWORD_RESET OTP. Atomically updates password, marks OTP as used, and revokes all active user sessions.
   * @param {Object} input - { email, otp, newPassword }
   */
  async resetPassword(input) {
    const normalizedEmail = input.email.toLowerCase().trim();

    // 1. Find user by email
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new AppError("Invalid email or reset code", 400);
    }

    // 2. Find latest PASSWORD_RESET OTP for user (OTP Purpose Isolation)
    const otpRecord = await prisma.otpVerification.findFirst({
      where: {
        userId: user.id,
        purpose: "PASSWORD_RESET",
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord || otpRecord.usedAt !== null) {
      throw new AppError("Invalid or expired reset code", 400);
    }

    // 3. Check expiration
    if (otpRecord.expiresAt < new Date()) {
      throw new AppError("Reset code has expired. Please request a new code.", 400);
    }

    // 4. Check maximum attempts
    if (otpRecord.attempts >= AUTH_CONSTANTS.OTP_MAX_ATTEMPTS) {
      throw new AppError(
        "Maximum reset attempts exceeded. Please request a new reset code.",
        400
      );
    }

    // 5. Compare submitted OTP securely with stored hash
    const isValid = verifyOtpHash(input.otp, otpRecord.otpHash);

    if (!isValid) {
      const updatedAttempts = otpRecord.attempts + 1;
      await prisma.otpVerification.update({
        where: { id: otpRecord.id },
        data: { attempts: updatedAttempts },
      });

      if (updatedAttempts >= AUTH_CONSTANTS.OTP_MAX_ATTEMPTS) {
        throw new AppError(
          "Maximum reset attempts exceeded. Please request a new reset code.",
          400
        );
      }

      throw new AppError("Invalid reset code", 400);
    }

    // 6. Hash new password
    const newPasswordHash = await hashPassword(input.newPassword);

    // 7. Atomic Database Transaction: update password, mark OTP used, revoke ALL user sessions
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        // The reset code was delivered to this inbox, so the address is proven
        data: { passwordHash: newPasswordHash, emailVerified: true },
      }),
      prisma.otpVerification.update({
        where: { id: otpRecord.id },
        data: { usedAt: new Date() },
      }),
      prisma.session.updateMany({
        where: {
          userId: user.id,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      }),
    ]);

    return {
      message: "Password reset successfully. You can now log in with your new password.",
    };
  }
}

export const authService = new AuthService();
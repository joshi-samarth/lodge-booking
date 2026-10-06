import { z } from "zod";
import { AUTH_CONSTANTS } from "./auth.constants.js";

export const nameSchema = z
  .string({ message: "Name must be a string" })
  .trim()
  .min(1, "Name is required and cannot be empty");

export const emailSchema = z
  .string({ message: "Email must be a string" })
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .email("Invalid email format");

export const passwordSchema = z
  .string({ message: "Password must be a string" })
  .min(
    AUTH_CONSTANTS.PASSWORD_MIN_LENGTH,
    `Password must be at least ${AUTH_CONSTANTS.PASSWORD_MIN_LENGTH} characters`
  )
  .refine(
    (val) => /[A-Za-z]/.test(val) && /\d/.test(val),
    "Password must contain at least one letter and one number"
  );

export const otpSchema = z
  .string({ message: "OTP must be a string" })
  .trim()
  .min(1, "OTP is required")
  .regex(AUTH_CONSTANTS.OTP_REGEX, "OTP must be a 6-digit number");

export const phoneSchema = z
  .string({ message: "Phone must be a string" })
  .trim()
  .regex(AUTH_CONSTANTS.PHONE_REGEX, "Invalid phone number format")
  .optional()
  .or(z.literal(""));

export const registerSchema = z.object({
  body: z.object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    phone: phoneSchema,
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    email: emailSchema,
    otp: otpSchema,
  }),
});

export const resendOtpSchema = z.object({
  body: z.object({
    email: emailSchema,
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: emailSchema,
    password: z
      .string({ message: "Password must be a string" })
      .min(1, "Password is required"),
  }),
});

export const googleAuthSchema = z.object({
  body: z.object({
    credential: z
      .string({ message: "Credential must be a string" })
      .trim()
      .min(1, "Google credential token is required"),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: emailSchema,
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    email: emailSchema,
    otp: otpSchema,
    newPassword: passwordSchema,
  }),
});
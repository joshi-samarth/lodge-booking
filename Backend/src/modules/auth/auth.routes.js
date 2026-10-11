import { Router } from "express";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { authLimiter, otpLimiter, refreshLimiter } from "../../middlewares/rateLimiter.middleware.js";
import * as authController from "./auth.controller.js";
import {
  registerSchema,
  verifyEmailSchema,
  resendOtpSchema,
  loginSchema,
  googleAuthSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./auth.schema.js";

const router = Router();

router.post("/register", authLimiter, validateRequest(registerSchema), authController.register);
router.post("/verify-email", otpLimiter, validateRequest(verifyEmailSchema), authController.verifyEmail);
router.post("/resend-otp", otpLimiter, validateRequest(resendOtpSchema), authController.resendOtp);

router.post("/login", authLimiter, validateRequest(loginSchema), authController.login);
router.post("/google", authLimiter, validateRequest(googleAuthSchema), authController.googleAuth);
router.post("/refresh", refreshLimiter, authController.refresh);
router.post("/logout", authController.logout);

router.get("/me", authenticate, authController.getMe);

router.post("/forgot-password", otpLimiter, validateRequest(forgotPasswordSchema), authController.forgotPassword);
router.post("/reset-password", authLimiter, validateRequest(resetPasswordSchema), authController.resetPassword);

export default router;
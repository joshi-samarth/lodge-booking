import { Router } from "express";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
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

router.post("/register", validateRequest(registerSchema), authController.register);
router.post("/verify-email", validateRequest(verifyEmailSchema), authController.verifyEmail);
router.post("/resend-otp", validateRequest(resendOtpSchema), authController.resendOtp);

router.post("/login", validateRequest(loginSchema), authController.login);
router.post("/google", validateRequest(googleAuthSchema), authController.googleAuth);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);

router.get("/me", authenticate, authController.getMe);

router.post("/forgot-password", validateRequest(forgotPasswordSchema), authController.forgotPassword);
router.post("/reset-password", validateRequest(resetPasswordSchema), authController.resetPassword);

export default router;
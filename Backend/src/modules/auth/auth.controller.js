import { asyncHandler } from "../../utils/asyncHandler.js";
import { authService } from "./auth.service.js";

export const register = asyncHandler(async (req, _res) => {
  await authService.register(req.body);
});

export const verifyEmail = asyncHandler(async (req, _res) => {
  await authService.verifyEmail(req.body);
});

export const resendOtp = asyncHandler(async (req, _res) => {
  await authService.resendOtp(req.body);
});

export const login = asyncHandler(async (req, _res) => {
  await authService.login(req.body);
});

export const forgotPassword = asyncHandler(async (req, _res) => {
  await authService.forgotPassword(req.body);
});

export const resetPassword = asyncHandler(async (req, _res) => {
  await authService.resetPassword(req.body);
});
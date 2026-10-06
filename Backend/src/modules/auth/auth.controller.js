import { asyncHandler } from "../../utils/asyncHandler.js";
import { authService } from "./auth.service.js";

export const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body);
  res.status(201).json({
    success: true,
    data: result,
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const result = await authService.verifyEmail(req.body);
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const resendOtp = asyncHandler(async (req, res) => {
  const result = await authService.resendOtp(req.body);
  res.status(200).json({
    success: true,
    data: result,
  });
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
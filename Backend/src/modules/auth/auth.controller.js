import { asyncHandler } from "../../utils/asyncHandler.js";
import { authService } from "./auth.service.js";
import { config } from "../../config/index.js";
import { getRefreshCookieOptions } from "../../utils/token.js";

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

export const login = asyncHandler(async (req, res) => {
  const { accessToken, rawRefreshToken, user } = await authService.login(req.body);

  res.cookie(config.refreshToken.cookieName, rawRefreshToken, getRefreshCookieOptions());

  res.status(200).json({
    success: true,
    data: {
      accessToken,
      user,
    },
  });
});

export const googleAuth = asyncHandler(async (req, res) => {
  const { accessToken, rawRefreshToken, user } = await authService.googleAuth(req.body);

  res.cookie(config.refreshToken.cookieName, rawRefreshToken, getRefreshCookieOptions());

  res.status(200).json({
    success: true,
    data: {
      accessToken,
      user,
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies[config.refreshToken.cookieName];
  const { accessToken, newRawRefreshToken } = await authService.refresh(rawRefreshToken);

  res.cookie(config.refreshToken.cookieName, newRawRefreshToken, getRefreshCookieOptions());

  res.status(200).json({
    success: true,
    data: {
      accessToken,
    },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getMe(req.user.id);
  res.status(200).json({
    success: true,
    data: {
      user,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies[config.refreshToken.cookieName];
  const result = await authService.logout(rawRefreshToken);

  res.clearCookie(config.refreshToken.cookieName, getRefreshCookieOptions());

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(req.body);
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword(req.body);
  res.status(200).json({
    success: true,
    data: result,
  });
});
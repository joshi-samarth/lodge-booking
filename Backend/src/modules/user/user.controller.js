import { asyncHandler } from "../../utils/asyncHandler.js";
import { userService } from "./user.service.js";

export const getMe = asyncHandler(async (req, res) => {
  const profile = await userService.getProfile(req.user.id);
  res.status(200).json({
    success: true,
    data: {
      user: profile,
    },
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const updatedProfile = await userService.updateProfile(req.user.id, req.body);
  res.status(200).json({
    success: true,
    message: "Profile updated successfully.",
    data: {
      user: updatedProfile,
    },
  });
});

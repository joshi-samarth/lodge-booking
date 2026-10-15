import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { logger } from "../../utils/logger.js";

function formatSafeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    authProvider: user.authProvider,
    hasPassword: Boolean(user.passwordHash),
    emailVerified: user.emailVerified,
    profileImage: user.profileImage,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const userService = {
  /**
   * Get safe profile of currently authenticated user.
   * @param {string} userId
   */
  async getProfile(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    return formatSafeUser(user);
  },

  /**
   * Update profile fields (name, phone) for authenticated user.
   * Disallows modifying role, email, passwordHash, googleId, etc.
   * @param {string} userId
   * @param {Object} data
   */
  async updateProfile(userId, data) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppError("User not found", 404);
    }

    const updateData = {};

    if (data.name !== undefined) {
      updateData.name = data.name.trim();
    }

    if (data.phone !== undefined) {
      if (data.phone === null || data.phone === "") {
        updateData.phone = null;
      } else {
        // Normalize phone: strip spaces and dashes
        const cleaned = data.phone.trim().replace(/[\s-]/g, "");
        updateData.phone = cleaned;
      }
    }

    if (Object.keys(updateData).length === 0) {
      return formatSafeUser(user);
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    logger.info(
      { event: "user.profile.updated", userId, updatedFields: Object.keys(updateData) },
      "User profile updated successfully."
    );

    return formatSafeUser(updatedUser);
  },
};

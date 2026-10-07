import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { createSlug } from "../../utils/slug.js";
import { logger } from "../../utils/logger.js";

export class RoomTypeService {
  /**
   * Retrieves list of room types for a given lodge (Public).
   * @param {string} lodgeId
   */
  async getRoomTypesByLodge(lodgeId) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    const roomTypes = await prisma.roomType.findMany({
      where: { lodgeId },
      orderBy: { name: "asc" },
    });

    return roomTypes;
  }

  /**
   * Creates a new RoomType classification for a lodge (ADMIN only).
   * @param {string} lodgeId
   * @param {Object} input
   */
  async createRoomType(lodgeId, input) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    const name = input.name.trim();
    const slug = input.slug ? createSlug(input.slug) : createSlug(name);

    if (!slug) {
      throw new AppError("Invalid room type name or slug", 400);
    }

    // Uniqueness checks within lodge
    const existingName = await prisma.roomType.findFirst({
      where: { lodgeId, name },
    });

    if (existingName) {
      throw new AppError(
        "A room type with this name already exists for this lodge",
        400
      );
    }

    const existingSlug = await prisma.roomType.findFirst({
      where: { lodgeId, slug },
    });

    if (existingSlug) {
      throw new AppError(
        "A room type with this slug already exists for this lodge",
        400
      );
    }

    const roomType = await prisma.roomType.create({
      data: {
        lodgeId,
        name,
        slug,
      },
    });

    logger.info(
      { event: "roomType.created", roomTypeId: roomType.id, lodgeId },
      "RoomType created successfully."
    );

    return roomType;
  }

  /**
   * Updates an existing RoomType (ADMIN only).
   * @param {string} id
   * @param {Object} input
   */
  async updateRoomType(id, input) {
    const existing = await prisma.roomType.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Room type not found", 404);
    }

    const newName = input.name !== undefined ? input.name.trim() : existing.name;
    const newSlug =
      input.slug !== undefined
        ? createSlug(input.slug)
        : input.name !== undefined
        ? createSlug(input.name)
        : existing.slug;

    if (!newSlug) {
      throw new AppError("Invalid room type name or slug", 400);
    }

    // Name uniqueness check within lodge
    if (newName !== existing.name) {
      const duplicateName = await prisma.roomType.findFirst({
        where: {
          lodgeId: existing.lodgeId,
          name: newName,
          NOT: { id },
        },
      });

      if (duplicateName) {
        throw new AppError(
          "A room type with this name already exists for this lodge",
          400
        );
      }
    }

    // Slug uniqueness check within lodge
    if (newSlug !== existing.slug) {
      const duplicateSlug = await prisma.roomType.findFirst({
        where: {
          lodgeId: existing.lodgeId,
          slug: newSlug,
          NOT: { id },
        },
      });

      if (duplicateSlug) {
        throw new AppError(
          "A room type with this slug already exists for this lodge",
          400
        );
      }
    }

    const updated = await prisma.roomType.update({
      where: { id },
      data: {
        name: newName,
        slug: newSlug,
      },
    });

    logger.info(
      { event: "roomType.updated", roomTypeId: id, lodgeId: existing.lodgeId },
      "RoomType updated successfully."
    );

    return updated;
  }

  /**
   * Deletes a RoomType if no associated physical rooms exist (ADMIN only).
   * @param {string} id
   */
  async deleteRoomType(id) {
    const existing = await prisma.roomType.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Room type not found", 404);
    }

    // Safety check: Do not allow deletion if associated physical rooms exist
    const associatedRoomsCount = await prisma.room.count({
      where: { roomTypeId: id },
    });

    if (associatedRoomsCount > 0) {
      logger.warn(
        { event: "roomType.delete.rejected", roomTypeId: id, count: associatedRoomsCount },
        "RoomType deletion rejected: associated physical rooms exist."
      );
      throw new AppError(
        "Cannot delete room type because associated rooms exist. Please reassign or delete the rooms first.",
        400
      );
    }

    await prisma.roomType.delete({
      where: { id },
    });

    logger.info(
      { event: "roomType.deleted", roomTypeId: id, lodgeId: existing.lodgeId },
      "RoomType deleted successfully."
    );

    return {
      message: "Room type deleted successfully",
    };
  }
}

export const roomTypeService = new RoomTypeService();

import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { logger } from "../../utils/logger.js";
import { isUuid } from "../../utils/validators.js";

export class AmenityService {
  /**
   * List all global amenities (Public)
   */
  async getAllAmenities() {
    return await prisma.amenity.findMany({
      orderBy: { name: "asc" },
    });
  }

  /**
   * Create a new Amenity (ADMIN only)
   * @param {Object} input
   */
  async createAmenity(input) {
    const name = input.name.trim();

    const existing = await prisma.amenity.findUnique({
      where: { name },
    });

    if (existing) {
      throw new AppError("An amenity with this name already exists", 400);
    }

    const amenity = await prisma.amenity.create({
      data: {
        name,
        icon: input.icon ? input.icon.trim() : null,
      },
    });

    logger.info({ event: "amenity.created", amenityId: amenity.id, name }, "Amenity created successfully.");

    return amenity;
  }

  /**
   * Update an Amenity (ADMIN only)
   * @param {string} id
   * @param {Object} input
   */
  async updateAmenity(id, input) {
    const existing = await prisma.amenity.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Amenity not found", 404);
    }

    const updateData = {};

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (name !== existing.name) {
        const duplicate = await prisma.amenity.findUnique({
          where: { name },
        });

        if (duplicate) {
          throw new AppError("An amenity with this name already exists", 400);
        }

        updateData.name = name;
      }
    }

    if (input.icon !== undefined) {
      updateData.icon = input.icon ? input.icon.trim() : null;
    }

    const updated = await prisma.amenity.update({
      where: { id },
      data: updateData,
    });

    logger.info({ event: "amenity.updated", amenityId: id }, "Amenity updated successfully.");

    return updated;
  }

  /**
   * Delete an Amenity safely (ADMIN only)
   * @param {string} id
   */
  async deleteAmenity(id) {
    const existing = await prisma.amenity.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Amenity not found", 404);
    }

    await prisma.amenity.delete({
      where: { id },
    });

    logger.info({ event: "amenity.deleted", amenityId: id }, "Amenity deleted successfully.");

    return {
      message: "Amenity deleted successfully",
    };
  }

  /**
   * Get amenities assigned to a room (Public)
   * @param {string} roomId
   */
  async getRoomAmenities(roomId) {
    const room = await prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room) {
      throw new AppError("Room not found", 404);
    }

    const roomAmenities = await prisma.roomAmenity.findMany({
      where: { roomId },
      include: {
        amenity: true,
      },
    });

    return roomAmenities.map((ra) => ra.amenity);
  }

  /**
   * Replace complete amenity assignment for a room atomically (ADMIN only)
   * @param {string} roomId
   * @param {string[]} amenityIds
   */
  async updateRoomAmenities(roomId, amenityIds) {
    const room = await prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room) {
      throw new AppError("Room not found", 404);
    }

    const uniqueIds = Array.from(new Set(amenityIds));
    // A malformed id is an unknown amenity: same 400 as any other invalid id (not a database cast error)
    if (uniqueIds.some((id) => !isUuid(id))) {
      throw new AppError("One or more amenity IDs are invalid", 400);
    }

    if (uniqueIds.length > 0) {
      const foundAmenities = await prisma.amenity.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true },
      });

      if (foundAmenities.length !== uniqueIds.length) {
        throw new AppError("One or more amenity IDs are invalid", 400);
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.roomAmenity.deleteMany({
        where: { roomId },
      });

      if (uniqueIds.length > 0) {
        await tx.roomAmenity.createMany({
          data: uniqueIds.map((amenityId) => ({
            roomId,
            amenityId,
          })),
        });
      }
    });

    logger.info(
      { event: "room.amenities.updated", roomId, count: uniqueIds.length },
      "Room amenity assignments replaced successfully."
    );

    return await this.getRoomAmenities(roomId);
  }

  /**
   * Get amenities assigned to a lodge (Public)
   * @param {string} lodgeId
   */
  async getLodgeAmenities(lodgeId) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    const lodgeAmenities = await prisma.lodgeAmenity.findMany({
      where: { lodgeId },
      include: {
        amenity: true,
      },
    });

    return lodgeAmenities.map((la) => la.amenity);
  }

  /**
   * Replace complete amenity assignment for a lodge atomically (ADMIN only)
   * @param {string} lodgeId
   * @param {string[]} amenityIds
   */
  async updateLodgeAmenities(lodgeId, amenityIds) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    const uniqueIds = Array.from(new Set(amenityIds));
    // A malformed id is an unknown amenity: same 400 as any other invalid id (not a database cast error)
    if (uniqueIds.some((id) => !isUuid(id))) {
      throw new AppError("One or more amenity IDs are invalid", 400);
    }

    if (uniqueIds.length > 0) {
      const foundAmenities = await prisma.amenity.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true },
      });

      if (foundAmenities.length !== uniqueIds.length) {
        throw new AppError("One or more amenity IDs are invalid", 400);
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.lodgeAmenity.deleteMany({
        where: { lodgeId },
      });

      if (uniqueIds.length > 0) {
        await tx.lodgeAmenity.createMany({
          data: uniqueIds.map((amenityId) => ({
            lodgeId,
            amenityId,
          })),
        });
      }
    });

    logger.info(
      { event: "lodge.amenities.updated", lodgeId, count: uniqueIds.length },
      "Lodge amenity assignments replaced successfully."
    );

    return await this.getLodgeAmenities(lodgeId);
  }
}

export const amenityService = new AmenityService();

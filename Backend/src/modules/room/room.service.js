import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { logger } from "../../utils/logger.js";

export class RoomService {
  /**
   * Retrieves paginated & filtered physical rooms.
   * Public requests strictly filter for status = ACTIVE.
   * ADMIN requests can view all statuses or filter by specific status.
   * @param {Object} queryParams
   * @param {Object} [user]
   */
  async getRooms(queryParams, user) {
    const {
      lodgeId,
      roomTypeId,
      minPrice,
      maxPrice,
      maxAdults,
      maxChildren,
      status,
      page = 1,
      limit = 10,
    } = queryParams;

    const where = {};

    if (lodgeId) where.lodgeId = lodgeId;
    if (roomTypeId) {
      where.roomType = {
        OR: [{ id: roomTypeId }, { slug: roomTypeId }],
      };
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.pricePerNight = {};
      if (minPrice !== undefined) where.pricePerNight.gte = String(minPrice);
      if (maxPrice !== undefined) where.pricePerNight.lte = String(maxPrice);
    }

    if (maxAdults !== undefined) where.maxAdults = { gte: Number(maxAdults) };
    if (maxChildren !== undefined) where.maxChildren = { gte: Number(maxChildren) };

    // Visibility rules: ADMIN can view any status; Public strictly ACTIVE
    if (user?.role === "ADMIN") {
      if (status) {
        where.status = status;
      }
    } else {
      where.status = "ACTIVE";
    }

    const currentPage = Number(page) || 1;
    const currentLimit = Math.min(Number(limit) || 10, 50);
    const skip = (currentPage - 1) * currentLimit;

    const [total, rooms] = await Promise.all([
      prisma.room.count({ where }),
      prisma.room.findMany({
        where,
        include: {
          roomType: true,
          images: {
            orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
          },
          amenities: {
            include: {
              amenity: true,
            },
          },
        },
        skip,
        take: currentLimit,
        orderBy: { roomNumber: "asc" },
      }),
    ]);

    return {
      rooms,
      pagination: {
        page: currentPage,
        limit: currentLimit,
        total,
        totalPages: Math.ceil(total / currentLimit) || 1,
      },
    };
  }

  /**
   * Retrieves physical rooms for a specific lodge.
   * @param {string} lodgeId
   * @param {Object} queryParams
   * @param {Object} [user]
   */
  async getRoomsByLodge(lodgeId, queryParams, user) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    return await this.getRooms({ ...queryParams, lodgeId }, user);
  }

  /**
   * Retrieves single physical room details.
   * @param {string} id
   * @param {Object} [user]
   */
  async getRoomById(id, user) {
    const room = await prisma.room.findUnique({
      where: { id },
      include: {
        roomType: true,
        lodge: {
          include: {
            amenities: {
              include: {
                amenity: true,
              },
            },
          },
        },
        amenities: {
          include: {
            amenity: true,
          },
        },
        images: {
          orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
        },
      },
    });

    if (!room) {
      throw new AppError("Room not found", 404);
    }

    // Public visibility check: Public users cannot view non-ACTIVE rooms
    if (user?.role !== "ADMIN" && room.status !== "ACTIVE") {
      throw new AppError("Room not found", 404);
    }

    // Derive effective room amenities: Lodge Amenities UNION Room Amenities
    const lodgeAmenities = (room.lodge?.amenities || []).map((la) => ({
      ...la.amenity,
      scope: "LODGE",
    }));

    const roomAmenities = (room.amenities || []).map((ra) => ({
      ...ra.amenity,
      scope: "ROOM",
    }));

    const effectiveMap = new Map();
    for (const a of lodgeAmenities) {
      effectiveMap.set(a.id, a);
    }
    for (const a of roomAmenities) {
      effectiveMap.set(a.id, a);
    }

    return {
      ...room,
      lodgeAmenities,
      roomAmenities,
      effectiveAmenities: Array.from(effectiveMap.values()),
    };
  }

  /**
   * Creates a new physical Room (ADMIN only).
   * @param {string} lodgeId
   * @param {Object} input
   */
  async createRoom(lodgeId, input) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    const roomType = await prisma.roomType.findUnique({
      where: { id: input.roomTypeId },
    });

    if (!roomType || roomType.lodgeId !== lodgeId) {
      throw new AppError("Invalid room type for this lodge", 400);
    }

    const roomNumber = input.roomNumber.trim();
    const existingNumber = await prisma.room.findUnique({
      where: {
        lodgeId_roomNumber: {
          lodgeId,
          roomNumber,
        },
      },
    });

    if (existingNumber) {
      throw new AppError("Room number already exists in this lodge", 400);
    }

    const calculatedOccupancy = Number(input.maxAdults) + Number(input.maxChildren);
    if (input.maxOccupancy !== undefined && Number(input.maxOccupancy) !== calculatedOccupancy) {
      throw new AppError("Total max occupancy must equal max adults plus max children", 400);
    }

    const room = await prisma.room.create({
      data: {
        lodgeId,
        roomTypeId: input.roomTypeId,
        roomNumber,
        name: input.name.trim(),
        description: input.description || null,
        pricePerNight: String(input.pricePerNight),
        maxAdults: input.maxAdults,
        maxChildren: input.maxChildren,
        maxOccupancy: calculatedOccupancy,
        bedConfiguration: input.bedConfiguration || null,
        floor: input.floor !== undefined && input.floor !== null ? Number(input.floor) : null,
        status: input.status || "ACTIVE",
      },
      include: {
        roomType: true,
      },
    });

    logger.info(
      { event: "room.created", roomId: room.id, roomNumber: room.roomNumber, lodgeId },
      "Physical room created successfully."
    );

    return room;
  }

  /**
   * Updates an existing physical Room (ADMIN only).
   * @param {string} id
   * @param {Object} input
   */
  async updateRoom(id, input) {
    const existing = await prisma.room.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Room not found", 404);
    }

    if (input.roomTypeId && input.roomTypeId !== existing.roomTypeId) {
      const roomType = await prisma.roomType.findUnique({
        where: { id: input.roomTypeId },
      });

      if (!roomType || roomType.lodgeId !== existing.lodgeId) {
        throw new AppError("Invalid room type for this lodge", 400);
      }
    }

    if (input.roomNumber && input.roomNumber.trim() !== existing.roomNumber) {
      const duplicateNumber = await prisma.room.findFirst({
        where: {
          lodgeId: existing.lodgeId,
          roomNumber: input.roomNumber.trim(),
          NOT: { id },
        },
      });

      if (duplicateNumber) {
        throw new AppError("Room number already exists in this lodge", 400);
      }
    }

    const newMaxAdults = input.maxAdults !== undefined ? input.maxAdults : existing.maxAdults;
    const newMaxChildren = input.maxChildren !== undefined ? input.maxChildren : existing.maxChildren;
    const calculatedOccupancy = newMaxAdults + newMaxChildren;

    if (input.maxOccupancy !== undefined && Number(input.maxOccupancy) !== calculatedOccupancy) {
      throw new AppError("Total max occupancy must equal max adults plus max children", 400);
    }

    const updateData = {};
    if (input.roomTypeId !== undefined) updateData.roomTypeId = input.roomTypeId;
    if (input.roomNumber !== undefined) updateData.roomNumber = input.roomNumber.trim();
    if (input.name !== undefined) updateData.name = input.name.trim();
    if (input.description !== undefined) updateData.description = input.description;
    if (input.pricePerNight !== undefined) updateData.pricePerNight = String(input.pricePerNight);
    if (input.maxAdults !== undefined) updateData.maxAdults = input.maxAdults;
    if (input.maxChildren !== undefined) updateData.maxChildren = input.maxChildren;
    if (input.maxAdults !== undefined || input.maxChildren !== undefined || input.maxOccupancy !== undefined) {
      updateData.maxOccupancy = calculatedOccupancy;
    }
    if (input.bedConfiguration !== undefined) updateData.bedConfiguration = input.bedConfiguration;
    if (input.floor !== undefined) updateData.floor = input.floor !== null ? Number(input.floor) : null;
    if (input.status !== undefined) updateData.status = input.status;

    const updated = await prisma.room.update({
      where: { id },
      data: updateData,
      include: {
        roomType: true,
        amenities: {
          include: {
            amenity: true,
          },
        },
      },
    });

    logger.info({ event: "room.updated", roomId: id }, "Physical room updated successfully.");

    return updated;
  }

  /**
   * Updates status of a physical room (ADMIN only).
   * @param {string} id
   * @param {string} status - ACTIVE, MAINTENANCE, or INACTIVE
   */
  async updateRoomStatus(id, status) {
    const existing = await prisma.room.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Room not found", 404);
    }

    const updated = await prisma.room.update({
      where: { id },
      data: { status },
      include: { roomType: true },
    });

    logger.info({ event: "room.status.updated", roomId: id, status }, "Room status updated successfully.");

    return updated;
  }

  /**
   * Safely deletes a physical room if no historical booking records exist (ADMIN only).
   * @param {string} id
   */
  async deleteRoom(id) {
    const existing = await prisma.room.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Room not found", 404);
    }

    // Safety check: Do not destroy historical booking relationships
    const bookingCount = await prisma.bookingRoom.count({
      where: { roomId: id },
    });

    if (bookingCount > 0) {
      logger.warn(
        { event: "room.delete.rejected", roomId: id, bookingCount },
        "Room hard-deletion rejected due to existing booking records."
      );
      throw new AppError(
        "Cannot hard delete room because historical booking records exist. Please set room status to INACTIVE instead.",
        400
      );
    }

    await prisma.room.delete({
      where: { id },
    });

    logger.info({ event: "room.deleted", roomId: id }, "Physical room deleted successfully.");

    return {
      message: "Room deleted successfully",
    };
  }
}

export const roomService = new RoomService();

import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { logger } from "../../utils/logger.js";

export class RoomBlockService {
  /**
   * List scheduled room blocks for a physical room (ADMIN only)
   * @param {string} roomId
   */
  async getRoomBlocks(roomId) {
    const room = await prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room) {
      throw new AppError("Room not found", 404);
    }

    return await prisma.roomBlock.findMany({
      where: { roomId },
      orderBy: { startDate: "asc" },
    });
  }

  /**
   * Create a scheduled RoomBlock with overlap & booking conflict validation (ADMIN only)
   * @param {string} roomId
   * @param {Object} input - { startDate, endDate, reason }
   */
  async createRoomBlock(roomId, input) {
    const start = new Date(input.startDate);
    const end = new Date(input.endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new AppError("Invalid date format provided", 400);
    }

    if (end <= start) {
      throw new AppError("End date must be strictly after start date", 400);
    }

    const createdBlock = await prisma.$transaction(async (tx) => {
      // 1. Lock room row for concurrency safety in MySQL
      await tx.$executeRaw`SELECT id FROM Room WHERE id = ${roomId} FOR UPDATE`;

      const room = await tx.room.findUnique({
        where: { id: roomId },
      });

      if (!room) {
        throw new AppError("Room not found", 404);
      }

      // 2. Overlap check with existing RoomBlocks: newStart < existingEnd AND newEnd > existingStart
      const overlappingBlock = await tx.roomBlock.findFirst({
        where: {
          roomId,
          startDate: { lt: end },
          endDate: { gt: start },
        },
      });

      if (overlappingBlock) {
        logger.warn(
          { event: "room.block.rejected", roomId, start, end, existingBlockId: overlappingBlock.id },
          "RoomBlock creation rejected due to overlapping date range."
        );
        throw new AppError("Room block dates overlap with an existing block", 409);
      }

      // 3. Conflict check with active/confirmed/pending reservations
      const now = new Date();
      const conflictingBooking = await tx.bookingRoom.findFirst({
        where: {
          roomId,
          booking: {
            checkInDate: { lt: end },
            checkOutDate: { gt: start },
            OR: [
              { status: { in: ["CONFIRMED", "COMPLETED"] } },
              {
                status: "PENDING",
                OR: [
                  { expiresAt: null },
                  { expiresAt: { gt: now } },
                ],
              },
            ],
          },
        },
      });

      if (conflictingBooking) {
        logger.warn(
          { event: "room.block.rejected", roomId, start, end, bookingId: conflictingBooking.bookingId },
          "RoomBlock creation rejected due to conflicting confirmed booking."
        );
        throw new AppError("Cannot block room because a confirmed booking exists for this date range", 409);
      }

      // 4. Create RoomBlock record
      return await tx.roomBlock.create({
        data: {
          roomId,
          startDate: start,
          endDate: end,
          reason: input.reason ? input.reason.trim() : null,
        },
      });
    });

    logger.info(
      { event: "room.block.created", blockId: createdBlock.id, roomId, start, end },
      "Scheduled room block created successfully."
    );

    return createdBlock;
  }

  /**
   * Update an existing RoomBlock (ADMIN only)
   * @param {string} id
   * @param {Object} input - { startDate, endDate, reason }
   */
  async updateRoomBlock(id, input) {
    const existing = await prisma.roomBlock.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Room block not found", 404);
    }

    const start = input.startDate ? new Date(input.startDate) : existing.startDate;
    const end = input.endDate ? new Date(input.endDate) : existing.endDate;

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new AppError("Invalid date format provided", 400);
    }

    if (end <= start) {
      throw new AppError("End date must be strictly after start date", 400);
    }

    const updatedBlock = await prisma.$transaction(async (tx) => {
      // 1. Lock room row for concurrency safety in MySQL
      await tx.$executeRaw`SELECT id FROM Room WHERE id = ${existing.roomId} FOR UPDATE`;

      // 2. Overlap check with other RoomBlocks excluding self
      const overlappingBlock = await tx.roomBlock.findFirst({
        where: {
          roomId: existing.roomId,
          id: { not: id },
          startDate: { lt: end },
          endDate: { gt: start },
        },
      });

      if (overlappingBlock) {
        throw new AppError("Room block dates overlap with an existing block", 409);
      }

      // 3. Conflict check with active/confirmed/pending reservations
      const now = new Date();
      const conflictingBooking = await tx.bookingRoom.findFirst({
        where: {
          roomId: existing.roomId,
          booking: {
            checkInDate: { lt: end },
            checkOutDate: { gt: start },
            OR: [
              { status: { in: ["CONFIRMED", "COMPLETED"] } },
              {
                status: "PENDING",
                OR: [
                  { expiresAt: null },
                  { expiresAt: { gt: now } },
                ],
              },
            ],
          },
        },
      });

      if (conflictingBooking) {
        throw new AppError("Cannot block room because a confirmed booking exists for this date range", 409);
      }

      const updateData = {
        startDate: start,
        endDate: end,
      };

      if (input.reason !== undefined) {
        updateData.reason = input.reason ? input.reason.trim() : null;
      }

      return await tx.roomBlock.update({
        where: { id },
        data: updateData,
      });
    });

    logger.info(
      { event: "room.block.updated", blockId: id, roomId: existing.roomId },
      "Scheduled room block updated successfully."
    );

    return updatedBlock;
  }

  /**
   * Delete a scheduled RoomBlock (ADMIN only)
   * @param {string} id
   */
  async deleteRoomBlock(id) {
    const existing = await prisma.roomBlock.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Room block not found", 404);
    }

    await prisma.roomBlock.delete({
      where: { id },
    });

    logger.info(
      { event: "room.block.deleted", blockId: id, roomId: existing.roomId },
      "Scheduled room block deleted successfully."
    );

    return {
      message: "Room block deleted successfully",
    };
  }
}

export const roomBlockService = new RoomBlockService();

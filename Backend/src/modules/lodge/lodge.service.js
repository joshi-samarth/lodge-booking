import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { logger } from "../../utils/logger.js";

export class LodgeService {
  /**
   * Retrieves list of all lodges (Public).
   */
  async getAllLodges() {
    const lodges = await prisma.lodge.findMany({
      include: {
        roomTypes: true,
        rooms: true,
        _count: {
          select: {
            roomTypes: true,
            rooms: true,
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
      orderBy: { createdAt: "asc" },
    });

    return lodges;
  }

  /**
   * Retrieves single lodge by ID (Public).
   * @param {string} id
   */
  async getLodgeById(id) {
    const lodge = await prisma.lodge.findUnique({
      where: { id },
      include: {
        roomTypes: true,
        amenities: {
          include: {
            amenity: true,
          },
        },
        images: {
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    return lodge;
  }

  /**
   * Creates a new Lodge record (ADMIN only).
   * Enforces single-lodge business rule: Client operates a single lodge.
   * @param {Object} input
   */
  async createLodge(input) {
    // Single-lodge enforcement check
    const existingCount = await prisma.lodge.count();
    if (existingCount > 0) {
      logger.warn(
        { event: "lodge.create.rejected", reason: "SINGLE_LODGE_POLICY" },
        "Lodge creation rejected: A lodge already exists."
      );
      throw new AppError(
        "A lodge record already exists. This client operates a single lodge.",
        400
      );
    }

    const lodge = await prisma.$transaction(async (tx) => {
      const created = await tx.lodge.create({
        data: {
          name: input.name,
          description: input.description,
          phone: input.phone,
          email: input.email,
          addressLine: input.addressLine,
          city: input.city,
          state: input.state,
          country: input.country,
          pincode: input.pincode,
          latitude: input.latitude !== undefined && input.latitude !== null ? String(input.latitude) : null,
          longitude: input.longitude !== undefined && input.longitude !== null ? String(input.longitude) : null,
          googleMapsUrl: input.googleMapsUrl || null,
          checkInTime: input.checkInTime,
          checkOutTime: input.checkOutTime,
          houseRules: input.houseRules || null,
        },
      });

      if (input.amenityIds && Array.isArray(input.amenityIds) && input.amenityIds.length > 0) {
        const uniqueIds = Array.from(new Set(input.amenityIds));
        await tx.lodgeAmenity.createMany({
          data: uniqueIds.map((amenityId) => ({
            lodgeId: created.id,
            amenityId,
          })),
        });
      }

      return created;
    });

    logger.info({ event: "lodge.created", lodgeId: lodge.id }, "Lodge record created successfully.");

    return lodge;
  }

  /**
   * Updates an existing Lodge record (ADMIN only).
   * @param {string} id
   * @param {Object} input
   */
  async updateLodge(id, input) {
    const existing = await prisma.lodge.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Lodge not found", 404);
    }

    const updateData = {};
    if (input.name !== undefined) updateData.name = input.name;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.phone !== undefined) updateData.phone = input.phone;
    if (input.email !== undefined) updateData.email = input.email;
    if (input.addressLine !== undefined) updateData.addressLine = input.addressLine;
    if (input.city !== undefined) updateData.city = input.city;
    if (input.state !== undefined) updateData.state = input.state;
    if (input.country !== undefined) updateData.country = input.country;
    if (input.pincode !== undefined) updateData.pincode = input.pincode;
    if (input.latitude !== undefined) updateData.latitude = input.latitude !== null ? String(input.latitude) : null;
    if (input.longitude !== undefined) updateData.longitude = input.longitude !== null ? String(input.longitude) : null;
    if (input.googleMapsUrl !== undefined) updateData.googleMapsUrl = input.googleMapsUrl || null;
    if (input.checkInTime !== undefined) updateData.checkInTime = input.checkInTime;
    if (input.checkOutTime !== undefined) updateData.checkOutTime = input.checkOutTime;
    if (input.houseRules !== undefined) updateData.houseRules = input.houseRules;

    const updated = await prisma.lodge.update({
      where: { id },
      data: updateData,
    });

    if (input.amenityIds !== undefined && Array.isArray(input.amenityIds)) {
      const uniqueIds = Array.from(new Set(input.amenityIds));
      await prisma.$transaction(async (tx) => {
        await tx.lodgeAmenity.deleteMany({
          where: { lodgeId: id },
        });
        if (uniqueIds.length > 0) {
          await tx.lodgeAmenity.createMany({
            data: uniqueIds.map((amenityId) => ({
              lodgeId: id,
              amenityId,
            })),
          });
        }
      });
    }

    logger.info({ event: "lodge.updated", lodgeId: id }, "Lodge record updated successfully.");

    return updated;
  }
}

export const lodgeService = new LodgeService();

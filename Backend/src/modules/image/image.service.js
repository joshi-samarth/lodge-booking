import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { logger } from "../../utils/logger.js";
import { uploadToCloudinary, deleteFromCloudinary } from "../../config/cloudinary.js";

export class ImageService {
  /**
   * Upload images for a Lodge (ADMIN only)
   * @param {string} lodgeId
   * @param {Array<Express.Multer.File>} files
   */
  async uploadLodgeImages(lodgeId, files) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    if (!files || files.length === 0) {
      throw new AppError("No image files provided", 400);
    }

    // 1. Enforce maximum 8 images limit for Lodge
    const existingCount = await prisma.image.count({
      where: { lodgeId },
    });

    if (existingCount + files.length > 8) {
      throw new AppError(
        `A lodge can have a maximum of 8 images. Existing: ${existingCount}, Attempted: ${files.length}`,
        400
      );
    }

    logger.info(
      { event: "image.upload.started", ownerType: "LODGE", lodgeId, count: files.length },
      "Starting Cloudinary image upload for Lodge."
    );

    const uploadedAssets = [];

    try {
      // 2. Upload files to Cloudinary
      for (const file of files) {
        const result = await uploadToCloudinary(file.buffer, {
          folder: `lodge-booking/lodges/${lodgeId}`,
        });
        uploadedAssets.push(result);
      }

      // 3. Determine highest sortOrder
      const highestOrder = await prisma.image.findFirst({
        where: { lodgeId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });

      const startSortOrder = highestOrder ? highestOrder.sortOrder + 1 : 0;

      // 3. Insert Image records into database
      const createdImages = [];
      for (let i = 0; i < uploadedAssets.length; i++) {
        const asset = uploadedAssets[i];
        const isFirstOverall = existingCount === 0 && i === 0;

        const img = await prisma.image.create({
          data: {
            url: asset.url,
            publicId: asset.publicId,
            lodgeId: lodgeId, // Ownership rule: lodgeId populated
            roomId: null, // Ownership rule: roomId strictly null
            isPrimary: isFirstOverall,
            sortOrder: startSortOrder + i,
          },
        });
        createdImages.push(img);
      }

      logger.info(
        { event: "image.upload.success", ownerType: "LODGE", lodgeId, count: createdImages.length },
        "Lodge images uploaded and saved successfully."
      );

      return createdImages;
    } catch (error) {
      logger.error(
        { event: "image.upload.failed", ownerType: "LODGE", lodgeId, error: error.message },
        "Lodge image upload/DB save failed. Executing Cloudinary asset cleanup."
      );

      // Best-effort cleanup of newly created Cloudinary assets
      for (const asset of uploadedAssets) {
        await deleteFromCloudinary(asset.publicId);
      }

      throw error;
    }
  }

  /**
   * Upload images for a Room (ADMIN only)
   * @param {string} roomId
   * @param {Array<Express.Multer.File>} files
   */
  async uploadRoomImages(roomId, files) {
    const room = await prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room) {
      throw new AppError("Room not found", 404);
    }

    if (!files || files.length === 0) {
      throw new AppError("No image files provided", 400);
    }

    // 1. Enforce maximum 5 images limit for Room
    const existingCount = await prisma.image.count({
      where: { roomId },
    });

    if (existingCount + files.length > 5) {
      throw new AppError(
        `A room can have a maximum of 5 images. Existing: ${existingCount}, Attempted: ${files.length}`,
        400
      );
    }

    logger.info(
      { event: "image.upload.started", ownerType: "ROOM", roomId, count: files.length },
      "Starting Cloudinary image upload for Room."
    );

    const uploadedAssets = [];

    try {
      // 2. Upload files to Cloudinary
      for (const file of files) {
        const result = await uploadToCloudinary(file.buffer, {
          folder: `lodge-booking/rooms/${roomId}`,
        });
        uploadedAssets.push(result);
      }

      // 3. Determine highest sortOrder
      const highestOrder = await prisma.image.findFirst({
        where: { roomId },
        orderBy: { sortOrder: "desc" },
        select: { sortOrder: true },
      });

      const startSortOrder = highestOrder ? highestOrder.sortOrder + 1 : 0;

      // 3. Insert Image records into database
      const createdImages = [];
      for (let i = 0; i < uploadedAssets.length; i++) {
        const asset = uploadedAssets[i];
        const isFirstOverall = existingCount === 0 && i === 0;

        const img = await prisma.image.create({
          data: {
            url: asset.url,
            publicId: asset.publicId,
            lodgeId: null, // Ownership rule: lodgeId strictly null
            roomId: roomId, // Ownership rule: roomId populated
            isPrimary: isFirstOverall,
            sortOrder: startSortOrder + i,
          },
        });
        createdImages.push(img);
      }

      logger.info(
        { event: "image.upload.success", ownerType: "ROOM", roomId, count: createdImages.length },
        "Room images uploaded and saved successfully."
      );

      return createdImages;
    } catch (error) {
      logger.error(
        { event: "image.upload.failed", ownerType: "ROOM", roomId, error: error.message },
        "Room image upload/DB save failed. Executing Cloudinary asset cleanup."
      );

      // Best-effort cleanup of newly created Cloudinary assets
      for (const asset of uploadedAssets) {
        await deleteFromCloudinary(asset.publicId);
      }

      throw error;
    }
  }

  /**
   * Get public image gallery for a Lodge
   * @param {string} lodgeId
   */
  async getLodgeImages(lodgeId) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    const images = await prisma.image.findMany({
      where: { lodgeId },
      orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return images.map((img) => ({
      id: img.id,
      url: img.url,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    }));
  }

  /**
   * Get public image gallery for a Room (respects B2 visibility rules)
   * @param {string} roomId
   * @param {Object} [user]
   */
  async getRoomImages(roomId, user) {
    const room = await prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room) {
      throw new AppError("Room not found", 404);
    }

    // Public visibility check: Public users cannot view images of non-ACTIVE rooms
    if (user?.role !== "ADMIN" && room.status !== "ACTIVE") {
      throw new AppError("Room not found", 404);
    }

    const images = await prisma.image.findMany({
      where: { roomId },
      orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return images.map((img) => ({
      id: img.id,
      url: img.url,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    }));
  }

  /**
   * Mark an image as primary for its owner (ADMIN only)
   * @param {string} imageId
   */
  async setPrimaryImage(imageId) {
    const image = await prisma.image.findUnique({
      where: { id: imageId },
    });

    if (!image) {
      throw new AppError("Image not found", 404);
    }

    const isLodgeImage = Boolean(image.lodgeId);
    const ownerId = image.lodgeId || image.roomId;

    const updated = await prisma.$transaction(async (tx) => {
      // 1. Clear current primary image for this owner
      if (isLodgeImage) {
        await tx.image.updateMany({
          where: { lodgeId: ownerId, isPrimary: true },
          data: { isPrimary: false },
        });
      } else {
        await tx.image.updateMany({
          where: { roomId: ownerId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      // 2. Set target image as primary
      return await tx.image.update({
        where: { id: imageId },
        data: { isPrimary: true },
      });
    });

    logger.info(
      { event: "image.primary.updated", imageId, ownerType: isLodgeImage ? "LODGE" : "ROOM", ownerId },
      "Primary image updated successfully."
    );

    return updated;
  }

  /**
   * Reorder images for an owner (ADMIN only)
   * @param {Object} payload - { ownerType: 'LODGE' | 'ROOM', ownerId: string, imageIds: string[] }
   */
  async reorderImages({ ownerType, ownerId, imageIds }) {
    if (ownerType === "LODGE") {
      const lodge = await prisma.lodge.findUnique({ where: { id: ownerId } });
      if (!lodge) throw new AppError("Lodge not found", 404);
    } else {
      const room = await prisma.room.findUnique({ where: { id: ownerId } });
      if (!room) throw new AppError("Room not found", 404);
    }

    const where = ownerType === "LODGE" ? { lodgeId: ownerId } : { roomId: ownerId };
    const existingImages = await prisma.image.findMany({
      where,
      select: { id: true },
    });

    const existingIds = new Set(existingImages.map((img) => img.id));

    if (imageIds.length !== existingImages.length) {
      throw new AppError("imageIds array must contain all image IDs for the specified owner", 400);
    }

    const inputSet = new Set(imageIds);
    if (inputSet.size !== imageIds.length) {
      throw new AppError("Duplicate image IDs provided in reorder list", 400);
    }

    for (const id of imageIds) {
      if (!existingIds.has(id)) {
        throw new AppError(`Image ${id} does not belong to the specified ${ownerType.toLowerCase()}`, 400);
      }
    }

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < imageIds.length; i++) {
        await tx.image.update({
          where: { id: imageIds[i] },
          data: { sortOrder: i },
        });
      }
    });

    logger.info(
      { event: "image.reordered", ownerType, ownerId, count: imageIds.length },
      "Images reordered successfully."
    );

    return await prisma.image.findMany({
      where,
      orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
    });
  }

  /**
   * Delete an Image safely (ADMIN only)
   * @param {string} imageId
   */
  async deleteImage(imageId) {
    const image = await prisma.image.findUnique({
      where: { id: imageId },
    });

    if (!image) {
      throw new AppError("Image not found", 404);
    }

    const { lodgeId, roomId, isPrimary, publicId } = image;
    const isLodgeImage = Boolean(lodgeId);
    const ownerId = lodgeId || roomId;

    // 1. Delete asset from Cloudinary
    const cloudinaryDeleted = await deleteFromCloudinary(publicId);
    if (!cloudinaryDeleted) {
      logger.warn(
        { event: "image.delete.cloudinary.warning", imageId, publicId },
        "Cloudinary deletion returned non-ok status; proceeding with database record removal."
      );
    }

    // 2. Delete record from Database
    await prisma.image.delete({
      where: { id: imageId },
    });

    // 3. Compensation logic: If deleted image was primary, select new primary from remaining images
    if (isPrimary) {
      const remainingWhere = isLodgeImage ? { lodgeId: ownerId } : { roomId: ownerId };
      const nextPrimary = await prisma.image.findFirst({
        where: remainingWhere,
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });

      if (nextPrimary) {
        await prisma.image.update({
          where: { id: nextPrimary.id },
          data: { isPrimary: true },
        });
        logger.info(
          { event: "image.primary.auto_assigned", imageId: nextPrimary.id, ownerId },
          "Automatically assigned new primary image following primary image deletion."
        );
      }
    }

    logger.info({ event: "image.delete.success", imageId, publicId }, "Image deleted successfully.");

    return {
      message: "Image deleted successfully",
    };
  }
}

export const imageService = new ImageService();

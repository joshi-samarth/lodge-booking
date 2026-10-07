import { asyncHandler } from "../../utils/asyncHandler.js";
import { imageService } from "./image.service.js";

export class ImageController {
  /**
   * POST /lodges/:lodgeId/images — Upload images for a lodge (ADMIN)
   */
  uploadLodgeImages = asyncHandler(async (req, res) => {
    const images = await imageService.uploadLodgeImages(req.params.lodgeId, req.files);
    res.status(201).json({
      success: true,
      message: "Lodge images uploaded successfully",
      data: images,
    });
  });

  /**
   * POST /rooms/:roomId/images — Upload images for a physical room (ADMIN)
   */
  uploadRoomImages = asyncHandler(async (req, res) => {
    const images = await imageService.uploadRoomImages(req.params.roomId, req.files);
    res.status(201).json({
      success: true,
      message: "Room images uploaded successfully",
      data: images,
    });
  });

  /**
   * GET /lodges/:lodgeId/images — Retrieve public image gallery for a lodge
   */
  getLodgeImages = asyncHandler(async (req, res) => {
    const images = await imageService.getLodgeImages(req.params.lodgeId);
    res.status(200).json({
      success: true,
      data: images,
    });
  });

  /**
   * GET /rooms/:roomId/images — Retrieve public image gallery for a room (Public/Admin)
   */
  getRoomImages = asyncHandler(async (req, res) => {
    const images = await imageService.getRoomImages(req.params.roomId, req.user);
    res.status(200).json({
      success: true,
      data: images,
    });
  });

  /**
   * PATCH /images/:imageId/primary — Mark an image as primary for its owner (ADMIN)
   */
  setPrimaryImage = asyncHandler(async (req, res) => {
    const image = await imageService.setPrimaryImage(req.params.imageId);
    res.status(200).json({
      success: true,
      message: "Primary image updated successfully",
      data: image,
    });
  });

  /**
   * PUT /images/reorder — Reorder image list for an owner (ADMIN)
   */
  reorderImages = asyncHandler(async (req, res) => {
    const images = await imageService.reorderImages(req.body);
    res.status(200).json({
      success: true,
      message: "Images reordered successfully",
      data: images,
    });
  });

  /**
   * DELETE /images/:imageId — Delete an image safely (ADMIN)
   */
  deleteImage = asyncHandler(async (req, res) => {
    const result = await imageService.deleteImage(req.params.imageId);
    res.status(200).json({
      success: true,
      message: result.message,
    });
  });
}

export const imageController = new ImageController();

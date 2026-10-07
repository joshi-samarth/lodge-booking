import { asyncHandler } from "../../utils/asyncHandler.js";
import { roomTypeService } from "./roomType.service.js";

export class RoomTypeController {
  /**
   * GET /lodges/:lodgeId/room-types — List room types for a lodge (Public)
   */
  getRoomTypesByLodge = asyncHandler(async (req, res) => {
    const roomTypes = await roomTypeService.getRoomTypesByLodge(req.params.lodgeId);
    res.status(200).json({
      success: true,
      data: roomTypes,
    });
  });

  /**
   * POST /lodges/:lodgeId/room-types — Create a room type classification (ADMIN)
   */
  createRoomType = asyncHandler(async (req, res) => {
    const roomType = await roomTypeService.createRoomType(req.params.lodgeId, req.body);
    res.status(201).json({
      success: true,
      message: "Room type created successfully",
      data: roomType,
    });
  });

  /**
   * PATCH /room-types/:id — Update a room type classification (ADMIN)
   */
  updateRoomType = asyncHandler(async (req, res) => {
    const roomType = await roomTypeService.updateRoomType(req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: "Room type updated successfully",
      data: roomType,
    });
  });

  /**
   * DELETE /room-types/:id — Delete a room type classification (ADMIN)
   */
  deleteRoomType = asyncHandler(async (req, res) => {
    const result = await roomTypeService.deleteRoomType(req.params.id);
    res.status(200).json({
      success: true,
      message: result.message,
    });
  });
}

export const roomTypeController = new RoomTypeController();

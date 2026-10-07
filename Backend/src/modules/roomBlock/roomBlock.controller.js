import { asyncHandler } from "../../utils/asyncHandler.js";
import { roomBlockService } from "./roomBlock.service.js";

export class RoomBlockController {
  /**
   * GET /rooms/:roomId/blocks — List blocks for a physical room (ADMIN)
   */
  getRoomBlocks = asyncHandler(async (req, res) => {
    const blocks = await roomBlockService.getRoomBlocks(req.params.roomId);
    res.status(200).json({
      success: true,
      data: blocks,
    });
  });

  /**
   * POST /rooms/:roomId/blocks — Create a block for a physical room (ADMIN)
   */
  createRoomBlock = asyncHandler(async (req, res) => {
    const block = await roomBlockService.createRoomBlock(req.params.roomId, req.body);
    res.status(201).json({
      success: true,
      message: "Room block created successfully",
      data: block,
    });
  });

  /**
   * PATCH /room-blocks/:id — Update an existing room block (ADMIN)
   */
  updateRoomBlock = asyncHandler(async (req, res) => {
    const block = await roomBlockService.updateRoomBlock(req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: "Room block updated successfully",
      data: block,
    });
  });

  /**
   * DELETE /room-blocks/:id — Delete a room block (ADMIN)
   */
  deleteRoomBlock = asyncHandler(async (req, res) => {
    const result = await roomBlockService.deleteRoomBlock(req.params.id);
    res.status(200).json({
      success: true,
      message: result.message,
    });
  });
}

export const roomBlockController = new RoomBlockController();

import { asyncHandler } from "../../utils/asyncHandler.js";
import { roomService } from "./room.service.js";

export class RoomController {
  /**
   * GET /rooms — List all rooms (Public/Admin)
   */
  getRooms = asyncHandler(async (req, res) => {
    const result = await roomService.getRooms(req.query, req.user);
    res.status(200).json({
      success: true,
      data: result.rooms,
      pagination: result.pagination,
    });
  });

  /**
   * GET /lodges/:lodgeId/rooms — List rooms for a specific lodge (Public/Admin)
   */
  getRoomsByLodge = asyncHandler(async (req, res) => {
    const result = await roomService.getRoomsByLodge(req.params.lodgeId, req.query, req.user);
    res.status(200).json({
      success: true,
      data: result.rooms,
      pagination: result.pagination,
    });
  });

  /**
   * GET /rooms/:id — Get details of a physical room (Public/Admin)
   */
  getRoomById = asyncHandler(async (req, res) => {
    const room = await roomService.getRoomById(req.params.id, req.user);
    res.status(200).json({
      success: true,
      data: room,
    });
  });

  /**
   * POST /lodges/:lodgeId/rooms — Create a physical room (ADMIN)
   */
  createRoom = asyncHandler(async (req, res) => {
    const room = await roomService.createRoom(req.params.lodgeId, req.body);
    res.status(201).json({
      success: true,
      message: "Room created successfully",
      data: room,
    });
  });

  /**
   * PATCH /rooms/:id — Update physical room details (ADMIN)
   */
  updateRoom = asyncHandler(async (req, res) => {
    const room = await roomService.updateRoom(req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: "Room updated successfully",
      data: room,
    });
  });

  /**
   * PATCH /rooms/:id/status — Update physical room status (ADMIN)
   */
  updateRoomStatus = asyncHandler(async (req, res) => {
    const room = await roomService.updateRoomStatus(req.params.id, req.body.status);
    res.status(200).json({
      success: true,
      message: "Room status updated successfully",
      data: room,
    });
  });

  /**
   * DELETE /rooms/:id — Delete a physical room safely (ADMIN)
   */
  deleteRoom = asyncHandler(async (req, res) => {
    const result = await roomService.deleteRoom(req.params.id);
    res.status(200).json({
      success: true,
      message: result.message,
    });
  });
}

export const roomController = new RoomController();

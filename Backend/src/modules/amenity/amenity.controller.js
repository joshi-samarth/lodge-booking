import { asyncHandler } from "../../utils/asyncHandler.js";
import { amenityService } from "./amenity.service.js";

export class AmenityController {
  /**
   * GET /amenities — List all global amenities (Public)
   */
  getAllAmenities = asyncHandler(async (_req, res) => {
    const amenities = await amenityService.getAllAmenities();
    res.status(200).json({
      success: true,
      data: amenities,
    });
  });

  /**
   * POST /amenities — Create a new amenity (ADMIN)
   */
  createAmenity = asyncHandler(async (req, res) => {
    const amenity = await amenityService.createAmenity(req.body);
    res.status(201).json({
      success: true,
      message: "Amenity created successfully",
      data: amenity,
    });
  });

  /**
   * PATCH /amenities/:id — Update an amenity (ADMIN)
   */
  updateAmenity = asyncHandler(async (req, res) => {
    const amenity = await amenityService.updateAmenity(req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: "Amenity updated successfully",
      data: amenity,
    });
  });

  /**
   * DELETE /amenities/:id — Delete an amenity safely (ADMIN)
   */
  deleteAmenity = asyncHandler(async (req, res) => {
    const result = await amenityService.deleteAmenity(req.params.id);
    res.status(200).json({
      success: true,
      message: result.message,
    });
  });

  /**
   * GET /rooms/:id/amenities — Get amenities assigned to a room (Public)
   */
  getRoomAmenities = asyncHandler(async (req, res) => {
    const amenities = await amenityService.getRoomAmenities(req.params.id);
    res.status(200).json({
      success: true,
      data: amenities,
    });
  });

  /**
   * PUT /rooms/:id/amenities — Replace complete room amenity assignment (ADMIN)
   */
  updateRoomAmenities = asyncHandler(async (req, res) => {
    const amenities = await amenityService.updateRoomAmenities(
      req.params.id,
      req.body.amenityIds
    );
    res.status(200).json({
      success: true,
      message: "Room amenity assignments updated successfully",
      data: amenities,
    });
  });

  /**
   * GET /lodges/:lodgeId/amenities — Get amenities assigned to a lodge (Public)
   */
  getLodgeAmenities = asyncHandler(async (req, res) => {
    const amenities = await amenityService.getLodgeAmenities(req.params.lodgeId);
    res.status(200).json({
      success: true,
      data: amenities,
    });
  });

  /**
   * PUT /lodges/:lodgeId/amenities — Replace complete lodge amenity assignment (ADMIN)
   */
  updateLodgeAmenities = asyncHandler(async (req, res) => {
    const amenities = await amenityService.updateLodgeAmenities(
      req.params.lodgeId,
      req.body.amenityIds
    );
    res.status(200).json({
      success: true,
      message: "Lodge amenity assignments updated successfully",
      data: amenities,
    });
  });
}

export const amenityController = new AmenityController();

import { asyncHandler } from "../../utils/asyncHandler.js";
import { lodgeService } from "./lodge.service.js";

export class LodgeController {
  /**
   * GET /lodges — List all lodges (Public)
   */
  getAllLodges = asyncHandler(async (_req, res) => {
    const lodges = await lodgeService.getAllLodges();
    res.status(200).json({
      success: true,
      data: lodges,
    });
  });

  /**
   * GET /lodges/:id — Get single lodge details (Public)
   */
  getLodgeById = asyncHandler(async (req, res) => {
    const lodge = await lodgeService.getLodgeById(req.params.id);
    res.status(200).json({
      success: true,
      data: lodge,
    });
  });

  /**
   * POST /lodges — Create initial lodge record (ADMIN)
   */
  createLodge = asyncHandler(async (req, res) => {
    const lodge = await lodgeService.createLodge(req.body);
    res.status(201).json({
      success: true,
      message: "Lodge created successfully",
      data: lodge,
    });
  });

  /**
   * PATCH /lodges/:id — Update existing lodge (ADMIN)
   */
  updateLodge = asyncHandler(async (req, res) => {
    const lodge = await lodgeService.updateLodge(req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: "Lodge updated successfully",
      data: lodge,
    });
  });
}

export const lodgeController = new LodgeController();

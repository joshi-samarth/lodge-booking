import { asyncHandler } from "../../utils/asyncHandler.js";
import { availabilityService } from "./availability.service.js";

export class AvailabilityController {
  /**
   * GET /availability — Public date-based physical room availability search
   */
  getAvailability = asyncHandler(async (req, res) => {
    const result = await availabilityService.getAvailability(req.query);

    res.status(200).json({
      success: true,
      data: result,
    });
  });
}

export const availabilityController = new AvailabilityController();

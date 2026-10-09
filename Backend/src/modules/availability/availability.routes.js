import { Router } from "express";
import { availabilityController } from "./availability.controller.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { getAvailabilitySchema } from "./availability.schema.js";

const router = Router();

/**
 * @route GET /availability
 * @desc Search available physical rooms for date range [checkIn, checkOut)
 * @access Public (No authentication required)
 */
router.get(
  "/",
  validateRequest(getAvailabilitySchema),
  availabilityController.getAvailability
);

export default router;

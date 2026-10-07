import { Router } from "express";
import { amenityController } from "./amenity.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  createAmenitySchema,
  updateAmenitySchema,
  deleteAmenitySchema,
} from "./amenity.schema.js";

const router = Router();

// Public Amenity Discovery
router.get("/", amenityController.getAllAmenities);

// Admin Amenity Management
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(createAmenitySchema),
  amenityController.createAmenity
);

router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(updateAmenitySchema),
  amenityController.updateAmenity
);

router.delete(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(deleteAmenitySchema),
  amenityController.deleteAmenity
);

export default router;

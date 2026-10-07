import { Router } from "express";
import { imageController } from "./image.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  setPrimaryImageSchema,
  deleteImageSchema,
  reorderImagesSchema,
} from "./image.schema.js";

const router = Router();

// Admin Image Operations
router.patch(
  "/:imageId/primary",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(setPrimaryImageSchema),
  imageController.setPrimaryImage
);

router.put(
  "/reorder",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(reorderImagesSchema),
  imageController.reorderImages
);

router.delete(
  "/:imageId",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(deleteImageSchema),
  imageController.deleteImage
);

export default router;

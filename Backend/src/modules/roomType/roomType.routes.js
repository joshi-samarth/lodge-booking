import { Router } from "express";
import { roomTypeController } from "./roomType.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  updateRoomTypeSchema,
  deleteRoomTypeSchema,
} from "./roomType.schema.js";

const router = Router();

// Admin RoomType Operations
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(updateRoomTypeSchema),
  roomTypeController.updateRoomType
);

router.delete(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(deleteRoomTypeSchema),
  roomTypeController.deleteRoomType
);

export default router;

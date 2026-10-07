import { Router } from "express";
import { roomBlockController } from "./roomBlock.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  updateRoomBlockSchema,
  deleteRoomBlockSchema,
} from "./roomBlock.schema.js";

const router = Router();

// Admin RoomBlock Management
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(updateRoomBlockSchema),
  roomBlockController.updateRoomBlock
);

router.delete(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(deleteRoomBlockSchema),
  roomBlockController.deleteRoomBlock
);

export default router;

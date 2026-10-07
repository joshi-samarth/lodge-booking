import { Router } from "express";
import { lodgeController } from "./lodge.controller.js";
import { roomTypeController } from "../roomType/roomType.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  createLodgeSchema,
  updateLodgeSchema,
  getLodgeByIdSchema,
} from "./lodge.schema.js";
import {
  createRoomTypeSchema,
  getRoomTypesByLodgeSchema,
} from "../roomType/roomType.schema.js";

const router = Router();

// Public Lodge Discovery
router.get("/", lodgeController.getAllLodges);
router.get("/:id", validateRequest(getLodgeByIdSchema), lodgeController.getLodgeById);

// Admin Lodge Operations
router.post(
  "/",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(createLodgeSchema),
  lodgeController.createLodge
);

router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(updateLodgeSchema),
  lodgeController.updateLodge
);

// RoomType sub-routes under Lodge context
router.get(
  "/:lodgeId/room-types",
  validateRequest(getRoomTypesByLodgeSchema),
  roomTypeController.getRoomTypesByLodge
);

router.post(
  "/:lodgeId/room-types",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(createRoomTypeSchema),
  roomTypeController.createRoomType
);

export default router;

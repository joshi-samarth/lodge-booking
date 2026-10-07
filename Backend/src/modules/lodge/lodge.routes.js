import { Router } from "express";
import { lodgeController } from "./lodge.controller.js";
import { roomTypeController } from "../roomType/roomType.controller.js";
import { roomController } from "../room/room.controller.js";
import { amenityController } from "../amenity/amenity.controller.js";
import { imageController } from "../image/image.controller.js";
import { authenticate, optionalAuthenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { handleImageUpload } from "../../middlewares/upload.middleware.js";
import {
  createLodgeSchema,
  updateLodgeSchema,
  getLodgeByIdSchema,
} from "./lodge.schema.js";
import {
  createRoomTypeSchema,
  getRoomTypesByLodgeSchema,
} from "../roomType/roomType.schema.js";
import {
  createRoomSchema,
  getRoomsByLodgeSchema,
} from "../room/room.schema.js";
import { assignLodgeAmenitiesSchema } from "../amenity/amenity.schema.js";
import {
  getLodgeImagesSchema,
  uploadLodgeImagesSchema,
} from "../image/image.schema.js";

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

// Room sub-routes under Lodge context
router.get(
  "/:lodgeId/rooms",
  optionalAuthenticate,
  validateRequest(getRoomsByLodgeSchema),
  roomController.getRoomsByLodge
);

router.post(
  "/:lodgeId/rooms",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(createRoomSchema),
  roomController.createRoom
);

// Lodge Amenities sub-routes
router.get("/:lodgeId/amenities", amenityController.getLodgeAmenities);
router.put(
  "/:lodgeId/amenities",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(assignLodgeAmenitiesSchema),
  amenityController.updateLodgeAmenities
);

// Lodge Image Sub-routes
router.get(
  "/:lodgeId/images",
  validateRequest(getLodgeImagesSchema),
  imageController.getLodgeImages
);

router.post(
  "/:lodgeId/images",
  authenticate,
  authorizeRoles("ADMIN"),
  handleImageUpload,
  validateRequest(uploadLodgeImagesSchema),
  imageController.uploadLodgeImages
);

export default router;

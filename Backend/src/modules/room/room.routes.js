import { Router } from "express";
import { roomController } from "./room.controller.js";
import { amenityController } from "../amenity/amenity.controller.js";
import { imageController } from "../image/image.controller.js";
import { roomBlockController } from "../roomBlock/roomBlock.controller.js";
import { authenticate, optionalAuthenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { handleImageUpload } from "../../middlewares/upload.middleware.js";
import {
  getRoomsQuerySchema,
  getRoomByIdSchema,
  updateRoomSchema,
  updateRoomStatusSchema,
  deleteRoomSchema,
} from "./room.schema.js";
import { assignRoomAmenitiesSchema } from "../amenity/amenity.schema.js";
import {
  getRoomImagesSchema,
  uploadRoomImagesSchema,
} from "../image/image.schema.js";
import {
  getRoomBlocksSchema,
  createRoomBlockSchema,
} from "../roomBlock/roomBlock.schema.js";

const router = Router();

// Public / Optional Auth Room Discovery & Details
router.get("/", optionalAuthenticate, validateRequest(getRoomsQuerySchema), roomController.getRooms);
router.get("/:id", optionalAuthenticate, validateRequest(getRoomByIdSchema), roomController.getRoomById);

// Room Block Sub-routes (ADMIN only)
router.get(
  "/:roomId/blocks",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(getRoomBlocksSchema),
  roomBlockController.getRoomBlocks
);

router.post(
  "/:roomId/blocks",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(createRoomBlockSchema),
  roomBlockController.createRoomBlock
);

// Room Image Sub-routes
router.get(
  "/:roomId/images",
  optionalAuthenticate,
  validateRequest(getRoomImagesSchema),
  imageController.getRoomImages
);

router.post(
  "/:roomId/images",
  authenticate,
  authorizeRoles("ADMIN"),
  handleImageUpload,
  validateRequest(uploadRoomImagesSchema),
  imageController.uploadRoomImages
);

// Room Amenity Assignment Sub-routes
router.get("/:id/amenities", amenityController.getRoomAmenities);
router.put(
  "/:id/amenities",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(assignRoomAmenitiesSchema),
  amenityController.updateRoomAmenities
);

// Admin Room Management
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(updateRoomSchema),
  roomController.updateRoom
);

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(updateRoomStatusSchema),
  roomController.updateRoomStatus
);

router.delete(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(deleteRoomSchema),
  roomController.deleteRoom
);

export default router;

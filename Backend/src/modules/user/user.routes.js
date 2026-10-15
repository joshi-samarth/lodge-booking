import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import * as userController from "./user.controller.js";
import { updateProfileSchema } from "./user.schema.js";

const router = Router();

// GET /users/me — Authenticated user's profile
router.get("/me", authenticate, userController.getMe);

// PATCH /users/me — Update editable profile fields (name, phone)
router.patch("/me", authenticate, validateRequest(updateProfileSchema), userController.updateMe);

export default router;

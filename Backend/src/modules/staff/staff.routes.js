import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { staffService } from "./staff.service.js";
import {
  listStaffSchema,
  createStaffSchema,
  updateStaffSchema,
  resetStaffPasswordSchema,
  deleteStaffSchema,
} from "./staff.schema.js";

/**
 * Routes mounted at /admin — receptionist account management (ADMIN only)
 */
export const adminStaffRouter = Router();

adminStaffRouter.use("/staff", authenticate, authorizeRoles("ADMIN"));

adminStaffRouter.get(
  "/staff",
  validateRequest(listStaffSchema),
  asyncHandler(async (req, res) => {
    const staff = await staffService.listStaff({ includeInactive: req.query.includeInactive !== false });
    res.status(200).json({ success: true, data: staff });
  })
);

adminStaffRouter.post(
  "/staff",
  validateRequest(createStaffSchema),
  asyncHandler(async (req, res) => {
    const member = await staffService.createReceptionist(req.user, req.body);
    res.status(201).json({ success: true, message: "Receptionist account created.", data: member });
  })
);

adminStaffRouter.patch(
  "/staff/:id",
  validateRequest(updateStaffSchema),
  asyncHandler(async (req, res) => {
    const member = await staffService.updateReceptionist(req.user, req.params.id, req.body);
    res.status(200).json({ success: true, message: "Staff account updated.", data: member });
  })
);

adminStaffRouter.post(
  "/staff/:id/reset-password",
  validateRequest(resetStaffPasswordSchema),
  asyncHandler(async (req, res) => {
    const result = await staffService.resetReceptionistPassword(req.user, req.params.id, req.body);
    res.status(200).json({ success: true, ...result });
  })
);

adminStaffRouter.delete(
  "/staff/:id",
  validateRequest(deleteStaffSchema),
  asyncHandler(async (req, res) => {
    const result = await staffService.deleteReceptionist(req.user, req.params.id);
    res.status(200).json({ success: true, ...result });
  })
);

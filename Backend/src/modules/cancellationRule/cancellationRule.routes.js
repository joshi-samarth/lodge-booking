import { Router } from "express";
import { cancellationRuleController } from "./cancellationRule.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  updateCancellationRuleSchema,
  deleteCancellationRuleSchema,
} from "./cancellationRule.schema.js";

const router = Router();

// Admin CancellationRule Management
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(updateCancellationRuleSchema),
  cancellationRuleController.updateCancellationRule
);

router.delete(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(deleteCancellationRuleSchema),
  cancellationRuleController.deleteCancellationRule
);

export default router;

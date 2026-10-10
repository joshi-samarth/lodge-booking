import { Router } from "express";
import { reviewController } from "./review.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  createReviewSchema,
  updateReviewSchema,
  deleteReviewSchema,
  getLodgeReviewsSchema,
  getAdminReviewsSchema,
  moderateReviewSchema,
} from "./review.schema.js";

const router = Router();
export const adminReviewRouter = Router();

// Public review endpoints
router.get("/lodges/:lodgeId/reviews", validateRequest(getLodgeReviewsSchema), reviewController.getLodgeReviews);
router.get("/lodges/:lodgeId/reviews/summary", reviewController.getLodgeRatingSummary);

// Customer authenticated review endpoints
router.post("/", authenticate, validateRequest(createReviewSchema), reviewController.createReview);
router.get("/me", authenticate, reviewController.getUserReviews);
router.patch("/:id", authenticate, validateRequest(updateReviewSchema), reviewController.updateReview);
router.delete("/:id", authenticate, validateRequest(deleteReviewSchema), reviewController.deleteReview);

// Admin review moderation endpoints
adminReviewRouter.get("/reviews", authenticate, authorizeRoles("ADMIN"), validateRequest(getAdminReviewsSchema), reviewController.getAdminReviews);
adminReviewRouter.patch("/reviews/:id/moderate", authenticate, authorizeRoles("ADMIN"), validateRequest(moderateReviewSchema), reviewController.moderateReview);

export default router;

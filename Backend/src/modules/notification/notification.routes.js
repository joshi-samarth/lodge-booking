import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { notificationOutboxService } from "../../services/notificationOutbox.service.js";

const notificationAdminRouter = Router();

/**
 * GET /admin/notifications/health
 * Returns delivery health stats for notification outbox (ADMIN only)
 */
notificationAdminRouter.get(
  "/notifications/health",
  authenticate,
  authorizeRoles("ADMIN"),
  async (_req, res, next) => {
    try {
      const stats = await notificationOutboxService.getHealthStats();
      res.json({
        success: true,
        data: stats,
      });
    } catch (err) {
      next(err);
    }
  }
);

export { notificationAdminRouter };

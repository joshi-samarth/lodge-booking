import { Router } from "express";
import { analyticsController } from "./analytics.controller.js";
import { authenticate, authorizeRoles } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import {
  analyticsQuerySchema,
  analyticsTrendsQuerySchema,
  roomPerformanceQuerySchema,
  cancellationReportQuerySchema,
  refundReportQuerySchema,
  analyticsExportQuerySchema,
} from "./analytics.schema.js";

const router = Router();

/**
 * @route GET /admin/analytics/overview
 * @desc Get comprehensive admin KPI analytics overview
 * @access Private (ADMIN only)
 */
router.get(
  "/overview",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(analyticsQuerySchema),
  analyticsController.getOverview
);

/**
 * @route GET /admin/analytics/booking-status
 * @desc Get booking status conversion & breakdown
 * @access Private (ADMIN only)
 */
router.get(
  "/booking-status",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(analyticsQuerySchema),
  analyticsController.getBookingStatusBreakdown
);

/**
 * @route GET /admin/analytics/revenue-trends
 * @desc Get continuous revenue time series (captured, refunded, net)
 * @access Private (ADMIN only)
 */
router.get(
  "/revenue-trends",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(analyticsTrendsQuerySchema),
  analyticsController.getRevenueTrends
);

/**
 * @route GET /admin/analytics/booking-trends
 * @desc Get continuous booking trends (creation & state transitions)
 * @access Private (ADMIN only)
 */
router.get(
  "/booking-trends",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(analyticsTrendsQuerySchema),
  analyticsController.getBookingTrends
);

/**
 * @route GET /admin/analytics/room-performance
 * @desc Get physical room and room-type occupancy, inventory, and ADR
 * @access Private (ADMIN only)
 */
router.get(
  "/room-performance",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(roomPerformanceQuerySchema),
  analyticsController.getRoomPerformance
);

/**
 * @route GET /admin/analytics/cancellation-report
 * @desc Get cancellation trends, rate, reasons, and refund breakdown
 * @access Private (ADMIN only)
 */
router.get(
  "/cancellation-report",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(cancellationReportQuerySchema),
  analyticsController.getCancellationReport
);

/**
 * @route GET /admin/analytics/refund-report
 * @desc Get refund trends, completion events, and current status breakdown
 * @access Private (ADMIN only)
 */
router.get(
  "/refund-report",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(refundReportQuerySchema),
  analyticsController.getRefundReport
);

/**
 * @route GET /admin/analytics/export
 * @desc Export reporting datasets as RFC 4180 CSV with formula injection neutralization
 * @access Private (ADMIN only)
 */
router.get(
  "/export",
  authenticate,
  authorizeRoles("ADMIN"),
  validateRequest(analyticsExportQuerySchema),
  analyticsController.exportReport
);

export default router;

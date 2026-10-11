import { asyncHandler } from "../../utils/asyncHandler.js";
import { analyticsService } from "./analytics.service.js";

export class AnalyticsController {
  /**
   * GET /admin/analytics/overview
   * Retrieve lodge KPI metrics overview for the requested date window.
   */
  getOverview = asyncHandler(async (req, res) => {
    const result = await analyticsService.getOverview(req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /admin/analytics/booking-status
   * Retrieve booking status conversion and state transitions.
   */
  getBookingStatusBreakdown = asyncHandler(async (req, res) => {
    const result = await analyticsService.getBookingStatusBreakdown(req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /admin/analytics/revenue-trends
   * Retrieve continuous revenue time series (captured, refunded, net collected).
   */
  getRevenueTrends = asyncHandler(async (req, res) => {
    const result = await analyticsService.getRevenueTrends(req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /admin/analytics/booking-trends
   * Retrieve continuous booking creation and state transition trends.
   */
  getBookingTrends = asyncHandler(async (req, res) => {
    const result = await analyticsService.getBookingTrends(req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /admin/analytics/room-performance
   * Retrieve physical room and room-type occupancy, inventory, and ADR performance.
   */
  getRoomPerformance = asyncHandler(async (req, res) => {
    const result = await analyticsService.getRoomPerformance(req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /admin/analytics/cancellation-report
   * Retrieve cancellation trends, rate, reasons, and refund eligibility breakdown.
   */
  getCancellationReport = asyncHandler(async (req, res) => {
    const result = await analyticsService.getCancellationReport(req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /admin/analytics/refund-report
   * Retrieve refund trends, completion events, and current status breakdown.
   */
  getRefundReport = asyncHandler(async (req, res) => {
    const result = await analyticsService.getRefundReport(req.query);
    res.status(200).json({
      success: true,
      data: result,
    });
  });

  /**
   * GET /admin/analytics/export
   * Stream RFC 4180 CSV export with formula injection neutralization and UTF-8 BOM.
   */
  exportReport = asyncHandler(async (req, res) => {
    const { filename, csvContent } = await analyticsService.exportReport(req.query);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.status(200).send(csvContent);
  });
}

export const analyticsController = new AnalyticsController();

import { asyncHandler } from "../../utils/asyncHandler.js";
import { bookingService } from "./booking.service.js";
import { generateBookingConfirmationPdf } from "./booking.pdf.js";
import { logger } from "../../utils/logger.js";

export class BookingController {
  /**
   * POST /bookings — Create an atomic reservation hold (Authenticated CUSTOMER / ADMIN)
   */
  createBooking = asyncHandler(async (req, res) => {
    const idempotencyKey = req.headers["idempotency-key"] || req.headers["x-idempotency-key"];
    const result = await bookingService.createBooking(req.user, req.body, idempotencyKey);

    res.status(result.statusCode).json({
      success: true,
      message: "Reservation hold created successfully. Payment required to confirm.",
      data: result.data,
    });
  });

  /**
   * GET /bookings/me — List current customer's bookings (Authenticated CUSTOMER)
   */
  getUserBookings = asyncHandler(async (req, res) => {
    const result = await bookingService.getUserBookings(req.user.id, req.query);

    res.status(200).json({
      success: true,
      data: result.bookings,
      pagination: result.pagination,
    });
  });

  /**
   * GET /bookings/admin — List all lodge bookings for ADMIN management (Authenticated ADMIN)
   */
  getAdminBookings = asyncHandler(async (req, res) => {
    const result = await bookingService.getAdminBookings(req.query);

    res.status(200).json({
      success: true,
      data: result.bookings,
      pagination: result.pagination,
    });
  });

  /**
   * GET /bookings/:bookingId — Get booking details (Customer own booking / Admin any)
   */
  getBookingDetails = asyncHandler(async (req, res) => {
    const booking = await bookingService.getBookingDetails(req.user, req.params.bookingId);

    res.status(200).json({
      success: true,
      data: booking,
    });
  });

  /**
   * GET /bookings/:bookingId/confirmation-pdf — Download confirmed booking confirmation PDF
   * (Customer own booking / Admin any)
   */
  downloadConfirmationPdf = asyncHandler(async (req, res) => {
    const data = await bookingService.getBookingConfirmationPdfData(
      req.user,
      req.params.bookingId
    );

    const safeBookingNumber = String(data.bookingNumber || req.params.bookingId).replace(
      /[^a-zA-Z0-9_-]/g,
      ""
    );
    const filename = `Booking-${safeBookingNumber}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");

    await generateBookingConfirmationPdf(data, res);
  });


  /**
   * GET /bookings/:bookingId/cancellation-preview — Cancellation policy evaluation & preview
   */
  getCancellationPreview = asyncHandler(async (req, res) => {
    const preview = await bookingService.getCancellationPreview(req.user, req.params.bookingId);

    res.status(200).json({
      success: true,
      data: preview,
    });
  });

  /**
   * POST /bookings/:bookingId/cancel — Safely cancel booking and release inventory
   */
  cancelBooking = asyncHandler(async (req, res) => {
    const reason = req.body ? req.body.reason : undefined;
    const clientAmount = req.body
      ? req.body.amount !== undefined
        ? req.body.amount
        : req.body.refundAmount
      : undefined;
    const result = await bookingService.cancelBooking(req.user, req.params.bookingId, reason, clientAmount);

    res.status(200).json({
      success: true,
      message: "Booking cancelled successfully. Inventory released.",
      data: result,
    });
  });

  /**
   * POST /admin/bookings/:bookingId/check-in — Check in guest(s) for a confirmed booking
   */
  checkInBooking = asyncHandler(async (req, res) => {
    const roomIds = req.body ? req.body.roomIds : undefined;
    const result = await bookingService.checkInBooking(req.user, req.params.bookingId, roomIds);

    res.status(200).json({
      success: true,
      message: "Guest checked in successfully.",
      data: result,
    });
  });

  /**
   * POST /admin/bookings/:bookingId/check-out — Check out guest(s) for a booking
   */
  checkOutBooking = asyncHandler(async (req, res) => {
    const roomIds = req.body ? req.body.roomIds : undefined;
    const result = await bookingService.checkOutBooking(req.user, req.params.bookingId, roomIds);

    res.status(200).json({
      success: true,
      message: "Guest checked out successfully.",
      data: result,
    });
  });

  /**
   * POST /admin/bookings/:bookingId/no-show — Mark confirmed booking as no-show
   */
  noShowBooking = asyncHandler(async (req, res) => {
    const reason = req.body ? req.body.reason : undefined;
    const result = await bookingService.noShowBooking(req.user, req.params.bookingId, reason);

    res.status(200).json({
      success: true,
      message: "Booking marked as no-show successfully.",
      data: result,
    });
  });
}

export const bookingController = new BookingController();

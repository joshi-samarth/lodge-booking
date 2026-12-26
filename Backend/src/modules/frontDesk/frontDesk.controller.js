import { asyncHandler } from "../../utils/asyncHandler.js";
import { frontDeskService } from "./frontDesk.service.js";

export class FrontDeskController {
  /**
   * POST /front-desk/bookings — Walk-in / phone booking created by front desk staff
   */
  createWalkInBooking = asyncHandler(async (req, res) => {
    const booking = await frontDeskService.createWalkInBooking(req.user, req.body);

    res.status(201).json({
      success: true,
      message:
        booking.paymentState === "PAID"
          ? "Booking confirmed and payment recorded."
          : "Booking confirmed. Payment is due at the front desk.",
      data: booking,
    });
  });

  /**
   * POST /front-desk/bookings/:bookingId/payments — Record a cash / UPI / card / bank payment
   */
  recordDeskPayment = asyncHandler(async (req, res) => {
    const payment = await frontDeskService.recordDeskPayment(req.user, req.params.bookingId, req.body);

    res.status(201).json({
      success: true,
      message: "Payment recorded successfully.",
      data: payment,
    });
  });
}

export const frontDeskController = new FrontDeskController();

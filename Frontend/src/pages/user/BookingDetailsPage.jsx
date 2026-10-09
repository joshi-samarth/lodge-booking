import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';

export default function BookingDetailsPage() {
  const { bookingId } = useParams();
  const queryClient = useQueryClient();

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancellationReason, setCancellationReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [cancelSuccessMessage, setCancelSuccessMessage] = useState('');

  // 1. Fetch Authoritative Booking Details
  const {
    data: bookingData,
    isLoading: isBookingLoading,
    isError: isBookingError,
    error: bookingError,
  } = useQuery({
    queryKey: ['customer-booking-details', bookingId],
    queryFn: () => bookingApi.getBookingDetails(bookingId),
    enabled: Boolean(bookingId),
  });

  const booking = bookingData?.data;

  // 2. Fetch Cancellation Preview
  const {
    data: previewData,
    isLoading: isPreviewLoading,
  } = useQuery({
    queryKey: ['cancellation-preview', bookingId],
    queryFn: () => bookingApi.getCancellationPreview(bookingId),
    enabled: Boolean(bookingId && booking && (booking.status === 'CONFIRMED' || booking.status === 'PENDING')),
  });

  const cancellationPreview = previewData?.data;

  // Handle Cancellation Mutation
  const handleConfirmCancellation = async () => {
    setCancelError('');
    setIsCancelling(true);

    try {
      const res = await bookingApi.cancelBooking(bookingId, {
        reason: cancellationReason || undefined,
      });

      setCancelSuccessMessage(res.data?.message || 'Reservation cancelled successfully.');
      setShowCancelModal(false);

      // Invalidate relevant query caches
      queryClient.invalidateQueries({ queryKey: ['customer-booking-details', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['cancellation-preview', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to cancel reservation';
      setCancelError(msg);
    } finally {
      setIsCancelling(false);
    }
  };

  if (isBookingLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 space-y-6">
        <Skeleton variant="text" className="h-8 w-1/3" />
        <Skeleton variant="card" count={3} />
      </div>
    );
  }

  if (isBookingError || !booking) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <EmptyState
          icon="❓"
          title="Reservation Details Not Found"
          description={bookingError?.response?.data?.message || 'Unable to retrieve reservation details.'}
          actionLabel="Back to My Bookings"
          actionTo="/my-bookings"
        />
      </div>
    );
  }

  const isCancelled = booking.status === 'CANCELLED';
  const isConfirmed = booking.status === 'CONFIRMED';
  const isPending = booking.status === 'PENDING';
  const isCancellable = cancellationPreview?.isCancellable ?? (isPending || isConfirmed);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Breadcrumb Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#EDE6DB] pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#B78A50]">
            <Link to="/my-bookings" className="hover:underline">
              ← Back to My Bookings
            </Link>
            <span>/</span>
            <span className="text-[#717A74]">#{booking.bookingNumber}</span>
          </div>
          <h1 className="text-3xl font-extrabold text-[#252A27] tracking-tight font-serif mt-1">
            Reservation #{booking.bookingNumber}
          </h1>
          <p className="text-xs text-[#717A74]">
            Created on {new Date(booking.createdAt).toLocaleString()}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <BookingStatusBadge status={booking.status} type="booking" />
          <BookingStatusBadge status={booking.paymentState} type="payment" />
        </div>
      </div>

      {cancelSuccessMessage && <Alert type="success" message={cancelSuccessMessage} />}
      {cancelError && <Alert type="error" message={cancelError} />}

      {/* Main Details Section */}
      <div className="space-y-6">
        {/* Stay & Guest Information */}
        <Card className="p-6 space-y-4 bg-[#FAF8F4] border border-[#EDE6DB]">
          <h3 className="text-base font-bold text-[#252A27] font-serif border-b border-[#EDE6DB] pb-3">
            1. Stay &amp; Guest Overview
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 bg-white rounded-xl border border-[#EDE6DB] space-y-1">
              <p className="text-[#717A74] font-semibold uppercase text-[10px]">Check-In Date</p>
              <p className="font-bold text-[#23473D] text-sm">{booking.checkIn}</p>
            </div>
            <div className="p-3.5 bg-white rounded-xl border border-[#EDE6DB] space-y-1">
              <p className="text-[#717A74] font-semibold uppercase text-[10px]">Check-Out Date</p>
              <p className="font-bold text-[#23473D] text-sm">{booking.checkOut}</p>
            </div>
            <div className="p-3.5 bg-white rounded-xl border border-[#EDE6DB] space-y-1">
              <p className="text-[#717A74] font-semibold uppercase text-[10px]">Duration</p>
              <p className="font-bold text-[#252A27] text-sm">{booking.nights} {booking.nights === 1 ? 'Night' : 'Nights'}</p>
            </div>
          </div>

          <div className="p-4 bg-white rounded-xl border border-[#EDE6DB] space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[#EDE6DB]/60">
              <span className="text-[#717A74] font-semibold">Contact Name:</span>
              <span className="font-bold text-[#252A27]">{booking.contactName}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#EDE6DB]/60">
              <span className="text-[#717A74] font-semibold">Contact Email:</span>
              <span className="font-bold text-[#252A27]">{booking.contactEmail}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#EDE6DB]/60">
              <span className="text-[#717A74] font-semibold">Contact Phone:</span>
              <span className="font-bold text-[#252A27]">{booking.contactPhone}</span>
            </div>
            {booking.specialRequest && (
              <div className="pt-1">
                <span className="text-[#717A74] font-semibold">Special Request:</span>
                <p className="text-[#252A27] italic mt-0.5">{booking.specialRequest}</p>
              </div>
            )}
          </div>
        </Card>

        {/* Reserved Physical Rooms */}
        <Card className="p-6 space-y-4 bg-[#FAF8F4] border border-[#EDE6DB]">
          <h3 className="text-base font-bold text-[#252A27] font-serif border-b border-[#EDE6DB] pb-3">
            2. Reserved Physical Rooms ({booking.rooms?.length || 0})
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {booking.rooms?.map((room) => (
              <div
                key={room.id}
                className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-3 text-xs flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono font-bold text-[#23473D] bg-[#23473D]/10 px-2 py-0.5 rounded text-[11px]">
                      Room {room.roomNumber}
                    </span>
                    <h4 className="font-bold text-[#252A27] text-sm mt-1">{room.name}</h4>
                    <p className="text-[11px] text-[#717A74]">{room.roomType?.name || 'Standard Room'}</p>
                  </div>

                  {room.primaryImage && (
                    <img
                      src={room.primaryImage}
                      alt={room.name}
                      className="w-16 h-16 rounded-xl object-cover border border-[#EDE6DB]"
                    />
                  )}
                </div>

                <div className="pt-2 border-t border-[#EDE6DB]/60 flex items-baseline justify-between text-xs font-bold text-[#23473D]">
                  <span>Snapshot Rate:</span>
                  <span>{formatCurrency(room.pricePerNightSnapshot)} / night</span>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex items-baseline justify-between text-sm font-bold border-t border-[#EDE6DB]">
            <span className="text-[#252A27]">Total Reservation Amount:</span>
            <span className="text-2xl font-black text-[#23473D]">
              {formatCurrency(booking.totalAmount)}
            </span>
          </div>
        </Card>

        {/* Cancellation & Refund Management Section */}
        <Card className="p-6 space-y-5 bg-[#FAF8F4] border border-[#EDE6DB]">
          <div className="flex items-center justify-between border-b border-[#EDE6DB] pb-3">
            <h3 className="text-base font-bold text-[#252A27] font-serif">
              3. Cancellation Policy &amp; Refund Status
            </h3>
            {isCancelled && <Badge variant="danger">Cancelled</Badge>}
          </div>

          {isCancelled ? (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-2 text-xs text-rose-900">
              <p className="font-bold text-sm">This reservation was cancelled on {new Date(booking.cancelledAt || booking.updatedAt).toLocaleString()}</p>
              {booking.cancellationReason && (
                <p className="italic">Reason: "{booking.cancellationReason}"</p>
              )}
              <p className="text-[11px] opacity-90">
                Unpaid holds are released immediately. If a captured payment was made, refund processing is tracked automatically by our system.
              </p>
            </div>
          ) : isPreviewLoading ? (
            <Skeleton variant="card" count={1} />
          ) : (
            <div className="space-y-4">
              {cancellationPreview && (
                <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-3 text-xs">
                  <p className="font-bold text-[#23473D] text-sm">
                    {cancellationPreview.policyMessage || 'Cancellation Policy Evaluation'}
                  </p>

                  {cancellationPreview.hoursBeforeCheckIn !== null && (
                    <div className="flex justify-between border-t border-[#EDE6DB]/60 pt-2 text-[#717A74]">
                      <span>Time Remaining to Check-In:</span>
                      <span className="font-bold text-[#252A27]">
                        {formatHoursDuration(cancellationPreview.hoursBeforeCheckIn)}
                      </span>
                    </div>
                  )}

                  {isConfirmed && (
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="p-3 bg-[#FAF8F4] rounded-xl border border-[#EDE6DB]">
                        <p className="text-[#717A74] font-semibold text-[10px] uppercase">Refund Eligibility</p>
                        <p className="font-extrabold text-base text-[#23473D]">
                          {cancellationPreview.refundPercentage}% Refund
                        </p>
                      </div>

                      <div className="p-3 bg-[#FAF8F4] rounded-xl border border-[#EDE6DB]">
                        <p className="text-[#717A74] font-semibold text-[10px] uppercase">Estimated Refund</p>
                        <p className="font-extrabold text-base text-[#23473D]">
                          {formatCurrency(cancellationPreview.estimatedRefundAmount)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Action Button */}
              {isCancellable && (
                <div className="pt-2 flex justify-end">
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => setShowCancelModal(true)}
                    className="text-xs py-2.5 px-6 font-bold"
                  >
                    Cancel Reservation
                  </Button>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Cancellation Confirmation Modal */}
      <Modal
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title="Cancel This Reservation?"
      >
        <div className="space-y-4 py-2">
          <Alert
            type="warning"
            message="Cancellation cannot be undone once confirmed. Your physical room hold will be released immediately."
          />

          <div className="p-3 bg-[#FAF8F4] rounded-xl border border-[#EDE6DB] text-xs space-y-1">
            <p className="font-bold text-[#252A27]">Booking Reference: #{booking.bookingNumber}</p>
            <p className="text-[#717A74]">Stay Dates: {booking.checkIn} → {booking.checkOut}</p>
            {cancellationPreview && isConfirmed && (
              <p className="font-bold text-[#23473D] pt-1">
                Refund Estimate: {cancellationPreview.refundPercentage}% ({formatCurrency(cancellationPreview.estimatedRefundAmount)})
              </p>
            )}
          </div>

          <Textarea
            label="Reason for Cancellation (Optional)"
            placeholder="Please let us know why you are cancelling..."
            value={cancellationReason}
            onChange={(e) => setCancellationReason(e.target.value)}
          />

          <div className="pt-3 border-t border-[#EDE6DB] flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCancelModal(false)}
              disabled={isCancelling}
              className="text-xs py-2 px-4"
            >
              Keep Reservation
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirmCancellation}
              disabled={isCancelling}
              className="text-xs py-2 px-5 font-bold"
            >
              {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

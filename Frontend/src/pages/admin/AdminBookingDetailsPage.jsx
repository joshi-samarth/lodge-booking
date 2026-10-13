import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingApi } from '../../api/booking.api.js';
import { paymentApi } from '../../api/payment.api.js';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { RefreshCw, Key, DoorOpen, AlertTriangle, RotateCcw, XCircle, DollarSign, AlertCircle } from 'lucide-react';

export default function AdminBookingDetailsPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Cancellation Modal & Reason state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Refund Form state
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundReasonInput, setRefundReasonInput] = useState('');
  const [refundFeedback, setRefundFeedback] = useState(null);

  // Reconciliation feedback state
  const [reconcileFeedback, setReconcileFeedback] = useState(null);

  // Stay Operations Feedback state
  const [stayFeedback, setStayFeedback] = useState(null);

  // Stay Mutations
  const checkInMutation = useMutation({
    mutationFn: (data) => bookingApi.checkInBooking(bookingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['admin-booking-details', bookingId]);
      queryClient.invalidateQueries(['admin-bookings-list']);
      queryClient.invalidateQueries(['admin-stays']);
      setStayFeedback({ type: 'success', message: 'Guest checked in successfully.' });
    },
    onError: (err) => {
      setStayFeedback({ type: 'danger', message: err.response?.data?.message || err.message || 'Check-in failed.' });
    },
  });

  const checkOutMutation = useMutation({
    mutationFn: (data) => bookingApi.checkOutBooking(bookingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['admin-booking-details', bookingId]);
      queryClient.invalidateQueries(['admin-bookings-list']);
      queryClient.invalidateQueries(['admin-stays']);
      setStayFeedback({ type: 'success', message: 'Guest checked out successfully.' });
    },
    onError: (err) => {
      setStayFeedback({ type: 'danger', message: err.response?.data?.message || err.message || 'Check-out failed.' });
    },
  });

  const noShowMutation = useMutation({
    mutationFn: (data) => bookingApi.noShowBooking(bookingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['admin-booking-details', bookingId]);
      queryClient.invalidateQueries(['admin-bookings-list']);
      queryClient.invalidateQueries(['admin-stays']);
      setStayFeedback({ type: 'success', message: 'Booking marked as No-Show.' });
    },
    onError: (err) => {
      setStayFeedback({ type: 'danger', message: err.response?.data?.message || err.message || 'Failed to mark no-show.' });
    },
  });

  // Fetch Booking Details
  const {
    data: bookingData,
    isLoading: bookingLoading,
    isError: bookingIsError,
    error: bookingError,
    refetch: refetchBooking,
  } = useQuery({
    queryKey: ['admin-booking-details', bookingId],
    queryFn: () => bookingApi.getBookingDetails(bookingId),
    enabled: Boolean(bookingId),
  });

  // Fetch Cancellation Preview (enabled when cancellation modal opens or conditionally)
  const {
    data: previewData,
    isLoading: previewLoading,
    error: previewError,
  } = useQuery({
    queryKey: ['cancellation-preview', bookingId],
    queryFn: () => bookingApi.getCancellationPreview(bookingId),
    enabled: Boolean(bookingId) && showCancelModal,
  });

  const booking = bookingData?.data;
  const preview = previewData?.data;

  // Cancel Booking Mutation
  const cancelMutation = useMutation({
    mutationFn: (data) => bookingApi.cancelBooking(bookingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['admin-booking-details', bookingId]);
      queryClient.invalidateQueries(['admin-bookings-list']);
      queryClient.invalidateQueries(['admin-bookings-overview']);
      setShowCancelModal(false);
      setCancelReason('');
    },
  });

  // Process Refund Mutation
  const refundMutation = useMutation({
    mutationFn: (data) => paymentApi.processAdminRefund(bookingId, data),
    onSuccess: (res) => {
      queryClient.invalidateQueries(['admin-booking-details', bookingId]);
      queryClient.invalidateQueries(['admin-bookings-list']);
      setRefundFeedback({
        type: 'success',
        message: res?.message || 'Refund initiated successfully via Razorpay.',
      });
      setShowRefundModal(false);
      setRefundAmountInput('');
      setRefundReasonInput('');
    },
    onError: (err) => {
      setRefundFeedback({
        type: 'danger',
        message: err.response?.data?.message || err.message || 'Refund processing failed.',
      });
    },
  });

  // Payment Reconciliation Mutation
  const reconcileMutation = useMutation({
    mutationFn: () => paymentApi.reconcilePayments({ bookingId }),
    onSuccess: (res) => {
      queryClient.invalidateQueries(['admin-booking-details', bookingId]);
      setReconcileFeedback({
        type: 'success',
        message: res?.message || 'Payment status reconciled with Razorpay successfully.',
      });
    },
    onError: (err) => {
      setReconcileFeedback({
        type: 'danger',
        message: err.response?.data?.message || err.message || 'Reconciliation failed.',
      });
    },
  });

  if (bookingLoading) {
    return (
      <div className="space-y-6 max-w-5xl mx-auto p-4 sm:p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (bookingIsError || !booking) {
    return (
      <div className="space-y-6 max-w-5xl mx-auto p-4 sm:p-6">
        <Alert variant="danger" title="Reservation Not Found">
          {bookingError?.response?.data?.message || 'Unable to load booking details.'}
        </Alert>
        <Button variant="outline" onClick={() => navigate('/admin/bookings')}>
          &larr; Back to Reservations List
        </Button>
      </div>
    );
  }

  // Derive Payments & Refunds from booking data
  const payments = booking.payments || [];
  const successfulPayment = payments.find((p) => p.status === 'SUCCESS') || null;
  const capturedAmount = successfulPayment ? Number(successfulPayment.amount) : 0;

  // Flatten refunds from payments or direct booking refunds if available
  const existingRefunds = payments.flatMap((p) => p.refunds || []);
  const totalRefunded = existingRefunds
    .filter((r) => r.status === 'PROCESSED' || r.status === 'SUCCESS' || r.status === 'PENDING')
    .reduce((sum, r) => sum + Number(r.amount), 0);

  const maxRefundable = Math.max(0, capturedAmount - totalRefunded);

  // Handle Cancellation submission
  const handleConfirmCancel = (e) => {
    e.preventDefault();
    cancelMutation.mutate({ reason: cancelReason.trim() || undefined });
  };

  // Handle Refund submission
  const handleOpenRefundModal = () => {
    setRefundFeedback(null);
    setRefundAmountInput(maxRefundable.toString());
    setRefundReasonInput('');
    setShowRefundModal(true);
  };

  const handleConfirmRefund = (e) => {
    e.preventDefault();
    const amountNum = parseFloat(refundAmountInput);

    if (isNaN(amountNum) || amountNum <= 0) {
      setRefundFeedback({ type: 'danger', message: 'Please enter a valid positive refund amount.' });
      return;
    }

    if (amountNum > maxRefundable) {
      setRefundFeedback({
        type: 'danger',
        message: `Refund amount cannot exceed maximum refundable balance (₹${maxRefundable.toLocaleString('en-IN')}).`,
      });
      return;
    }

    refundMutation.mutate({
      amount: amountNum,
      reason: refundReasonInput.trim() || undefined,
    });
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12">
      {/* Navigation Breadcrumb & Page Header */}
      <div className="space-y-2 border-b border-sand pb-4">
        <button
          type="button"
          onClick={() => navigate('/admin/bookings')}
          className="text-xs text-muted hover:text-forest-950 font-medium flex items-center gap-1"
        >
          &larr; Back to Reservations List
        </button>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-serif text-2xl font-bold text-forest-950">
                Booking #{booking.bookingNumber}
              </h1>
              <BookingStatusBadge status={booking.status} />
              <BookingStatusBadge type="stay" status={booking.stayStatus || 'NOT_CHECKED_IN'} />
            </div>
            <p className="text-xs text-muted mt-1">
              Created on {new Date(booking.createdAt).toLocaleString('en-IN')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => refetchBooking()}
              className="text-xs py-1.5 px-3 border-sand inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh Details
            </Button>
          </div>
        </div>
      </div>

      {/* Operational Alerts / Feedback messages */}
      {stayFeedback && (
        <Alert variant={stayFeedback.type} title="Stay Operation Status">
          {stayFeedback.message}
        </Alert>
      )}

      {reconcileFeedback && (
        <Alert variant={reconcileFeedback.type} title="Payment Reconciliation">
          {reconcileFeedback.message}
        </Alert>
      )}

      {refundFeedback && (
        <Alert variant={refundFeedback.type} title="Refund Operation Status">
          {refundFeedback.message}
        </Alert>
      )}

      {booking.status === 'PENDING' && (
        <Alert variant="warning" title="Pending Reservation Hold">
          This booking is currently on an unpaid hold. Inventory is temporarily blocked. Hold expires at:{' '}
          <strong className="font-mono">
            {booking.expiresAt ? new Date(booking.expiresAt).toLocaleTimeString('en-IN') : 'N/A'}
          </strong>
        </Alert>
      )}

      {/* Section 1: Customer & Stay Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Stay Information Card */}
        <Card className="p-6 space-y-4 border-sand bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-sand/40 pb-2">
            <h2 className="font-serif font-bold text-base text-forest-950">
              Stay Details
            </h2>
            <BookingStatusBadge type="stay" status={booking.stayStatus || 'NOT_CHECKED_IN'} />
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-muted block text-[11px] font-semibold uppercase">Check-In Date</span>
              <span className="font-bold text-forest-950 text-sm">{booking.checkIn}</span>
              {booking.checkedInAt && (
                <span className="text-[10px] text-emerald-700 block font-mono">
                  Recorded: {new Date(booking.checkedInAt).toLocaleString('en-IN')}
                </span>
              )}
            </div>
            <div>
              <span className="text-muted block text-[11px] font-semibold uppercase">Check-Out Date</span>
              <span className="font-bold text-forest-950 text-sm">{booking.checkOut}</span>
              {booking.checkedOutAt && (
                <span className="text-[10px] text-muted block font-mono">
                  Recorded: {new Date(booking.checkedOutAt).toLocaleString('en-IN')}
                </span>
              )}
            </div>
            <div>
              <span className="text-muted block text-[11px] font-semibold uppercase">Duration</span>
              <span className="font-medium text-charcoal">{booking.nights} Night{booking.nights > 1 ? 's' : ''}</span>
            </div>
            <div>
              <span className="text-muted block text-[11px] font-semibold uppercase">Total Amount</span>
              <span className="font-serif font-bold text-base text-forest-950">
                ₹{booking.totalAmount?.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Recorded Stay Action Buttons */}
          <div className="pt-3 border-t border-sand/40 flex flex-wrap items-center gap-2">
            {booking.status === 'CONFIRMED' && booking.stayStatus !== 'CHECKED_IN' && booking.stayStatus !== 'CHECKED_OUT' && booking.stayStatus !== 'NO_SHOW' && (
              <Button
                type="button"
                variant="primary"
                onClick={() => checkInMutation.mutate({})}
                disabled={checkInMutation.isLoading}
                className="text-xs py-1.5 px-3 bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1.5"
              >
                <Key className="w-3.5 h-3.5" /> {checkInMutation.isLoading ? 'Checking In...' : 'Check In Guest'}
              </Button>
            )}

            {booking.stayStatus === 'CHECKED_IN' && (
              <Button
                type="button"
                variant="primary"
                onClick={() => checkOutMutation.mutate({})}
                disabled={checkOutMutation.isLoading}
                className="text-xs py-1.5 px-3 bg-forest-900 hover:bg-forest-950 text-white inline-flex items-center gap-1.5"
              >
                <DoorOpen className="w-3.5 h-3.5" /> {checkOutMutation.isLoading ? 'Checking Out...' : 'Check Out Guest'}
              </Button>
            )}

            {booking.status === 'CONFIRMED' && booking.stayStatus === 'NOT_CHECKED_IN' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => noShowMutation.mutate({ reason: 'Admin marked no-show from booking details' })}
                disabled={noShowMutation.isLoading}
                className="text-xs py-1.5 px-3 border-amber-300 text-amber-900 hover:bg-amber-50 inline-flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> {noShowMutation.isLoading ? 'Marking...' : 'Mark No-Show'}
              </Button>
            )}
          </div>

          {booking.specialRequest && (
            <div className="pt-2 border-t border-sand/40 text-xs">
              <span className="text-muted font-semibold block mb-0.5">Special Guest Request:</span>
              <p className="italic text-charcoal bg-ivory/60 p-2.5 rounded border border-sand/40">
                "{booking.specialRequest}"
              </p>
            </div>
          )}
        </Card>

        {/* Customer Information Card */}
        <Card className="p-6 space-y-4 border-sand bg-white shadow-xs">
          <h2 className="font-serif font-bold text-base text-forest-950 border-b border-sand/40 pb-2">
            Customer Contact Info
          </h2>
          <div className="space-y-3 text-xs">
            <div>
              <span className="text-muted block text-[11px] font-semibold uppercase">Guest Name</span>
              <span className="font-bold text-forest-950 text-sm">
                {booking.contactName || booking.user?.name || 'Guest'}
              </span>
            </div>
            <div>
              <span className="text-muted block text-[11px] font-semibold uppercase">Email Address</span>
              <span className="font-medium text-charcoal">
                {booking.contactEmail || booking.user?.email || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-muted block text-[11px] font-semibold uppercase">Phone Number</span>
              <span className="font-medium text-charcoal">
                {booking.contactPhone || booking.user?.phone || 'Not provided'}
              </span>
            </div>
            <div className="pt-2 border-t border-sand/40 text-[11px] text-muted">
              Registered User ID: <span className="font-mono text-forest-900">{booking.userId}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Section 2: Reserved Physical Rooms Table */}
      <Card className="p-6 space-y-4 border-sand bg-white shadow-xs">
        <h2 className="font-serif font-bold text-base text-forest-950">Physical Rooms Breakdown</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-ivory text-forest-950 font-bold uppercase text-[10px] tracking-wider border-b border-sand">
                <th className="py-2.5 px-3">Room Number</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Room Name</th>
                <th className="py-2.5 px-3">Stay Status</th>
                <th className="py-2.5 px-3 text-right">Price / Night</th>
                <th className="py-2.5 px-3 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand/50">
              {(booking.rooms || []).map((rm) => {
                const roomSubtotal = (rm.pricePerNightSnapshot || 0) * booking.nights;
                const roomStayStatus = rm.stayStatus || booking.stayStatus || 'NOT_CHECKED_IN';

                return (
                  <tr key={rm.id} className="hover:bg-ivory/40">
                    <td className="py-3 px-3 font-mono font-bold text-forest-900">
                      #{rm.roomNumber}
                    </td>
                    <td className="py-3 px-3 font-medium text-charcoal">
                      {rm.roomType?.name || 'Standard'}
                    </td>
                    <td className="py-3 px-3 text-muted">
                      {rm.name}
                    </td>
                    <td className="py-3 px-3">
                      <BookingStatusBadge type="stay" status={roomStayStatus} />
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-charcoal">
                      ₹{rm.pricePerNightSnapshot?.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-3 text-right font-serif font-bold text-forest-950">
                      ₹{roomSubtotal.toLocaleString('en-IN')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Section 3: Payment Tracking & Reconciliation Controls */}
      <Card className="p-6 space-y-6 border-sand bg-white shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-sand/40 pb-4">
          <div>
            <h2 className="font-serif font-bold text-base text-forest-950">Payment & Financial Details</h2>
            <p className="text-xs text-muted">
              Authoritative ledger records synced with Razorpay gateway.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider ${
                booking.paymentState === 'PAID'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : booking.paymentState === 'UNPAID_HOLD'
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-rose-100 text-rose-800 border border-rose-300'
              }`}
            >
              Payment State: {booking.paymentState || 'UNPAID'}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() => reconcileMutation.mutate()}
              disabled={reconcileMutation.isLoading}
              className="text-xs py-1.5 px-3 border-sand inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {reconcileMutation.isLoading ? 'Verifying...' : 'Check / Reconcile Status'}
            </Button>
          </div>
        </div>

        {/* Payment Ledger Entries */}
        {payments.length === 0 ? (
          <p className="text-xs text-muted italic">No payment transactions recorded yet.</p>
        ) : (
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Transaction History</h3>
            <div className="divide-y divide-sand/50 border border-sand/60 rounded-lg overflow-hidden">
              {payments.map((p) => (
                <div key={p.id} className="p-3.5 bg-ivory/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-forest-950">ID: {p.id}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          p.status === 'SUCCESS'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'FAILED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    {p.providerPaymentId && (
                      <p className="text-[11px] text-muted mt-0.5 font-mono">
                        Razorpay Payment ID: {p.providerPaymentId}
                      </p>
                    )}
                    {p.providerOrderId && (
                      <p className="text-[11px] text-muted font-mono">
                        Razorpay Order ID: {p.providerOrderId}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="font-serif font-bold text-sm text-forest-950">
                      ₹{Number(p.amount).toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-muted block">
                      {new Date(p.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Section 4: Cancellation Policy & Execution */}
      <Card className="p-6 space-y-4 border-sand bg-white shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-sand/40 pb-3">
          <div>
            <h2 className="font-serif font-bold text-base text-forest-950">Cancellation Management</h2>
            <p className="text-xs text-muted">Review policy eligibility or cancel eligible reservations.</p>
          </div>
          {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowCancelModal(true)}
              className="text-xs py-1.5 px-3 bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 inline-flex items-center gap-1.5"
            >
              <XCircle className="w-3.5 h-3.5" /> Cancel Reservation
            </Button>
          )}
        </div>

        {booking.status === 'CANCELLED' ? (
          <div className="bg-rose-50/60 p-4 rounded-lg border border-rose-200 text-xs space-y-1">
            <p className="font-bold text-rose-900">Reservation Cancelled</p>
            {booking.cancelledAt && (
              <p className="text-rose-700">Cancelled timestamp: {new Date(booking.cancelledAt).toLocaleString('en-IN')}</p>
            )}
            {booking.cancellationReason && (
              <p className="text-rose-800 italic">Reason: "{booking.cancellationReason}"</p>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted">
            This stay is active. Cancelling will immediately release physical room inventory back to public availability.
          </p>
        )}
      </Card>

      {/* Section 5: Admin Refund Execution & Refund History */}
      <Card className="p-6 space-y-6 border-sand bg-white shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-sand/40 pb-4">
          <div>
            <h2 className="font-serif font-bold text-base text-forest-950">Refund Eligibility & Processing</h2>
            <p className="text-xs text-muted">Initiate authorized refunds via Razorpay gateway ledger.</p>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={handleOpenRefundModal}
            disabled={maxRefundable <= 0}
            className="text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
          >
            <DollarSign className="w-3.5 h-3.5" /> Initiate Authorized Refund
          </Button>
        </div>

        {/* Financial Refund Balance Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 bg-ivory/60 rounded-lg border border-sand">
            <span className="text-muted block text-[11px] uppercase font-semibold">Captured Payment</span>
            <span className="font-serif font-bold text-base text-forest-950">
              ₹{capturedAmount.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-3.5 bg-ivory/60 rounded-lg border border-sand">
            <span className="text-muted block text-[11px] uppercase font-semibold">Total Refunded</span>
            <span className="font-serif font-bold text-base text-amber-700">
              ₹{totalRefunded.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-3.5 bg-emerald-50/60 rounded-lg border border-emerald-200">
            <span className="text-emerald-800 block text-[11px] uppercase font-semibold">Max Refundable Balance</span>
            <span className="font-serif font-bold text-base text-emerald-900">
              ₹{maxRefundable.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Refund Records Ledger Table */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Refund Records Ledger</h3>
          {existingRefunds.length === 0 ? (
            <p className="text-xs text-muted italic">No refund transactions recorded for this booking.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-ivory text-forest-950 font-bold uppercase text-[10px] tracking-wider border-b border-sand">
                    <th className="py-2.5 px-3">Refund Ref</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Reason</th>
                    <th className="py-2.5 px-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand/50">
                  {existingRefunds.map((rf) => (
                    <tr key={rf.id} className="hover:bg-ivory/30">
                      <td className="py-2.5 px-3 font-mono font-semibold text-forest-900">
                        {rf.providerRefundId || rf.id}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              rf.status === 'PROCESSED' || rf.status === 'SUCCESS'
                                ? 'bg-emerald-100 text-emerald-800'
                                : rf.status === 'FAILED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {rf.status === 'PROCESSED' || rf.status === 'SUCCESS' ? 'SUCCESS' : rf.status === 'PENDING' ? 'PENDING' : rf.status}
                          </span>
                          {rf.status === 'PENDING' && !rf.providerRefundId && (
                            <span className="text-[9px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 inline-flex items-center gap-1">
                              <AlertCircle className="w-2.5 h-2.5 text-amber-700" /> Pending Dispatch
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-serif font-bold text-forest-950">
                        ₹{Number(rf.amount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-muted max-w-[200px] truncate">
                        {rf.reason || 'N/A'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-muted">
                        {new Date(rf.createdAt).toLocaleDateString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* Cancellation Confirmation Dialog Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-charcoal/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-6 shadow-2xl border border-sand">
            <div className="space-y-2 border-b border-sand/40 pb-3">
              <h3 className="font-serif font-bold text-lg text-forest-950">Confirm Admin Cancellation</h3>
              <p className="text-xs text-muted">
                Evaluates backend policy and releases room inventory immediately.
              </p>
            </div>

            {previewLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ) : previewError ? (
              <Alert variant="danger" title="Preview Error">
                {previewError.response?.data?.message || 'Failed to calculate refund preview.'}
              </Alert>
            ) : preview ? (
              <div className="space-y-3 bg-ivory/60 p-4 rounded-xl border border-sand/80 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted font-medium">Policy Rule Match:</span>
                  <span className="font-bold text-forest-950">{preview.refundPercentage}% Refund</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted font-medium">Estimated Refund:</span>
                  <span className="font-serif font-bold text-sm text-forest-950">
                    ₹{preview.estimatedRefundAmount?.toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-[11px] text-muted italic border-t border-sand/40 pt-2">
                  {preview.policyMessage}
                </p>
              </div>
            ) : null}

            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="cancel-reason" className="block text-xs font-semibold text-forest-950">
                  Cancellation Reason (Optional)
                </label>
                <textarea
                  id="cancel-reason"
                  rows="3"
                  placeholder="Provide reason for guest or internal record..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full text-xs p-2.5 border border-sand rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-500 bg-ivory/40"
                  maxLength={500}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCancelModal(false)}
                  className="text-xs py-2 px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={cancelMutation.isLoading}
                  className="text-xs py-2 px-4 bg-rose-700 hover:bg-rose-800 text-white"
                >
                  {cancelMutation.isLoading ? 'Cancelling...' : 'Confirm Cancellation'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Refund Execution Modal */}
      {showRefundModal && (
        <div className="fixed inset-0 z-50 bg-charcoal/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-6 shadow-2xl border border-sand">
            <div className="space-y-2 border-b border-sand/40 pb-3">
              <h3 className="font-serif font-bold text-lg text-forest-950">Process Admin Refund</h3>
              <p className="text-xs text-muted">
                Execute partial or full refund through Razorpay API ledger.
              </p>
            </div>

            <form onSubmit={handleConfirmRefund} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label htmlFor="refund-amount" className="block font-semibold text-forest-950">
                  Refund Amount (₹)
                </label>
                <input
                  id="refund-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  max={maxRefundable}
                  value={refundAmountInput}
                  onChange={(e) => setRefundAmountInput(e.target.value)}
                  className="w-full p-2.5 border border-sand rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-500 font-serif font-bold text-sm bg-ivory/40"
                  required
                />
                <p className="text-[10px] text-muted">
                  Max refundable: ₹{maxRefundable.toLocaleString('en-IN')}
                </p>
              </div>

              <div className="space-y-1">
                <label htmlFor="refund-reason" className="block font-semibold text-forest-950">
                  Refund Reason (Optional)
                </label>
                <input
                  id="refund-reason"
                  type="text"
                  placeholder="e.g. Customer requested cancellation / Maintenance issue"
                  value={refundReasonInput}
                  onChange={(e) => setRefundReasonInput(e.target.value)}
                  className="w-full p-2.5 border border-sand rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-500 bg-ivory/40"
                  maxLength={500}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowRefundModal(false)}
                  className="text-xs py-2 px-4"
                >
                  Close
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={refundMutation.isLoading}
                  className="text-xs py-2 px-4"
                >
                  {refundMutation.isLoading ? 'Processing Refund...' : 'Submit Refund'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

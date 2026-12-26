import { refundLabel } from '../../utils/refundStatus.js';
import { useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingApi } from '../../api/booking.api.js';
import { paymentApi } from '../../api/payment.api.js';
import { frontDeskApi } from '../../api/frontDesk.api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { isAdmin, DESK_PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from '../../utils/roles.js';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { RefreshCw, Key, DoorOpen, AlertTriangle, RotateCcw, XCircle, DollarSign, AlertCircle, Wallet, Printer } from 'lucide-react';
import { formatDateTime, formatTime, formatDate } from '../../utils/formatDateTime.js';

export default function AdminBookingDetailsPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  // Receptionists share this page; money-out actions (refunds, reconcile) are admin-only here and on the server
  const canManageMoney = isAdmin(user);

  // Desk payment (pay-later walk-ins)
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [deskPayment, setDeskPayment] = useState({ method: 'CASH', reference: '' });
  const [paymentFeedback, setPaymentFeedback] = useState(
    location.state?.justCreated ? { type: 'success', message: 'Walk-in booking confirmed.' } : null
  );

  // Cancellation Modal & Reason state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // Refund Form state
  const [payoutReference, setPayoutReference] = useState('');
  const [extraRefund, setExtraRefund] = useState(false);
  const [extraAmount, setExtraAmount] = useState('');
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [selectedReasonPreset, setSelectedReasonPreset] = useState('Lodge maintenance issue');
  const [customReasonInput, setCustomReasonInput] = useState('');
  const [refundFeedback, setRefundFeedback] = useState(null);

  // Reconciliation feedback state
  const [reconcileFeedback, setReconcileFeedback] = useState(null);

  // Stay Operations Feedback state
  const [stayFeedback, setStayFeedback] = useState(null);

  // Stay Mutations
  const checkInMutation = useMutation({
    mutationFn: (data) => bookingApi.checkInBooking(bookingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-booking-details', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-list'] });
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
      queryClient.invalidateQueries({ queryKey: ['admin-booking-details', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-list'] });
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
      queryClient.invalidateQueries({ queryKey: ['admin-booking-details', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-list'] });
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
      queryClient.invalidateQueries({ queryKey: ['admin-booking-details', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-list'] });
      queryClient.invalidateQueries(['admin-bookings-overview']);
      setShowCancelModal(false);
      setCancelReason('');
    },
  });

  // Process Refund Mutation
  const refundMutation = useMutation({
    mutationFn: (data) => paymentApi.processAdminRefund(bookingId, data),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-booking-details', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-list'] });
      setRefundFeedback({
        type: 'success',
        message:
          res?.message ||
          (res?.data?.settlement === 'MANUAL'
            ? 'Refund recorded as paid back to the guest.'
            : 'Refund initiated successfully via Razorpay.'),
      });
      setShowRefundModal(false);
      setSelectedReasonPreset('Lodge maintenance issue');
      setCustomReasonInput('');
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
    mutationFn: () => paymentApi.reconcilePayments({ bookingId, lookupOnly: true }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-booking-details', bookingId] });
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

  const deskPaymentMutation = useMutation({
    mutationFn: (data) => frontDeskApi.recordDeskPayment(bookingId, data),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-booking-details', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-list'] });
      queryClient.invalidateQueries(['front-desk']);
      setShowPaymentModal(false);
      setDeskPayment({ method: 'CASH', reference: '' });
      setPaymentFeedback({ type: 'success', message: res?.message || 'Payment recorded.' });
    },
  });

  const [pdfError, setPdfError] = useState(null);
  const handlePrint = async () => {
    setPdfError(null);
    try {
      await bookingApi.downloadConfirmationPdf(bookingId, booking?.bookingNumber);
    } catch (err) {
      setPdfError(err.response?.data?.message || 'Could not download the confirmation.');
    }
  };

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
  const completedRefundsTotal = existingRefunds
    .filter((r) => r.status === 'PROCESSED' || r.status === 'SUCCESS')
    .reduce((sum, r) => sum + Number(r.amount), 0);
  const unfulfilledPendingRefund = existingRefunds.find(
    (r) => r.status === 'PENDING' && !r.providerRefundId
  );
  const needsApproval = booking.refundStatus === 'AWAITING_APPROVAL';
  const retryDispatch = successfulPayment?.method === 'RAZORPAY' && unfulfilledPendingRefund && !needsApproval;
  const maxRefundable = extraRefund && showRefundModal
    ? Number(extraAmount || 0)
    : Number(booking.refundableAmount || 0);
  const totalRefunded = completedRefundsTotal;
  const isWalkIn = booking.source === 'WALK_IN';
  const isOfflinePayment = Boolean(successfulPayment && successfulPayment.method !== 'RAZORPAY');
  const needsDeskPayment = booking.paymentState === 'PAY_AT_DESK';

  // Handle Cancellation submission
  const handleConfirmCancel = (e) => {
    e.preventDefault();
    cancelMutation.mutate({ reason: cancelReason.trim() || undefined });
  };

  // Handle Refund submission
  const handleOpenRefundModal = (additional = false) => {
    setExtraRefund(additional === true);
    setExtraAmount('');
    setPayoutReference('');
    setRefundFeedback(null);
    setSelectedReasonPreset('Other');
    setCustomReasonInput('');
    setShowRefundModal(true);
  };

  const handleConfirmRefund = (e) => {
    e.preventDefault();
    if (maxRefundable <= 0) {
      setRefundFeedback({
        type: 'danger',
        message: 'No remaining eligible balance to refund for this booking.',
      });
      return;
    }

    const finalReason =
      selectedReasonPreset === 'Other'
        ? (customReasonInput.trim() || 'Admin refund')
        : selectedReasonPreset;

    if ((isOfflinePayment && !payoutReference.trim()) || (extraRefund && !customReasonInput.trim())) {
      setRefundFeedback({ type: 'danger', message: 'Enter the transaction reference and any required reason.' });
      return;
    }
    if (extraRefund && maxRefundable > booking.additionalRefundLimit) return;
    refundMutation.mutate({
      amount: maxRefundable,
      ...(isOfflinePayment && { payoutReference: payoutReference.trim() }),
      ...(extraRefund && { discretionary: true }),
      reason: finalReason,
    });
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12">
      {/* Navigation Breadcrumb & Page Header */}
      <div className="space-y-2 border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
        <button
          type="button"
          onClick={() => navigate('/admin/bookings')}
          className="text-xs text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] font-medium flex items-center gap-1"
        >
          &larr; Back to Reservations List
        </button>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Booking #{booking.bookingNumber}
              </h1>
              <BookingStatusBadge status={booking.status} />
              <BookingStatusBadge type="stay" status={booking.stayStatus || 'NOT_CHECKED_IN'} />
              {isWalkIn && (
                <span className="rounded bg-[#B77952]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B77952] dark:text-[#D79B72]">
                  Walk-in
                </span>
              )}
            </div>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
              Created on {formatDateTime(booking.createdAt)}
              {isWalkIn && booking.createdByName ? ` at the front desk by ${booking.createdByName}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {booking.status === 'CONFIRMED' && (
              <Button
                type="button"
                variant="outline"
                onClick={handlePrint}
                className="text-xs py-1.5 px-3 border-[#DCD7CF] dark:border-[#40515A] inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Confirmation PDF
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => refetchBooking()}
              className="text-xs py-1.5 px-3 border-[#DCD7CF] dark:border-[#40515A] inline-flex items-center gap-1.5"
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

      {pdfError && (
        <Alert variant="danger" title="Confirmation PDF">
          {pdfError}
        </Alert>
      )}

      {paymentFeedback && (
        <Alert variant={paymentFeedback.type} title="Front Desk" onClose={() => setPaymentFeedback(null)}>
          {paymentFeedback.message}
        </Alert>
      )}

      {needsDeskPayment && (
        <Alert variant="warning" title="Payment due at the front desk">
          This walk-in booking has not been paid yet (₹{booking.totalAmount?.toLocaleString('en-IN')}). Record the payment before the guest checks out.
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
            {formatTime(booking.expiresAt)}
          </strong>
        </Alert>
      )}

      {/* Section 1: Customer & Stay Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Stay Information Card */}
        <Card className="p-6 space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
          <div className="flex items-center justify-between border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-2">
            <h2 className="font-serif font-bold text-base text-[#1F3442] dark:text-[#F7F5F0]">
              Stay Details
            </h2>
            <BookingStatusBadge type="stay" status={booking.stayStatus || 'NOT_CHECKED_IN'} />
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] font-semibold uppercase">Check-In Date</span>
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{booking.checkIn}</span>
              {booking.checkedInAt && (
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block font-mono">
                  Recorded: {formatDateTime(booking.checkedInAt)}
                </span>
              )}
            </div>
            <div>
              <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] font-semibold uppercase">Check-Out Date</span>
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{booking.checkOut}</span>
              {booking.checkedOutAt && (
                <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] block font-mono">
                  Recorded: {formatDateTime(booking.checkedOutAt)}
                </span>
              )}
            </div>
            <div>
              <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] font-semibold uppercase">Duration</span>
              <span className="font-medium text-[#1F3442] dark:text-[#F7F5F0]">{booking.nights} Night{booking.nights > 1 ? 's' : ''}</span>
            </div>
            {booking.guestCount > 0 && (
              <div>
                <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] font-semibold uppercase">Guests</span>
                <span className="font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                  {booking.guestCount} {booking.guestCount === 1 ? 'guest' : 'guests'}
                </span>
              </div>
            )}
            <div>
              <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] font-semibold uppercase">Total Amount</span>
              <span className="font-serif font-bold text-base text-[#1F3442] dark:text-[#F7F5F0]">
                ₹{booking.totalAmount?.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Recorded Stay Action Buttons */}
          <div className="pt-3 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60 flex flex-wrap items-center gap-2">
            {booking.status === 'CONFIRMED' && booking.stayStatus !== 'CHECKED_IN' && booking.stayStatus !== 'CHECKED_OUT' && booking.stayStatus !== 'NO_SHOW' && (
              <Button
                type="button"
                variant="primary"
                onClick={() => checkInMutation.mutate({})}
                disabled={checkInMutation.isPending}
                className="text-xs py-1.5 px-3 bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1.5"
              >
                <Key className="w-3.5 h-3.5" /> {checkInMutation.isPending ? 'Checking In...' : 'Check In Guest'}
              </Button>
            )}

            {booking.stayStatus === 'CHECKED_IN' && (
              <Button
                type="button"
                variant="primary"
                onClick={() => checkOutMutation.mutate({})}
                disabled={checkOutMutation.isPending}
                className="text-xs py-1.5 px-3 bg-[#1F3442] hover:bg-[#1F3442]/90 dark:bg-[#B77952] dark:hover:bg-[#B77952]/90 dark:text-[#101A20] text-white inline-flex items-center gap-1.5"
              >
                <DoorOpen className="w-3.5 h-3.5" /> {checkOutMutation.isPending ? 'Checking Out...' : 'Check Out Guest'}
              </Button>
            )}

            {booking.status === 'CONFIRMED' && booking.stayStatus === 'NOT_CHECKED_IN' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => noShowMutation.mutate({ reason: `${canManageMoney ? 'Admin' : 'Front desk'} marked no-show from booking details` })}
                disabled={noShowMutation.isPending}
                className="text-xs py-1.5 px-3 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 inline-flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> {noShowMutation.isPending ? 'Marking...' : 'Mark No-Show'}
              </Button>
            )}
          </div>

          {booking.specialRequest && (
            <div className="pt-2 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60 text-xs">
              <span className="text-[#38444B] dark:text-[#CDD5D8] font-semibold block mb-0.5">Special Guest Request:</span>
              <p className="italic text-[#1F3442] dark:text-[#F7F5F0] bg-[#F0EBE4]/60 dark:bg-[#243640]/60 p-2.5 rounded border border-[#DCD7CF]/60 dark:border-[#40515A]/60">
                "{booking.specialRequest}"
              </p>
            </div>
          )}
        </Card>

        {/* Customer Information Card */}
        <Card className="p-6 space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
          <h2 className="font-serif font-bold text-base text-[#1F3442] dark:text-[#F7F5F0] border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-2">
            Customer Contact Info
          </h2>
          <div className="space-y-3 text-xs">
            <div>
              <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] font-semibold uppercase">Guest Name</span>
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
                {booking.contactName || booking.user?.name || 'Guest'}
              </span>
            </div>
            <div>
              <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] font-semibold uppercase">Email Address</span>
              <span className="font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                {booking.contactEmail || booking.user?.email || 'N/A'}
              </span>
            </div>
            <div>
              <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] font-semibold uppercase">Phone Number</span>
              <span className="font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                {booking.contactPhone || booking.user?.phone || 'Not provided'}
              </span>
            </div>
            <div className="pt-2 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60 text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
              Registered User ID: <span className="font-mono text-[#1F3442] dark:text-[#F7F5F0]">{booking.userId}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Section 2: Reserved Physical Rooms Table */}
      <Card className="p-6 space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
        <h2 className="font-serif font-bold text-base text-[#1F3442] dark:text-[#F7F5F0]">Physical Rooms Breakdown</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0] font-bold uppercase text-[10px] tracking-wider border-b border-[#DCD7CF] dark:border-[#40515A]">
                <th className="py-2.5 px-3">Room Number</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Room Name</th>
                <th className="py-2.5 px-3">Stay Status</th>
                <th className="py-2.5 px-3 text-right">Price / Night</th>
                <th className="py-2.5 px-3 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
              {(booking.rooms || []).map((rm) => {
                const roomSubtotal = (rm.pricePerNightSnapshot || 0) * booking.nights;
                const roomStayStatus = rm.stayStatus || booking.stayStatus || 'NOT_CHECKED_IN';

                return (
                  <tr key={rm.id} className="hover:bg-[#F0EBE4]/40 dark:hover:bg-[#243640]/40">
                    <td className="py-3 px-3 font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                      #{rm.roomNumber}
                    </td>
                    <td className="py-3 px-3 font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                      {rm.roomType?.name || 'Standard'}
                    </td>
                    <td className="py-3 px-3 text-[#38444B] dark:text-[#CDD5D8]">
                      {rm.name}
                    </td>
                    <td className="py-3 px-3">
                      <BookingStatusBadge type="stay" status={roomStayStatus} />
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                      ₹{rm.pricePerNightSnapshot?.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-3 text-right font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">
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
      <Card className="p-6 space-y-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-4">
          <div>
            <h2 className="font-serif font-bold text-base text-[#1F3442] dark:text-[#F7F5F0]">Payment & Financial Details</h2>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
              {isWalkIn
                ? 'Front-desk booking: payments are taken at the desk (cash, UPI, card or bank transfer).'
                : 'Payment and transaction records synced with payment provider.'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider ${
                booking.paymentState === 'PAID'
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                  : booking.paymentState === 'UNPAID_HOLD' || booking.paymentState === 'PAY_AT_DESK'
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                  : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700'
              }`}
            >
              Payment State: {booking.paymentState || 'UNPAID'}
            </span>
            {needsDeskPayment && (
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  deskPaymentMutation.reset();
                  setShowPaymentModal(true);
                }}
                className="text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
              >
                <Wallet className="w-3.5 h-3.5" /> Record Payment
              </Button>
            )}
            {canManageMoney && !isWalkIn && (
              <Button
                type="button"
                variant="outline"
                onClick={() => reconcileMutation.mutate()}
                disabled={reconcileMutation.isPending}
                className="text-xs py-1.5 px-3 border-[#DCD7CF] dark:border-[#40515A] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {reconcileMutation.isPending ? 'Verifying...' : 'Check payment status'}
              </Button>
            )}
          </div>
        </div>

        {/* Payment Ledger Entries */}
        {payments.length === 0 ? (
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] italic">No payment transactions recorded yet.</p>
        ) : (
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Transaction History</h3>
            <div className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50 border border-[#DCD7CF]/60 dark:border-[#40515A]/60 rounded-lg overflow-hidden">
              {payments.map((p) => (
                <div key={p.id} className="p-3.5 bg-[#F0EBE4]/30 dark:bg-[#243640]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">ID: {p.id}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          p.status === 'SUCCESS'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : p.status === 'FAILED'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-[#1F3442] dark:text-[#F7F5F0] mt-0.5">
                      {PAYMENT_METHOD_LABELS[p.method] || p.method}
                      {p.referenceNumber ? ` · Ref ${p.referenceNumber}` : ''}
                      {p.collectedByName ? ` · collected by ${p.collectedByName}` : ''}
                    </p>
                    {p.providerPaymentId && (
                      <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-0.5 font-mono">
                        Razorpay Payment ID: {p.providerPaymentId}
                      </p>
                    )}
                    {p.providerOrderId && (
                      <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] font-mono">
                        Razorpay Order ID: {p.providerOrderId}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="font-serif font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                      ₹{Number(p.amount).toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] block">
                      {formatDateTime(p.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Section 4: Cancellation Policy & Execution */}
      {(() => {
        const cancellationSnapshot = (typeof booking.cancellationPolicySnapshot === 'object' && booking.cancellationPolicySnapshot !== null)
          ? booking.cancellationPolicySnapshot
          : {};
        const isCancelled = booking.status === 'CANCELLED';
        const isCompleted = booking.status === 'COMPLETED' || booking.stayStatus === 'CHECKED_OUT';
        const isCheckedIn = booking.stayStatus === 'CHECKED_IN';
        // Receptionists may only cancel front-desk bookings (the server enforces this too)
        const canCancelReservation = !isCancelled && !isCompleted && !isCheckedIn && (canManageMoney || isWalkIn);
        const cancellationActor = cancellationSnapshot.cancellationActor || (booking.cancellationReason?.toLowerCase().includes('admin') ? 'ADMIN' : 'CUSTOMER');
        const isAdminCancellation = cancellationActor === 'ADMIN';

        return (
          <Card className="p-6 space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-3">
              <div>
                <h2 className="font-serif font-bold text-base text-[#1F3442] dark:text-[#F7F5F0]">Cancellation Management</h2>
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">Review policy eligibility, cancellation origin, and inventory release.</p>
              </div>
              {canCancelReservation && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowCancelModal(true)}
                  className="text-xs py-1.5 px-3 bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/60 inline-flex items-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" /> Cancel Reservation
                </Button>
              )}
              {isCheckedIn && (
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-md border border-amber-200 dark:border-amber-800">
                  Guest is checked in. Ordinary cancellation unavailable.
                </span>
              )}
              {isCompleted && !isCancelled && (
                <span className="text-xs font-medium text-[#38444B] dark:text-[#CDD5D8] bg-[#F0EBE4] dark:bg-[#243640] px-2.5 py-1 rounded-md">
                  Stay completed. Ordinary cancellation unavailable.
                </span>
              )}
            </div>

            {isCancelled ? (
              <div className="bg-[#F7F5F0]/80 dark:bg-[#243640]/80 p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCD7CF]/50 dark:border-[#40515A]/50 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-rose-700 dark:text-rose-400 text-sm">Reservation Cancelled</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                        isAdminCancellation
                          ? 'bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20]'
                          : 'bg-[#B77952]/20 text-[#B77952] dark:bg-[#B77952]/30 dark:text-[#F7F5F0]'
                      }`}
                    >
                      Cancelled by {cancellationActor}
                    </span>
                  </div>
                  {booking.cancelledAt && (
                    <span className="text-[#38444B] dark:text-[#CDD5D8] text-[11px]">
                      {formatDateTime(booking.cancelledAt)}
                    </span>
                  )}
                </div>

                {!isAdminCancellation ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A]">
                      <span className="text-[10px] uppercase font-bold text-[#38444B] dark:text-[#CDD5D8] block">Policy Applied</span>
                      <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                        {cancellationSnapshot.refundPercentage !== undefined ? `${cancellationSnapshot.refundPercentage}% Refund Rule` : 'Customer Policy Snapshot'}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A]">
                      <span className="text-[10px] uppercase font-bold text-[#38444B] dark:text-[#CDD5D8] block">Calculated Refund</span>
                      <span className="font-serif font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                        ₹{Number(cancellationSnapshot.refundAmount ?? 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A]">
                      <span className="text-[10px] uppercase font-bold text-[#38444B] dark:text-[#CDD5D8] block">Refund status</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {refundLabel(booking.refundStatus)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A]">
                      <span className="text-[10px] uppercase font-bold text-[#38444B] dark:text-[#CDD5D8] block">Entitlement</span>
                      <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">100% Full Refund</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A]">
                      <span className="text-[10px] uppercase font-bold text-[#38444B] dark:text-[#CDD5D8] block">Eligible Captured Total</span>
                      <span className="font-serif font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                        ₹{capturedAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A]">
                      <span className="text-[10px] uppercase font-bold text-[#38444B] dark:text-[#CDD5D8] block">Admin Action Status</span>
                      <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                        {refundLabel(booking.refundStatus)}
                      </span>
                    </div>
                  </div>
                )}

                {booking.cancellationReason && (
                  <p className="text-[#38444B] dark:text-[#CDD5D8] italic border-t border-[#DCD7CF]/50 dark:border-[#40515A]/50 pt-2">
                    Reason: "{booking.cancellationReason}"
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                This stay is active. Cancelling will immediately release physical room inventory back to public availability.
                {!canManageMoney && !isWalkIn && ' Online bookings can only be cancelled by the guest or an administrator.'}
              </p>
            )}
          </Card>
        );
      })()}

      {!canManageMoney && booking.refundStatus === 'AWAITING_PAYOUT' && (
        <Alert variant="warning">Awaiting manual payout. Ask an administrator to repay the guest and record the receipt.</Alert>
      )}
            {/* Section 5: Admin Refund Execution & Refund History */}
      <Card className="p-6 space-y-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-4">
          <div>
            <h2 className="font-serif font-bold text-base text-[#1F3442] dark:text-[#F7F5F0]">Refund Eligibility &amp; Processing</h2>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
              {!canManageMoney
                ? 'Refunds are handled by an administrator. This record is read-only for front desk staff.'
                : isOfflinePayment
                ? `This booking was paid by ${(PAYMENT_METHOD_LABELS[successfulPayment.method] || '').toLowerCase()} at the desk. Hand the money back to the guest, then mark the refund as paid here.`
                : 'Submit approved refunds to the original Razorpay payment method.'}
            </p>
          </div>
          {(() => {
            const isCompleted = booking.status === 'COMPLETED' || booking.stayStatus === 'CHECKED_OUT';
            const isCheckedIn = booking.stayStatus === 'CHECKED_IN';
            const canRefund = Boolean(
              unfulfilledPendingRefund ||
              (!isCheckedIn && !isCompleted && maxRefundable > 0)
            );

            if (canRefund && canManageMoney) {
              return (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => handleOpenRefundModal()}
                  disabled={maxRefundable <= 0 || refundMutation.isPending}
                  className="text-xs py-2 px-4 bg-[#1F3442] hover:bg-[#16252F] text-white dark:bg-[#B77952] dark:hover:bg-[#A36843] dark:text-[#101A20] inline-flex items-center gap-1.5 font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <DollarSign className="w-3.5 h-3.5" /> {isOfflinePayment ? 'Record manual payout' : needsApproval ? 'Approve and submit refund' : retryDispatch ? 'Retry existing refund' : 'Submit refund'}
                </Button>
              );
            }
            if (canRefund && !canManageMoney) {
              return (
                <span className="text-xs text-amber-800 dark:text-amber-300 italic bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800">
                  {refundLabel(booking.refundStatus)}
                </span>
              );
            }

            return (
              <span className="text-xs text-[#38444B] dark:text-[#CDD5D8] italic bg-[#F7F5F0] dark:bg-[#243640] px-3 py-1.5 rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
                {isCheckedIn
                  ? 'Ordinary cancellation refund is unavailable for checked-in stays.'
                  : isCompleted
                  ? 'Stay completed. Ordinary cancellation refund unavailable.'
                  : refundLabel(booking.refundStatus)}
              </span>
            );
          })()}
        </div>

        {/* Feedback Alert if present */}
        {canManageMoney && !showRefundModal && booking.additionalRefundLimit > 0 && booking.stayStatus !== 'CHECKED_IN' && booking.stayStatus !== 'CHECKED_OUT' && (
          <button type="button" className="text-sm underline" onClick={() => handleOpenRefundModal(true)}>
            Issue an additional discretionary refund
          </button>
        )}
        {refundFeedback && (
          <Alert variant={refundFeedback.type}>
            {refundFeedback.message}
          </Alert>
        )}

        {/* Unfulfilled pending refund alert if present */}
        {unfulfilledPendingRefund && !retryDispatch && canManageMoney && !showRefundModal && (
          <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                <strong>Action Required:</strong> An eligible refund of ₹{maxRefundable.toLocaleString('en-IN')} is awaiting {isOfflinePayment ? 'settlement at the desk' : 'explicit admin initiation'}.
              </span>
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={() => handleOpenRefundModal()}
              className="text-xs py-1 px-3 shrink-0 bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20]"
            >
              {isOfflinePayment ? 'Record payout' : 'Review refund'}
            </Button>
          </div>
        )}

        {/* Financial Refund Balance Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 bg-[#F7F5F0]/60 dark:bg-[#243640]/60 rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
            <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] uppercase font-semibold">Captured Payment</span>
            <span className="font-serif font-bold text-base text-[#1F3442] dark:text-[#F7F5F0]">
              ₹{capturedAmount.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-3.5 bg-[#F7F5F0]/60 dark:bg-[#243640]/60 rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
            <span className="text-[#38444B] dark:text-[#CDD5D8] block text-[11px] uppercase font-semibold">Total Refunded</span>
            <span className="font-serif font-bold text-base text-amber-700 dark:text-amber-400">
              ₹{totalRefunded.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/60">
            <span className="text-emerald-800 dark:text-emerald-300 block text-[11px] uppercase font-semibold">Remaining Eligible Balance</span>
            <span className="font-serif font-bold text-base text-emerald-900 dark:text-emerald-200">
              ₹{maxRefundable.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Refund Records Ledger Table */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Refund Records Ledger</h3>
          {existingRefunds.length === 0 ? (
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] italic">No refund transactions recorded for this booking.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F7F5F0] dark:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0] font-bold uppercase text-[10px] tracking-wider border-b border-[#DCD7CF] dark:border-[#40515A]">
                    <th className="py-2.5 px-3">Refund Ref</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Reason</th>
                    <th className="py-2.5 px-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50 bg-white dark:bg-[#1B2A32]">
                  {existingRefunds.map((rf) => (
                    <tr key={rf.id} className="hover:bg-[#F7F5F0]/40 dark:hover:bg-[#243640]/40 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                        {rf.providerRefundId || rf.id}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              rf.status === 'PROCESSED' || rf.status === 'SUCCESS'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : rf.status === 'FAILED'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {rf.status === 'PROCESSED' || rf.status === 'SUCCESS' ? 'SUCCESS' : rf.status === 'PENDING' ? 'PENDING' : rf.status}
                          </span>
                          {rf.status === 'PENDING' && !rf.providerRefundId && (
                            <span className="text-[9px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1">
                              <AlertCircle className="w-2.5 h-2.5" /> {isOfflinePayment ? 'Awaiting manual payout' : rf.approvedAt ? 'Approved' : booking.refundStatus === 'AWAITING_APPROVAL' ? 'Awaiting approval' : 'Processing'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                        ₹{Number(rf.amount).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-[#38444B] dark:text-[#CDD5D8] max-w-[200px] truncate">
                        {rf.reason || 'N/A'}{rf.payoutReference && <div className="whitespace-normal break-words">Receipt: {rf.payoutReference}<br />{rf.processedByName} · {formatDateTime(rf.completedAt)}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#38444B] dark:text-[#CDD5D8]">
                        {formatDate(rf.createdAt)}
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
        <div
          className="fixed inset-0 z-50 bg-black/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-dialog-title"
        >
          <div className="bg-white dark:bg-[#1B2A32] rounded-2xl max-w-md w-full p-6 space-y-6 shadow-2xl border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] transition-colors">
            <div className="space-y-1.5 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-3">
              <h3 id="cancel-dialog-title" className="font-serif font-bold text-lg text-[#1F3442] dark:text-[#F7F5F0]">
                {canManageMoney ? 'Confirm Admin Cancellation' : 'Cancel Walk-in Booking'}
              </h3>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                {canManageMoney
                  ? 'Cancelling releases room inventory immediately. Admin cancellations entitle 100% full refund of eligible captured payments.'
                  : "Cancelling releases the rooms immediately. Any refund follows the lodge's cancellation policy and is paid out by an administrator."}
              </p>
            </div>

            {previewLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ) : previewError ? (
              <Alert variant="danger" title="Preview Calculation Notice">
                {previewError.response?.data?.message || 'Failed to calculate refund preview.'}
              </Alert>
            ) : preview ? (
              <div className="space-y-2.5 bg-[#F7F5F0]/80 dark:bg-[#243640]/80 p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-xs">
                {!preview.isCancellable && preview.reason && (
                  <p className="font-semibold text-rose-700 dark:text-rose-400">{preview.reason}</p>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[#38444B] dark:text-[#CDD5D8] font-medium">Refund Entitlement:</span>
                  <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                    {canManageMoney ? '100% Full Refund' : `${preview.refundPercentage ?? 0}% (lodge policy)`}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#38444B] dark:text-[#CDD5D8] font-medium">Eligible Refund Amount:</span>
                  <span className="font-serif font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                    ₹{preview.estimatedRefundAmount?.toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] italic border-t border-[#DCD7CF]/50 dark:border-[#40515A]/50 pt-2">
                  {canManageMoney
                    ? 'Admin cancellations bypass customer policy cutoffs. The full refund can be initiated explicitly from the admin portal after cancellation.'
                    : preview.policyMessage}
                </p>
              </div>
            ) : null}

            {cancelMutation.isError && (
              <Alert variant="danger">
                {cancelMutation.error?.response?.data?.message || 'Cancellation failed.'}
              </Alert>
            )}

            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="cancel-reason" className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  Cancellation Reason (Required for audit)
                </label>
                <textarea
                  id="cancel-reason"
                  rows="3"
                  placeholder="Specify operational reason (e.g. Lodge maintenance, Room unavailable, Property request)..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full text-xs p-2.5 border border-[#DCD7CF] dark:border-[#40515A] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B77952] bg-white dark:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0] placeholder-[#8C9BA5]"
                  maxLength={500}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCancelModal(false)}
                  className="text-xs py-2 px-4 border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F7F5F0] dark:hover:bg-[#243640]"
                >
                  Keep Reservation
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={cancelMutation.isPending || (preview && preview.isCancellable === false)}
                  className="text-xs py-2 px-4 bg-rose-700 hover:bg-rose-800 text-white font-semibold"
                >
                  {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancellation'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Desk Payment Modal (pay-later walk-ins) */}
      {showPaymentModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="desk-payment-title"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              deskPaymentMutation.mutate({
                method: deskPayment.method,
                amount: booking.totalAmount,
                referenceNumber: deskPayment.reference.trim() || null,
              });
            }}
            className="bg-white dark:bg-[#1B2A32] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] text-xs"
          >
            <div className="space-y-1.5 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-3">
              <h3 id="desk-payment-title" className="font-serif font-bold text-lg">Record Desk Payment</h3>
              <p className="text-[#38444B] dark:text-[#CDD5D8]">
                Collect the full amount of{' '}
                <strong className="text-[#1F3442] dark:text-[#F7F5F0]">₹{booking.totalAmount?.toLocaleString('en-IN')}</strong> from{' '}
                {booking.contactName || 'the guest'}, then record it here.
              </p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="desk-payment-method" className="block font-semibold">Payment method</label>
              <select
                id="desk-payment-method"
                value={deskPayment.method}
                onChange={(e) => setDeskPayment((d) => ({ ...d, method: e.target.value }))}
                className="w-full p-2.5 border border-[#DCD7CF] dark:border-[#40515A] rounded-lg bg-white dark:bg-[#243640]"
              >
                {DESK_PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            {deskPayment.method !== 'CASH' && (
              <div className="space-y-1.5">
                <label htmlFor="desk-payment-ref" className="block font-semibold">Transaction / reference no.</label>
                <input
                  id="desk-payment-ref"
                  type="text"
                  value={deskPayment.reference}
                  onChange={(e) => setDeskPayment((d) => ({ ...d, reference: e.target.value }))}
                  maxLength={100}
                  required
                  className="w-full p-2.5 border border-[#DCD7CF] dark:border-[#40515A] rounded-lg bg-white dark:bg-[#243640]"
                />
              </div>
            )}
            {deskPaymentMutation.isError && (
              <Alert variant="danger">
                {deskPaymentMutation.error?.response?.data?.errors?.map((e) => e.message).join(' · ') ||
                  deskPaymentMutation.error?.response?.data?.message ||
                  'Could not record the payment.'}
              </Alert>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowPaymentModal(false)}>
                Close
              </Button>
              <Button type="submit" variant="primary" isLoading={deskPaymentMutation.isPending}>
                Record ₹{booking.totalAmount?.toLocaleString('en-IN')}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Refund Execution Modal (Phase A & D3 Fix: High Contrast & Read-Only Monetary Summary) */}
      {showRefundModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="refund-dialog-title"
        >
          <div className="bg-white dark:bg-[#1B2A32] rounded-2xl max-w-md w-full p-6 space-y-6 shadow-2xl border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] transition-colors">
            {/* Modal Heading & Description with full contrast */}
            <div className="space-y-1.5 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-3">
              <h3 id="refund-dialog-title" className="font-serif font-bold text-lg text-[#1F3442] dark:text-[#F7F5F0]">
                {extraRefund ? 'Additional discretionary refund' : isOfflinePayment ? 'Record refund paid to guest' : 'Process admin refund'}
              </h3>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                {extraRefund ? 'This payment exceeds the policy entitlement. Record the reason for this exception.' : 'Verify the outstanding amount before confirming.'}
              </p>
            </div>

            {/* Read-Only Monetary Summary (Phase D3) */}
            <div className="space-y-2.5 bg-[#F7F5F0]/80 dark:bg-[#243640]/80 p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#38444B] dark:text-[#CDD5D8] font-medium">Booking Reference:</span>
                <span className="font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">#{booking.bookingNumber}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#38444B] dark:text-[#CDD5D8] font-medium">Guest Name:</span>
                <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  {booking.contactName || booking.user?.name || 'Guest'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#38444B] dark:text-[#CDD5D8] font-medium">Captured Payment:</span>
                <span className="font-serif font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  ₹{capturedAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#38444B] dark:text-[#CDD5D8] font-medium">Previously Refunded:</span>
                <span className="font-serif font-semibold text-amber-700 dark:text-amber-400">
                  ₹{totalRefunded.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60 pt-2">
                <span className="text-[#1F3442] dark:text-[#F7F5F0] font-bold">Remaining Eligible Refund:</span>
                <span className="font-serif font-bold text-base text-emerald-700 dark:text-emerald-400">
                  ₹{maxRefundable.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#38444B] dark:text-[#CDD5D8]">Refund Status:</span>
                <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  {maxRefundable > 0 ? 'Ready to submit' : refundLabel(booking.refundStatus)}
                </span>
              </div>
            </div>

            <form onSubmit={handleConfirmRefund} className="space-y-4 text-xs">
              {retryDispatch && <p role="status">This retries the same refund reference after an uncertain gateway response. Check Razorpay first.</p>}
              {refundFeedback && <Alert variant={refundFeedback.type}>{refundFeedback.message}</Alert>}
              {isOfflinePayment && (
                <label className="block">Payout receipt or transaction reference
                  <input required maxLength={150} value={payoutReference} onChange={e => setPayoutReference(e.target.value)}
                    className="block w-full border rounded-lg p-2 mt-1" />
                </label>
              )}
              {extraRefund && (
                <label className="block">Additional amount (up to ₹{booking.additionalRefundLimit})
                  <input required type="number" min="0.01" step="0.01" max={booking.additionalRefundLimit}
                    value={extraAmount} onChange={e => setExtraAmount(e.target.value)} className="block w-full border rounded-lg p-2 mt-1" />
                </label>
              )}
              {/* Refund Reason Selection (Phase D4) */}
              <div className="space-y-1.5">
                <label htmlFor="refund-reason-preset" className="block font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  Refund Reason (Audit &amp; Provider Metadata)
                </label>
                <select
                  disabled={extraRefund}
                  id="refund-reason-preset"
                  value={selectedReasonPreset}
                  onChange={(e) => setSelectedReasonPreset(e.target.value)}
                  className="w-full p-2.5 border border-[#DCD7CF] dark:border-[#40515A] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B77952] bg-white dark:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0]"
                >
                  <option value="Lodge maintenance issue">Lodge maintenance issue</option>
                  <option value="Room unavailable">Room unavailable</option>
                  <option value="Operational issue">Operational issue</option>
                  <option value="Other">Other (specify below)</option>
                </select>
              </div>

              {selectedReasonPreset === 'Other' && (
                <div className="space-y-1.5">
                  <label htmlFor="refund-custom-reason" className="block font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                    Specify Reason
                  </label>
                  <input
                    id="refund-custom-reason"
                    type="text"
                    placeholder="Enter custom cancellation or refund reason..."
                    value={customReasonInput}
                    onChange={(e) => setCustomReasonInput(e.target.value)}
                    className="w-full p-2.5 border border-[#DCD7CF] dark:border-[#40515A] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B77952] bg-white dark:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0] placeholder-[#8C9BA5]"
                    maxLength={500}
                    required
                  />
                </div>
              )}

              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] italic">
                {extraRefund ? 'This additional amount will be logged with your reason.' : 'The server checks the outstanding amount before submitting.'}
              </p>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowRefundModal(false)}
                  className="text-xs py-2 px-4 border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F7F5F0] dark:hover:bg-[#243640]"
                >
                  Close
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={refundMutation.isPending || maxRefundable <= 0}
                  className="text-xs py-2 px-4 bg-[#1F3442] hover:bg-[#16252F] text-white dark:bg-[#B77952] dark:hover:bg-[#A36843] dark:text-[#101A20] font-semibold"
                >
                  {refundMutation.isPending
                    ? 'Saving...'
                    : isOfflinePayment
                    ? `I have paid back ₹${maxRefundable.toLocaleString('en-IN')}`
                    : 'Submit refund'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

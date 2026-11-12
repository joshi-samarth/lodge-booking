import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { reviewApi } from '../../api/review.api.js';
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
import BookingTimeline from '../../components/booking/BookingTimeline.jsx';
import HoldCountdown from '../../components/booking/HoldCountdown.jsx';
import { Hotel, CheckCircle2, AlertTriangle, CalendarDays, CreditCard, XCircle, Clock, FileText, AlertCircle, DollarSign, Pencil, Search, Lock, Star, FileDown, Loader2 } from 'lucide-react';
import { formatDateTime } from '../../utils/formatDateTime.js';


// ── Contextual Banner based on stay state ──────────────────────────────────────
function StayContextBanner({ booking }) {
  const { status, stayStatus, paymentState, checkIn } = booking;

  if (stayStatus === 'CHECKED_IN') {
    return (
      <div className="relative overflow-hidden rounded-xl border border-navy-700 bg-[#1F3442] dark:bg-[#1B2A32] p-5 text-ivory shadow-sm">
        <div className="relative flex items-center gap-4">
          <Hotel className="w-9 h-9 text-copper" />
          <div>
            <p className="font-bold text-lg text-white">Currently Staying</p>
            <p className="text-sm text-sand/90 mt-0.5">Guest is checked in. Enjoy your stay!</p>
          </div>
        </div>
      </div>
    );
  }

  if (stayStatus === 'CHECKED_OUT' || status === 'COMPLETED') {
    return (
      <div className="relative overflow-hidden rounded-xl border border-border dark:border-navy-700 bg-sand-light dark:bg-navy-800 p-5 shadow-xs">
        <div className="flex items-center gap-4">
          <CheckCircle2 className="w-9 h-9 text-[#1EAA64]" />
          <div>
            <p className="font-bold text-navy dark:text-ivory text-lg">Stay Completed</p>
            <p className="text-sm text-slate dark:text-slate-light mt-0.5">
              Thank you for staying with us! We hope to see you again.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (stayStatus === 'NO_SHOW') {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/20 p-5">
        <div className="flex items-center gap-4">
          <AlertTriangle className="w-9 h-9 text-[#F59E0B]" />
          <div>
            <p className="font-bold text-amber-900 dark:text-amber-200 text-base">Marked as No-Show</p>
            <p className="text-sm text-amber-700 dark:text-amber-300 mt-0.5">
              This booking was marked as a no-show. Please contact lodge support if you believe this is incorrect.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'CONFIRMED' && (!stayStatus || stayStatus === 'NOT_CHECKED_IN')) {
    const isEmailSent = booking.notifications?.some(
      (n) => n.eventType === 'BOOKING_CONFIRMED' && n.status === 'SENT'
    );
    return (
      <div className="rounded-xl border border-border dark:border-navy-700 bg-white dark:bg-navy-800 p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <CalendarDays className="w-8 h-8 text-copper" />
          <div>
            <p className="font-bold text-navy dark:text-ivory text-sm">Reservation Confirmed</p>
            <p className="text-xs text-slate dark:text-slate-light mt-0.5">
              Check-in date: <strong className="text-navy dark:text-ivory font-bold">{checkIn}</strong>. Please arrive at the lodge reception.
            </p>
            {isEmailSent && booking.contactEmail && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1">
                Confirmation email sent to {booking.contactEmail}.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (status === 'PENDING' && paymentState === 'UNPAID_HOLD') {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-4">
        <div className="flex items-center gap-3">
          <CreditCard className="w-8 h-8 text-amber-700 dark:text-amber-400" />
          <div>
            <p className="font-bold text-amber-900 dark:text-amber-200 text-sm">Payment Required</p>
            <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
              Your rooms are temporarily held. Complete payment to confirm your reservation.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'CANCELLED') {
    const isCancelEmailSent = booking.notifications?.some(
      (n) => n.eventType === 'BOOKING_CANCELLED' && n.status === 'SENT'
    );
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 p-4">
        <div className="flex items-center gap-3">
          <XCircle className="w-8 h-8 text-rose-600 dark:text-rose-400" />
          <div>
            <p className="font-bold text-rose-800 dark:text-rose-200 text-sm">Reservation Cancelled</p>
            {booking.cancellationReason && (
              <p className="text-xs text-rose-600 dark:text-rose-300 mt-0.5 italic">"{booking.cancellationReason}"</p>
            )}
            {isCancelEmailSent && booking.contactEmail && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-1">
                Cancellation confirmation email sent to {booking.contactEmail}.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}

// ── Refund Status Section ───────────────────────────────────────────────────────
function RefundStatusSection({ booking }) {
  const rs = booking.refundStatus;
  if (!rs || rs === 'NOT_APPLICABLE') return null;

  const statusConfig = {
    SUCCESS:    { label: 'Refund Completed',    color: 'bg-emerald-50 border-emerald-200 text-emerald-900', Icon: CheckCircle2 },
    COMPLETED:  { label: 'Refund Completed',    color: 'bg-emerald-50 border-emerald-200 text-emerald-900', Icon: CheckCircle2 },
    PENDING:    { label: 'Refund Processing',   color: 'bg-[#F0EBE4] border-[#DCD7CF] text-[#1F3442]',  Icon: Clock },
    PROCESSING: { label: 'Refund Processing',   color: 'bg-[#F0EBE4] border-[#DCD7CF] text-[#1F3442]',  Icon: Clock },
    REQUESTED:  { label: 'Refund Requested',    color: 'bg-amber-50 border-amber-200 text-amber-900',     Icon: FileText },
    FAILED:     { label: 'Refund Failed',       color: 'bg-rose-50 border-rose-200 text-rose-900',        Icon: AlertCircle },
  };

  const cfg = statusConfig[rs] || { label: rs, color: 'bg-[#F7F5F0] border-[#DCD7CF] text-[#1F3442]', Icon: DollarSign };

  return (
    <div className={`p-4 rounded-2xl border ${cfg.color} space-y-2 text-xs`} role="status" aria-label={`Refund status: ${cfg.label}`}>
      <div className="flex items-center gap-2">
        <cfg.Icon className="w-4 h-4 flex-shrink-0" />
        <span className="font-bold text-sm">{cfg.label}</span>
      </div>

      {booking.refundAmount != null && (
        <div className="flex justify-between">
          <span className="font-semibold opacity-80">Refund Amount:</span>
          <span className="font-extrabold">{formatCurrency(booking.refundAmount)}</span>
        </div>
      )}

      {booking.refundReference && (
        <div className="flex justify-between">
          <span className="font-semibold opacity-80">Refund Reference:</span>
          <span className="font-mono font-bold">{booking.refundReference}</span>
        </div>
      )}

      {booking.refundUpdatedAt && (
        <div className="flex justify-between text-[11px]">
          <span className="opacity-70">Last Updated:</span>
          <span>{formatDateTime(booking.refundUpdatedAt)}</span>
        </div>
      )}

      {(rs === 'PROCESSING' || rs === 'PENDING') && (
        <p className="text-[11px] opacity-75 italic">
          Refunds typically appear in your account within 5–7 business days depending on your bank.
        </p>
      )}

      {rs === 'FAILED' && (
        <p className="text-[11px] font-semibold">
          Please contact lodge support with your booking reference #{booking.bookingNumber} for assistance.
        </p>
      )}
    </div>
  );
}

// ── Star Rating (module-level) ─────────────────────────────────────────────────
function StarRating({ value, onChange }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} star${star !== 1 ? 's' : ''}`}
          onClick={() => onChange(star)}
          className={`focus:outline-none focus:ring-2 focus:ring-[#B78A50]/40 rounded transition-transform hover:scale-110 p-0.5 ${
            star <= value ? 'text-[#B78A50]' : 'text-[#EDE6DB]'
          }`}
        >
          <Star className="w-5 h-5 fill-current" />
        </button>
      ))}
    </div>
  );
}

// ── Review Section ──────────────────────────────────────────────────────────────
function ReviewSection({ booking, queryClient }) {
  const [showForm, setShowForm]       = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [rating, setRating]           = useState(5);
  const [title, setTitle]             = useState('');
  const [body, setBody]               = useState('');
  const [editRating, setEditRating]   = useState(5);
  const [editTitle, setEditTitle]     = useState('');
  const [editBody, setEditBody]       = useState('');
  const [formError, setFormError]     = useState('');

  const { data: myReviewsData, isLoading: isReviewsLoading } = useQuery({
    queryKey: ['my-reviews'],
    queryFn: () => reviewApi.getUserReviews({ limit: 50 }),
    staleTime: 60 * 1000,
  });

  const existingReview = useMemo(() => {
    const reviews = myReviewsData?.data || [];
    return reviews.find((r) => r.bookingId === booking.id) || null;
  }, [myReviewsData?.data, booking.id]);

  const createMutation = useMutation({
    mutationFn: (data) => reviewApi.createReview(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-reviews'] });
      setShowForm(false);
      setFormError('');
    },
    onError: (err) => {
      setFormError(err?.response?.data?.message || 'Failed to submit review. Please try again.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => reviewApi.updateReview(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-reviews'] });
      setShowEditForm(false);
      setFormError('');
    },
    onError: (err) => {
      setFormError(err?.response?.data?.message || 'Failed to update review.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => reviewApi.deleteReview(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-reviews'] });
    },
    onError: (err) => {
      setFormError(err?.response?.data?.message || 'Failed to delete review.');
    },
  });

  // Review eligibility: COMPLETED or stayStatus CHECKED_OUT — backend is authoritative
  const isEligible =
    booking.status === 'COMPLETED' ||
    booking.stayStatus === 'CHECKED_OUT';

  if (!isEligible) return null;

  const openEditForm = () => {
    if (existingReview) {
      setEditRating(existingReview.rating);
      setEditTitle(existingReview.title || '');
      setEditBody(existingReview.body || '');
      setShowEditForm(true);
    }
  };

  return (
    <Card className="p-6 space-y-4 bg-[#FAF8F4] border border-[#EDE6DB]">
      <div className="flex items-center justify-between border-b border-[#EDE6DB] pb-3">
        <h3 className="text-base font-bold text-[#252A27] font-serif">
          {existingReview ? 'Your Review' : 'Leave a Review'}
        </h3>
        {existingReview && <Badge variant="forest">Review Submitted</Badge>}
      </div>

      {isReviewsLoading ? (
        <Skeleton variant="text" className="h-6 w-1/2" />
      ) : existingReview ? (
        <div className="space-y-3">
          <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-2 text-xs">
            <div className="flex items-center gap-1 text-[#B78A50]">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`w-4 h-4 ${
                    s <= existingReview.rating
                      ? 'fill-current text-[#B78A50]'
                      : 'text-[#EDE6DB]'
                  }`}
                />
              ))}
            </div>
            {existingReview.title && (
              <p className="font-bold text-[#252A27] text-sm">{existingReview.title}</p>
            )}
            {existingReview.body && (
              <p className="text-[#717A74] leading-relaxed">{existingReview.body}</p>
            )}
            {!existingReview.isPublished && (
              <p className="text-[10px] text-amber-600 italic">
                Pending moderation — your review will appear publicly once approved.
              </p>
            )}
          </div>

          {formError && <Alert type="error" message={formError} />}

          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={openEditForm} className="text-xs py-2 px-4 font-bold inline-flex items-center gap-1.5">
              <Pencil className="w-3.5 h-3.5" /> Edit Review
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                if (window.confirm('Are you sure you want to delete your review?')) {
                  deleteMutation.mutate(existingReview.id);
                }
              }}
              isLoading={deleteMutation.isPending}
              className="text-xs py-2 px-4 font-bold"
            >
              Delete
            </Button>
          </div>
        </div>
      ) : showForm ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFormError('');
            createMutation.mutate({
              bookingId: booking.id,
              rating,
              title: title.trim() || undefined,
              body: body.trim() || undefined,
            });
          }}
          className="space-y-4"
          noValidate
        >
          <div>
            <label className="block text-xs font-semibold text-[#252A27] mb-1.5">Overall Rating *</label>
            <StarRating value={rating} onChange={setRating} />
          </div>

          <div>
            <label htmlFor="review-title" className="block text-xs font-semibold text-[#252A27] mb-1.5">
              Review Title (optional)
            </label>
            <input
              id="review-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="Summarize your stay..."
              className="w-full px-3 py-2 border border-[#EDE6DB] rounded-xl text-xs text-[#252A27] focus:outline-none focus:ring-2 focus:ring-[#B78A50]/40 bg-white"
            />
          </div>

          <div>
            <label htmlFor="review-body" className="block text-xs font-semibold text-[#252A27] mb-1.5">
              Review Details (optional)
            </label>
            <Textarea
              id="review-body"
              label=""
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Tell us about your experience..."
            />
          </div>

          {formError && <Alert type="error" message={formError} />}

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => { setShowForm(false); setFormError(''); }}
              className="text-xs py-2 px-4 font-bold"
            >
              Cancel
            </Button>
            <Button type="submit" variant="gold" isLoading={createMutation.isPending} className="text-xs py-2 px-5 font-bold">
              Submit Review
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-[#717A74]">
            Share your experience to help other travellers. Your review will be verified against your stay.
          </p>
          <Button type="button" variant="gold" onClick={() => setShowForm(true)} className="text-xs py-2.5 px-5 font-bold">
            Write a Review
          </Button>
        </div>
      )}

      {/* Edit Review Modal */}
      <Modal isOpen={showEditForm} onClose={() => { setShowEditForm(false); setFormError(''); }} title="Edit Your Review">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFormError('');
            updateMutation.mutate({
              id: existingReview?.id,
              data: {
                rating: editRating,
                title: editTitle.trim() || undefined,
                body: editBody.trim() || undefined,
              },
            });
          }}
          className="space-y-4"
          noValidate
        >
          <div>
            <label className="block text-xs font-semibold text-[#252A27] mb-1.5">Rating *</label>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setEditRating(star)}
                  className={`focus:outline-none transition-transform hover:scale-110 p-0.5 ${
                    star <= editRating ? 'text-[#B78A50]' : 'text-[#EDE6DB]'
                  }`}
                  aria-label={`${star} star${star !== 1 ? 's' : ''}`}
                >
                  <Star className="w-5 h-5 fill-current" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="edit-review-title" className="block text-xs font-semibold text-[#252A27] mb-1.5">Title</label>
            <input
              id="edit-review-title"
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              maxLength={120}
              className="w-full px-3 py-2 border border-[#EDE6DB] rounded-xl text-xs text-[#252A27] focus:outline-none focus:ring-2 focus:ring-[#B78A50]/40 bg-white"
            />
          </div>

          <Textarea id="edit-review-body" label="Details" value={editBody} onChange={(e) => setEditBody(e.target.value)} />

          {formError && <Alert type="error" message={formError} />}

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => { setShowEditForm(false); setFormError(''); }} className="text-xs py-2 px-4">
              Cancel
            </Button>
            <Button type="submit" variant="gold" isLoading={updateMutation.isPending} className="text-xs py-2 px-5 font-bold">
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}

// ── Main Page Component ─────────────────────────────────────────────────────────
export default function BookingDetailsPage() {
  const { bookingId } = useParams();
  const queryClient   = useQueryClient();

  const [showCancelModal,    setShowCancelModal]    = useState(false);
  const [cancellationReason, setCancellationReason] = useState('');
  const [isCancelling,       setIsCancelling]       = useState(false);
  const [cancelError,        setCancelError]        = useState('');


  const [cancelSuccessMsg,   setCancelSuccessMsg]   = useState('');

  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [downloadPdfError, setDownloadPdfError] = useState('');

  const handleDownloadPdf = async () => {
    if (!booking?.id) return;
    setIsDownloadingPdf(true);
    setDownloadPdfError('');
    try {
      await bookingApi.downloadConfirmationPdf(booking.id, booking.bookingNumber);
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Unable to download booking confirmation PDF. Please try again.';
      setDownloadPdfError(msg);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // 1. Authoritative booking details — poll if PENDING (payment awaited)

  const {
    data: bookingData,
    isLoading: isBookingLoading,
    isError:   isBookingError,
    error:     bookingError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['customer-booking-details', bookingId],
    queryFn:  () => bookingApi.getBookingDetails(bookingId),
    enabled:  Boolean(bookingId),
    // Auto-poll every 6s while booking is still PENDING (awaiting payment webhook)
    refetchInterval: (query) => {
      const b = query.state.data?.data;
      if (!b || b.status !== 'PENDING') return false;
      // Stop polling once the hold has expired: it stays PENDING in the API but can no longer be paid
      if (b.expiresAt && new Date(b.expiresAt).getTime() <= Date.now()) return false;
      return 6000;
    },
    staleTime: 0,
  });

  const booking = bookingData?.data;

  // 2. Cancellation preview (only when booking is cancellable)
  const cancellableStatuses = ['CONFIRMED', 'PENDING'];
  const {
    data:      previewData,
    isLoading: isPreviewLoading,
  } = useQuery({
    queryKey: ['cancellation-preview', bookingId],
    queryFn:  () => bookingApi.getCancellationPreview(bookingId),
    enabled:  Boolean(bookingId && booking && cancellableStatuses.includes(booking.status)),
    staleTime: 60 * 1000,
  });
  const cancellationPreview = previewData?.data;

  // 3. Cancel booking handler
  const handleConfirmCancellation = async () => {
    setCancelError('');
    setIsCancelling(true);
    try {
      const res = await bookingApi.cancelBooking(bookingId, {
        reason: cancellationReason || undefined,
      });
      setCancelSuccessMsg(
        res.data?.message || 'Your reservation has been cancelled. Refund details are available below.'
      );
      setShowCancelModal(false);
      queryClient.invalidateQueries({ queryKey: ['customer-booking-details', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['cancellation-preview', bookingId] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to cancel reservation.';
      setCancelError(msg);
    } finally {
      setIsCancelling(false);
    }
  };

  // ── Loading ───────────────────────────────────────────────────────────────
  if (isBookingLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 space-y-6" aria-busy="true">
        <Skeleton variant="text" className="h-8 w-1/3" />
        <Skeleton variant="card" count={4} />
      </div>
    );
  }

  // ── Error ─────────────────────────────────────────────────────────────────
  if (isBookingError || !booking) {
    const is401 = bookingError?.response?.status === 401;
    const is403 = bookingError?.response?.status === 403;
    const is404 = bookingError?.response?.status === 404;
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <EmptyState
          icon={
            is404 ? (
              <Search className="w-8 h-8 text-[#B78A50]" />
            ) : is401 || is403 ? (
              <Lock className="w-8 h-8 text-[#B78A50]" />
            ) : (
              <AlertTriangle className="w-8 h-8 text-amber-600" />
            )
          }
          title={
            is404 ? 'Booking Not Found'
            : is401 || is403 ? 'Access Denied'
            : 'Reservation Details Unavailable'
          }
          description={
            bookingError?.response?.data?.message ||
            (is401 ? 'Your session has expired. Please sign in again.'
             : is403 ? 'You do not have permission to view this booking.'
             : 'Unable to retrieve reservation details. Please try again.')
          }
          actionLabel={is401 ? 'Sign In' : 'Back to My Bookings'}
          actionTo={is401 ? '/login' : '/my-bookings'}
        />
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="text-xs text-[#B78A50] hover:underline font-medium"
        >
          {isFetching ? 'Retrying...' : '↺ Retry'}
        </button>
      </div>
    );
  }

  // ── Derived state ─────────────────────────────────────────────────────────
  const isCancelled  = booking.status === 'CANCELLED';
  const isConfirmed  = booking.status === 'CONFIRMED';
  const isPending    = booking.status === 'PENDING';
  const isCompleted  = booking.status === 'COMPLETED';
  const isExpired    = booking.status === 'EXPIRED';

  // Cancellation and refund metadata (Phase G)
  const cancellationSnapshot =
    typeof booking.cancellationPolicySnapshot === 'object' && booking.cancellationPolicySnapshot !== null
      ? booking.cancellationPolicySnapshot
      : {};
  const isAdminCancellation =
    cancellationSnapshot.cancellationActor === 'ADMIN' ||
    (booking.cancellationReason && booking.cancellationReason.toLowerCase().includes('admin'));

  const allRefunds = (booking.payments || []).flatMap((p) => p.refunds || []);
  const refundRecord = allRefunds[0] || (booking.refundAmount ? { amount: booking.refundAmount, status: booking.refundStatus } : null);

  let refundStage = 'Awaiting initiation';
  if (refundRecord) {
    if (refundRecord.status === 'SUCCESS' || refundRecord.status === 'PROCESSED' || booking.refundStatus === 'COMPLETED') {
      refundStage = 'Refund completed';
    } else if (refundRecord.status === 'FAILED') {
      refundStage = 'Refund failed / support required';
    } else if (refundRecord.providerRefundId || refundRecord.status === 'PROCESSING') {
      refundStage = 'Refund processing';
    } else {
      refundStage = 'Awaiting initiation';
    }
  }

  // Backend preview.isCancellable is source of truth; fall back to status
  const isCancellable = cancellationPreview?.isCancellable ?? (isPending || isConfirmed);

  const stayStatus = booking.stayStatus || booking.checkInStatus;
  const isActiveStay = stayStatus === 'CHECKED_IN';

  // Section numbering adjusts based on which sections are shown
  let sectionIndex = 0;
  const nextSection = () => { sectionIndex++; return sectionIndex; };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">

      {/* ── Breadcrumb + Header ───────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-border dark:border-navy-700 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-copper dark:text-copper-light">
            <Link to="/my-bookings" className="hover:underline focus:outline-none focus:ring-1 focus:ring-copper rounded">
              ← Back to My Bookings
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-slate dark:text-slate-light">#{booking.bookingNumber}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy dark:text-ivory tracking-tight mt-1">
            Reservation #{booking.bookingNumber}
          </h1>
          <p className="text-xs text-slate dark:text-slate-light">
            Created on {formatDateTime(booking.createdAt)}
          </p>
        </div>

        {/* Status trio & Actions */}
        <div className="flex flex-col sm:items-end gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col items-end gap-1">
              <span className="text-[9px] text-[#717A74] uppercase tracking-widest font-bold">Booking</span>
              <BookingStatusBadge status={booking.status} type="booking" />
            </div>
            {booking.paymentState && (
              <div className="flex flex-col items-end gap-1">
                <span className="text-[9px] text-[#717A74] uppercase tracking-widest font-bold">Payment</span>
                <BookingStatusBadge status={booking.paymentState} type="payment" />
              </div>
            )}
            {stayStatus && (
              <div className="flex flex-col items-end gap-1">
                <span className="text-[9px] text-[#717A74] uppercase tracking-widest font-bold">Stay</span>
                <BookingStatusBadge status={stayStatus} type="stay" />
              </div>
            )}
          </div>

          {isConfirmed && (
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#B77952] hover:bg-[#a66a45] text-white transition-all cursor-pointer shadow-xs disabled:opacity-60"
            >
              {isDownloadingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Preparing PDF...</span>
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Download Booking PDF</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ── Global Alerts ─────────────────────────────────────────────────── */}
      {downloadPdfError && <Alert type="error" message={downloadPdfError} />}
      {cancelSuccessMsg && (
        <Alert type="success">
          <strong>Reservation Cancelled.</strong> {cancelSuccessMsg}
        </Alert>
      )}

      {cancelError && <Alert type="error" message={cancelError} />}

      {isFetching && (
        <p className="text-[11px] text-[#B78A50] text-center animate-pulse">Refreshing booking data…</p>
      )}

      {/* ── Contextual State Banner ───────────────────────────────────────── */}
      <StayContextBanner booking={booking} />

      {/* ── Hold Countdown (PENDING only) ────────────────────────────────── */}
      {isPending && booking.expiresAt && (
        <HoldCountdown
          expiresAt={booking.expiresAt}
          onExpire={() => queryClient.invalidateQueries({ queryKey: ['customer-booking-details', bookingId] })}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── LEFT COLUMN: Main Details ─────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-6">

          {/* Section: Stay & Guest Overview */}
          <Card className="p-6 space-y-4 bg-white dark:bg-navy-800 border-border dark:border-navy-700">
            <h2 className="text-base font-bold text-navy dark:text-ivory border-b border-border dark:border-navy-700 pb-3">
              {nextSection()}. Stay &amp; Guest Overview
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3.5 bg-sand-light/50 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-1">
                <p className="text-slate dark:text-slate-light font-semibold uppercase text-[10px]">Check-In Date</p>
                <p className="font-bold text-navy dark:text-ivory text-sm">{booking.checkIn}</p>
              </div>
              <div className="p-3.5 bg-sand-light/50 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-1">
                <p className="text-slate dark:text-slate-light font-semibold uppercase text-[10px]">Check-Out Date</p>
                <p className="font-bold text-navy dark:text-ivory text-sm">{booking.checkOut}</p>
              </div>
              <div className="p-3.5 bg-sand-light/50 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-1">
                <p className="text-slate dark:text-slate-light font-semibold uppercase text-[10px]">Duration</p>
                <p className="font-bold text-navy dark:text-ivory text-sm">
                  {booking.nights} {booking.nights === 1 ? 'Night' : 'Nights'}
                </p>
              </div>
            </div>

            <div className="p-4 bg-sand-light/30 dark:bg-navy-900/40 rounded-xl border border-border dark:border-navy-700 space-y-2 text-xs">
              {[
                ['Contact Name',  booking.contactName],
                ['Email Address', booking.contactEmail],
                ['Phone Number',  booking.contactPhone],
                ...(booking.guestCount ? [['Total Guests', `${booking.guestCount} guest${booking.guestCount !== 1 ? 's' : ''}`]] : []),
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between py-1 border-b border-border/60 dark:border-navy-700/60 last:border-0 last:pb-0">
                  <span className="text-slate dark:text-slate-light font-semibold">{label}:</span>
                  <span className="font-bold text-navy dark:text-ivory break-all text-right ml-4">{value}</span>
                </div>
              ))}
              {booking.specialRequest && (
                <div className="pt-1">
                  <span className="text-slate dark:text-slate-light font-semibold">Special Request:</span>
                  <p className="text-navy dark:text-ivory italic mt-0.5">{booking.specialRequest}</p>
                </div>
              )}
            </div>
          </Card>

          {/* Section: Reserved Rooms */}
          <Card className="p-6 space-y-4 bg-white dark:bg-navy-800 border-border dark:border-navy-700">
            <h2 className="text-base font-bold text-navy dark:text-ivory border-b border-border dark:border-navy-700 pb-3">
              {nextSection()}. Reserved Physical Rooms ({booking.rooms?.length || 0})
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(booking.rooms || []).map((room) => (
                <div
                  key={room.id}
                  className="p-4 bg-sand-light/40 dark:bg-navy-900/50 rounded-xl border border-border dark:border-navy-700 space-y-3 text-xs flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono font-bold text-navy dark:text-copper bg-navy/10 dark:bg-copper/10 px-2 py-0.5 rounded text-[11px]">
                        Room {room.roomNumber}
                      </span>
                      <h4 className="font-bold text-navy dark:text-ivory text-sm mt-1">{room.name}</h4>
                      <p className="text-[11px] text-slate dark:text-slate-light">{room.roomType?.name || 'Standard Room'}</p>
                      {/* Per-room stay status badge */}
                      {room.stayStatus && room.stayStatus !== 'NOT_CHECKED_IN' && (
                        <div className="mt-1.5">
                          <BookingStatusBadge status={room.stayStatus} type="stay" className="text-[10px] py-0.5 px-2" />
                        </div>
                      )}
                    </div>
                    {room.primaryImage && (
                      <img
                        src={room.primaryImage}
                        alt={room.name}
                        className="w-16 h-16 rounded-xl object-cover border border-border dark:border-navy-700 flex-shrink-0"
                      />
                    )}
                  </div>
                  <div className="pt-2 border-t border-border/60 dark:border-navy-700/60 flex items-baseline justify-between text-xs font-bold text-navy dark:text-ivory">
                    <span>Snapshot Rate:</span>
                    <span className="text-copper dark:text-copper-light">{formatCurrency(room.pricePerNightSnapshot)} / night</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 flex items-baseline justify-between text-sm font-bold border-t border-border dark:border-navy-700">
              <span className="text-navy dark:text-ivory">Total Reservation Amount:</span>
              <span className="text-2xl font-bold text-navy dark:text-copper-light">{formatCurrency(booking.totalAmount)}</span>
            </div>
          </Card>

          {/* Section: Payment Information */}
          <Card className="p-6 space-y-4 bg-white dark:bg-navy-800 border-border dark:border-navy-700">
            <h2 className="text-base font-bold text-navy dark:text-ivory border-b border-border dark:border-navy-700 pb-3">
              {nextSection()}. Payment Information
            </h2>

            {isPending && (
              <Alert type="warning">
                Payment has not been captured yet. Your rooms are held temporarily until the hold expires or payment is completed.
              </Alert>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 bg-sand-light/50 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-1">
                <p className="text-slate dark:text-slate-light font-semibold uppercase text-[10px]">Payment Status</p>
                <div className="mt-1">
                  {booking.paymentState
                    ? <BookingStatusBadge status={booking.paymentState} type="payment" />
                    : <span className="text-slate dark:text-slate-light italic">Not available</span>
                  }
                </div>
              </div>

              <div className="p-3.5 bg-sand-light/50 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-1">
                <p className="text-slate dark:text-slate-light font-semibold uppercase text-[10px]">
                  {booking.paymentState === 'PAID' ? 'Amount Paid' : 'Amount Due'}
                </p>
                <p className="font-bold text-navy dark:text-copper-light text-lg">{formatCurrency(booking.totalAmount)}</p>
              </div>

              {booking.razorpayPaymentId && (
                <div className="p-3.5 bg-sand-light/50 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-1 sm:col-span-2">
                  <p className="text-slate dark:text-slate-light font-semibold uppercase text-[10px]">Payment Reference</p>
                  <p className="font-mono text-navy dark:text-ivory text-[11px] break-all">{booking.razorpayPaymentId}</p>
                </div>
              )}
            </div>

            {/* Refund Status */}
            <RefundStatusSection booking={booking} />
          </Card>

          {/* Section: Stay Status (only for relevant statuses) */}
          {(isConfirmed || isCompleted || isActiveStay || stayStatus === 'NO_SHOW') && (
            <Card className="p-6 space-y-4 bg-white dark:bg-navy-800 border-border dark:border-navy-700">
              <h2 className="text-base font-bold text-navy dark:text-ivory border-b border-border dark:border-navy-700 pb-3">
                {nextSection()}. Stay Status
              </h2>

              <div className="p-4 bg-sand-light/50 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate dark:text-slate-light font-semibold">Current Stay Status:</span>
                  {stayStatus
                    ? <BookingStatusBadge status={stayStatus} type="stay" />
                    : <Badge variant="neutral">Not Checked In</Badge>
                  }
                </div>

                {booking.checkedInAt && (
                  <div className="flex justify-between border-t border-border/60 dark:border-navy-700/60 pt-2">
                    <span className="text-slate dark:text-slate-light font-semibold">Checked In At:</span>
                    <span className="font-bold text-navy dark:text-ivory">{formatDateTime(booking.checkedInAt)}</span>
                  </div>
                )}

                {booking.checkedOutAt && (
                  <div className="flex justify-between border-t border-border/60 dark:border-navy-700/60 pt-2">
                    <span className="text-slate dark:text-slate-light font-semibold">Checked Out At:</span>
                    <span className="font-bold text-navy dark:text-ivory">{formatDateTime(booking.checkedOutAt)}</span>
                  </div>
                )}

                {booking.noShowAt && (
                  <div className="flex justify-between border-t border-border/60 dark:border-navy-700/60 pt-2">
                    <span className="text-slate dark:text-slate-light font-semibold">No-Show Recorded At:</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400">{formatDateTime(booking.noShowAt)}</span>
                  </div>
                )}
              </div>

              {stayStatus === 'NO_SHOW' && booking.noShowReason && (
                <Alert type="warning" message={`No-show reason: "${booking.noShowReason}". Contact lodge support if this is incorrect.`} />
              )}
            </Card>
          )}

          {/* Section: Review */}
          <ReviewSection booking={booking} queryClient={queryClient} />

          {/* Section: Cancellation & Refund (Screens 15, 16, 18) */}
          <Card className="p-6 space-y-5 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] shadow-xs">
            <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  {nextSection()}. Cancellation Policy &amp; Refund Status
                </h2>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                  Review cancellation terms, refund eligibility, and policies for your stay.
                </p>
              </div>
              {isCancelled && <Badge variant="danger">Cancelled</Badge>}
            </div>

            {isCancelled ? (
              /* SCREEN 16 — CANCELLATION CONFIRMATION & SCREEN 18 — REFUND STATUS */
              <div className="p-5 bg-rose-50/70 dark:bg-rose-950/20 border border-rose-300 dark:border-rose-800 rounded-xl space-y-4 text-xs text-rose-900 dark:text-rose-200">
                <div className="flex items-center gap-2 border-b border-rose-200 dark:border-rose-900/40 pb-2">
                  <XCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                      Cancellation Confirmation Record
                    </span>
                    <h3 className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                      Reservation #{booking.bookingNumber} is Cancelled
                    </h3>
                  </div>
                </div>

                {isAdminCancellation ? (
                  <div className="space-y-1">
                    <p className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                      Your booking was cancelled by property management. A full refund of eligible captured payment is entitled.
                    </p>
                    <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                      Cancelled at: {formatDateTime(booking.cancelledAt || booking.updatedAt)}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                      This reservation was cancelled by the guest on{' '}
                      {formatDateTime(booking.cancelledAt || booking.updatedAt)}.
                    </p>
                    <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                      Inventory has been released back to general lodge availability.
                    </p>
                  </div>
                )}

                {booking.cancellationReason && (
                  <p className="italic text-[#38444B] dark:text-[#CDD5D8] border-t border-rose-200/60 dark:border-rose-900/40 pt-2">
                    Recorded Reason: "{booking.cancellationReason}"
                  </p>
                )}

                {/* SCREEN 18 — Detailed Refund Audit Trail */}
                <div className="mt-3 p-4 bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-2">
                    <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase text-[10px] tracking-wider flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-[#B77952]" />
                      Refund Transaction Details
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        refundStage === 'Refund completed'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : refundStage === 'Refund failed / support required'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {refundStage}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-2.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
                      <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] block font-bold uppercase">Calculated Refundable</span>
                      <span className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                        {formatCurrency(Number(refundRecord?.amount || booking.refundAmount || 0))}
                      </span>
                    </div>

                    <div className="p-2.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
                      <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] block font-bold uppercase">Provider Status</span>
                      <span className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                        {refundRecord?.status || (booking.refundAmount ? 'PROCESSING' : 'NON_REFUNDABLE')}
                      </span>
                    </div>

                    {booking.refundReference && (
                      <div className="p-2.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A] sm:col-span-2">
                        <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] block font-bold uppercase">Provider Refund Reference</span>
                        <span className="font-mono font-bold text-xs text-[#1F3442] dark:text-[#F7F5F0]">
                          {booking.refundReference}
                        </span>
                      </div>
                    )}
                  </div>

                  <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] italic border-t border-[#DCD7CF]/50 dark:border-[#40515A]/50 pt-2">
                    Note: Refund processing strictly honors banking reconciliation cycles. Never marked as completed until verified by payment gateway response.
                  </p>
                </div>
              </div>
            ) : isExpired ? (
              <Alert type="warning" message="This reservation hold expired before payment was completed. No charge was made." />
            ) : isPreviewLoading ? (
              <Skeleton variant="card" count={1} />
            ) : (
              /* SCREEN 15 — CANCELLATION EVALUATION & ACTION */
              <div className="space-y-4">
                {cancellationPreview ? (
                  <div className="p-4 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-3 text-xs">
                    <div className="flex items-center justify-between border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-2">
                      <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase text-[10px] tracking-wider">
                        Cancellation Eligibility Preview
                      </span>
                      <Badge variant={cancellationPreview.isCancellable ? 'forest' : 'neutral'}>
                        {cancellationPreview.isCancellable ? 'Cancellation Permitted' : 'Non-Cancellable'}
                      </Badge>
                    </div>

                    <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
                      {cancellationPreview.policyMessage || 'Cancellation Policy Evaluation'}
                    </p>

                    {cancellationPreview.hoursBeforeCheckIn != null && (
                      <div className="flex justify-between border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60 pt-2 text-[#38444B] dark:text-[#CDD5D8]">
                        <span>Time to Official Check-In:</span>
                        <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                          {formatHoursDuration(cancellationPreview.hoursBeforeCheckIn)}
                        </span>
                      </div>
                    )}

                    {isConfirmed && (
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div className="p-3 bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
                          <p className="text-[#38444B] dark:text-[#CDD5D8] font-bold text-[10px] uppercase">Refund Entitlement</p>
                          <p className="font-bold text-base text-[#B77952] dark:text-[#D79B72]">
                            {cancellationPreview.refundPercentage}% Refund
                          </p>
                        </div>
                        <div className="p-3 bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
                          <p className="text-[#38444B] dark:text-[#CDD5D8] font-bold text-[10px] uppercase">Calculated Refund</p>
                          <p className="font-bold text-base text-[#1F3442] dark:text-[#F7F5F0]">
                            {formatCurrency(cancellationPreview.estimatedRefundAmount)}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (isPending || isConfirmed) ? (
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] italic">Cancellation policy details are loading…</p>
                ) : null}

                {isCancellable && (
                  <div className="pt-2 flex justify-end">
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => setShowCancelModal(true)}
                      className="text-xs py-2.5 px-6 font-bold cursor-pointer shadow-xs"
                      id="cancel-reservation-btn"
                    >
                      Cancel Reservation
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Card>

        </div>

        {/* ── RIGHT COLUMN: Timeline ────────────────────────────────────── */}
        <div className="space-y-6">
          <Card className="p-5 bg-white dark:bg-navy-800 border-border dark:border-navy-700 sticky top-6">
            <h3 className="text-sm font-bold text-navy dark:text-ivory border-b border-border dark:border-navy-700 pb-3 mb-4">
              Booking Progress
            </h3>
            <BookingTimeline booking={booking} />
          </Card>

          {/* Quick Actions */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="w-full text-xs text-copper dark:text-copper-light hover:underline font-semibold py-1 text-center disabled:opacity-50"
            >
              {isFetching ? '⟳ Refreshing…' : '↺ Refresh Status'}
            </button>
            <Link to="/my-bookings">
              <Button type="button" variant="outline" className="w-full text-xs py-2 px-4 font-bold">
                ← All My Bookings
              </Button>
            </Link>
            <Link to="/rooms">
              <Button type="button" variant="primary" className="w-full text-xs py-2.5 px-5 font-bold">
                View Rooms
              </Button>
            </Link>
          </div>
        </div>

      </div>

      {/* ── Cancellation Confirmation Modal ────────────────────────────────── */}
      <Modal isOpen={showCancelModal} onClose={() => setShowCancelModal(false)} title="Confirm Reservation Cancellation">
        <div className="space-y-4 py-2">
          <Alert
            type="warning"
            message="Cancellation cannot be undone. Your reserved room will be returned to availability immediately."
          />

          <div className="p-4 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-xs space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold text-[#38444B] dark:text-[#CDD5D8]">Booking Reference:</span>
              <span className="font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">#{booking.bookingNumber}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="font-semibold text-[#38444B] dark:text-[#CDD5D8]">Stay Dates:</span>
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{booking.checkIn} → {booking.checkOut}</span>
            </div>

            {cancellationPreview && isConfirmed && (
              <div className="pt-2 border-t border-[#DCD7CF] dark:border-[#40515A] space-y-1">
                <div className="flex justify-between items-baseline">
                  <span className="font-semibold text-[#38444B] dark:text-[#CDD5D8]">Calculated Refund Entitlement:</span>
                  <span className="font-serif font-black text-base text-[#B77952] dark:text-[#D79B72]">
                    {formatCurrency(cancellationPreview.estimatedRefundAmount)} ({cancellationPreview.refundPercentage}%)
                  </span>
                </div>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] italic">
                  Refund amounts are determined by the cancellation policy.
                  {cancellationPreview.estimatedRefundAmount === 0 && ' Non-refundable cancellation — ₹0.00 will be refunded.'}
                </p>
              </div>
            )}

            {isPending && (
              <p className="text-[#38444B] dark:text-[#CDD5D8] italic text-[11px] pt-1 border-t border-[#DCD7CF] dark:border-[#40515A]">
                No payment was captured. This temporary hold will be released with zero charge.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="cancel-reason" className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5">
              Reason for Cancellation (Optional)
            </label>
            <Textarea
              id="cancel-reason"
              label=""
              placeholder="Please let us know why you are cancelling your stay..."
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
            />
          </div>

          {cancelError && <Alert type="error" message={cancelError} />}

          <div className="pt-3 border-t border-[#DCD7CF] dark:border-[#40515A] flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCancelModal(false)}
              disabled={isCancelling}
              className="text-xs py-2 px-4 font-semibold"
            >
              Keep My Reservation
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirmCancellation}
              disabled={isCancelling}
              isLoading={isCancelling}
              className="text-xs py-2 px-5 font-bold cursor-pointer"
              id="confirm-cancellation-btn"
            >
              Confirm Cancellation
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

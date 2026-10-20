import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDateTime } from '../../utils/formatDateTime.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import {
  Search,
  Lock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Mail,
  Send,
  Calendar,
  Users,
  BedDouble,
  ShieldCheck,
  CreditCard,
  Copy,
  Check,
  RefreshCw,
  Sparkles,
  Info,
} from 'lucide-react';
import { useState } from 'react';

const DEV_EMAIL_SIMULATED =
  import.meta.env.DEV &&
  (import.meta.env.VITE_EMAIL_PROVIDER === 'console' || !import.meta.env.VITE_EMAIL_PROVIDER);

export default function BookingConfirmationPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [copiedRef, setCopiedRef] = useState(false);

  // Fetch authoritative booking details from server — never trust client-only or Razorpay callback alone
  const {
    data: bookingData,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['booking-confirmation', bookingId],
    queryFn: () => bookingApi.getBookingDetails(bookingId),
    enabled: Boolean(bookingId),
    // Poll every 3s while payment is still PENDING — stops automatically on CONFIRMED/CANCELLED/EXPIRED
    refetchInterval: (query) => {
      const b = query.state.data?.data;
      if (!b) return false;
      const terminalStatuses = ['CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED'];
      return terminalStatuses.includes(b.status) ? false : 3000;
    },
    staleTime: 0,
  });

  const booking = bookingData?.data;

  const handleCopyRef = () => {
    if (booking?.bookingNumber) {
      navigator.clipboard.writeText(booking.bookingNumber);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    }
  };

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 space-y-6" aria-busy="true" aria-label="Loading booking confirmation">
        <Skeleton variant="circle" className="mx-auto" />
        <Skeleton variant="text" className="max-w-md mx-auto h-8" />
        <Skeleton variant="card" count={2} />
      </div>
    );
  }

  // ── Error / not found ────────────────────────────────────────────────────────
  if (isError || !booking) {
    const errMsg = error?.response?.data?.message;
    const is401 = error?.response?.status === 401;
    const is404 = error?.response?.status === 404;

    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <EmptyState
          icon={
            is404 ? (
              <Search className="w-8 h-8 text-[#B77952]" />
            ) : is401 ? (
              <Lock className="w-8 h-8 text-[#B77952]" />
            ) : (
              <AlertTriangle className="w-8 h-8 text-amber-600" />
            )
          }
          title={is404 ? 'Booking Not Found' : is401 ? 'Session Expired' : 'Unable to Load Booking'}
          description={
            errMsg ||
            (is401
              ? 'Your session has expired. Please sign in again to view your booking.'
              : 'We could not retrieve your booking details. Please try again or contact lodge support.')
          }
          actionLabel={is401 ? 'Sign In Again' : 'Return to My Bookings'}
          actionTo={is401 ? '/login' : '/my-bookings'}
        />
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="text-xs text-[#B77952] hover:underline font-medium cursor-pointer"
        >
          {isFetching ? 'Refreshing...' : '↺ Retry loading booking'}
        </button>
      </div>
    );
  }

  // ── Derived state ─────────────────────────────────────────────────────────────
  const isConfirmed = booking.status === 'CONFIRMED';
  const isPending = booking.status === 'PENDING';
  const isCancelled = booking.status === 'CANCELLED';
  const isExpired = booking.status === 'EXPIRED';

  // Normalize dates
  const rawCheckIn = booking.checkIn || booking.checkInDate;
  const rawCheckOut = booking.checkOut || booking.checkOutDate;
  const formatDateStr = (val) => {
    if (!val) return 'N/A';
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const d = new Date(val);
    return isNaN(d.getTime()) ? 'N/A' : d.toISOString().split('T')[0];
  };
  const checkInStr = formatDateStr(rawCheckIn);
  const checkOutStr = formatDateStr(rawCheckOut);
  const nights =
    booking.nights ||
    (checkInStr !== 'N/A' && checkOutStr !== 'N/A'
      ? Math.max(
          1,
          Math.round(
            (new Date(`${checkOutStr}T00:00:00Z`).getTime() - new Date(`${checkInStr}T00:00:00Z`).getTime()) /
              86400000
          )
        )
      : 1);

  const roomsList = booking.rooms || booking.bookingRooms || [];
  const notificationsList = booking.notifications || [];

  const handleGoToBookings = () => {
    queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    navigate('/my-bookings');
  };

  // ── Status Banner (Screens 11 & Status Variations) ─────────────────────────────
  const renderStatusBanner = () => {
    if (isConfirmed) {
      return (
        <Card className="p-8 text-center space-y-4 border-[#1EAA64]/30 bg-white dark:bg-[#1B2A32] shadow-md">
          <div className="w-16 h-16 rounded-full bg-[#1EAA64] text-white flex items-center justify-center mx-auto shadow-xs select-none">
            <CheckCircle2 className="w-9 h-9 text-white" />
          </div>
          <div>
            <span className="text-xs font-bold text-[#B77952] dark:text-[#D79B72] uppercase tracking-wider block">
              Screen 11 — Reservation Confirmed
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-1">
              Booking #{booking.bookingNumber}
            </h1>
            <p className="text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] max-w-lg mx-auto mt-2 leading-relaxed">
              Your payment has been successfully verified and your physical room reservation is locked. An in-app outbox record has been generated.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={handleGoToBookings}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-xs font-bold bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] hover:bg-[#15232d] dark:hover:bg-[#a66a45] transition-all cursor-pointer shadow-xs"
            >
              View My Bookings →
            </button>
            <Link to="/">
              <Button type="button" variant="outline" className="text-xs py-2.5 px-6 font-semibold">
                Return to Homepage
              </Button>
            </Link>
          </div>
        </Card>
      );
    }

    if (isPending) {
      return (
        <Card className="p-8 text-center space-y-4 border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20 shadow-md">
          <div
            role="img"
            aria-label="Payment processing"
            className="w-16 h-16 border-4 border-[#B77952] border-t-transparent rounded-full animate-spin mx-auto"
          />
          <div>
            <Badge variant="copper">Payment Under Verification</Badge>
            <h1 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-2">
              Confirming Your Reservation…
            </h1>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-md mx-auto mt-2 leading-relaxed">
              Your payment is being verified with the payment gateway. This page refreshes automatically — please do not close this tab.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="text-xs py-2 px-5"
          >
            {isFetching ? 'Checking Status...' : '↺ Refresh Status Now'}
          </Button>
        </Card>
      );
    }

    if (isCancelled) {
      return (
        <Card className="p-8 text-center space-y-4 border-red-300 dark:border-red-800 bg-red-50/50 dark:bg-red-950/20 shadow-md">
          <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/40 text-red-600 flex items-center justify-center mx-auto">
            <XCircle className="w-8 h-8 text-red-600" />
          </div>
          <div>
            <BookingStatusBadge status="CANCELLED" type="booking" />
            <h1 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-2">
              Reservation Cancelled
            </h1>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-md mx-auto mt-2">
              This reservation was cancelled. If a payment was captured, refund details are logged under your booking history.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button type="button" variant="primary" onClick={handleGoToBookings} className="text-xs py-2.5 px-6 font-bold">
              View My Bookings
            </Button>
            <Link to="/rooms">
              <Button type="button" variant="outline" className="text-xs py-2.5 px-6 font-bold">
                Search Available Rooms →
              </Button>
            </Link>
          </div>
        </Card>
      );
    }

    if (isExpired) {
      return (
        <Card className="p-8 text-center space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0] dark:bg-[#1B2A32] shadow-md">
          <div className="w-16 h-16 rounded-full bg-[#E5E0D8] dark:bg-[#243640] text-[#38444B] dark:text-[#CDD5D8] flex items-center justify-center mx-auto">
            <Clock className="w-8 h-8" />
          </div>
          <div>
            <Badge variant="neutral">Hold Expired</Badge>
            <h1 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-2">
              Reservation Hold Expired
            </h1>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-md mx-auto mt-2">
              This reservation hold expired before payment was completed. No charge has been made. You may search for available rooms to create a new booking.
            </p>
          </div>
          <Link to="/rooms">
            <Button type="button" variant="primary" className="text-xs py-2.5 px-6 font-bold">
              Search Available Rooms →
            </Button>
          </Link>
        </Card>
      );
    }

    return (
      <Card className="p-8 text-center space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-md">
        <div className="w-16 h-16 rounded-full bg-[#F7F5F0] dark:bg-[#243640] text-[#38444B] dark:text-[#CDD5D8] flex items-center justify-center mx-auto">
          <AlertCircle className="w-8 h-8" />
        </div>
        <div>
          <BookingStatusBadge status={booking.status} type="booking" />
          <h1 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-2">
            Reservation Status: {booking.status}
          </h1>
        </div>
        <Button type="button" variant="primary" onClick={handleGoToBookings} className="text-xs py-2.5 px-6 font-bold">
          View My Bookings
        </Button>
      </Card>
    );
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* State Banner */}
      {renderStatusBanner()}

      {/* Authoritative Booking Details Card (Screen 11) */}
      <Card className="p-6 sm:p-8 space-y-6 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] shadow-md">
        <div className="flex flex-wrap items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-4 gap-3">
          <div>
            <span className="text-[10px] font-bold text-[#B77952] dark:text-[#D79B72] uppercase tracking-widest flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" />
              Verified Reservation Record
            </span>
            <h2 className="text-xl font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-0.5">
              Stay &amp; Inventory Details
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BookingStatusBadge status={booking.status} type="booking" />
            {booking.paymentState && (
              <BookingStatusBadge status={booking.paymentState} type="payment" />
            )}
          </div>
        </div>

        {/* Booking Reference with Quick Copy */}
        <div className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[#38444B] dark:text-[#CDD5D8] font-semibold">Booking Reference:</span>
            <span className="font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
              #{booking.bookingNumber}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyRef}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-[#243640] border border-[#DCD7CF] dark:border-[#40515A] text-[11px] font-bold text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F7F5F0] cursor-pointer"
          >
            {copiedRef ? <Check className="w-3.5 h-3.5 text-[#1EAA64]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedRef ? 'Copied' : 'Copy'}
          </button>
        </div>

        {/* Reserved Physical Rooms */}
        {roomsList.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider flex items-center gap-1.5">
              <BedDouble className="w-4 h-4 text-[#B77952]" />
              Reserved Rooms ({roomsList.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {roomsList.map((r, idx) => {
                const roomNumber = r.roomNumber || r.room?.roomNumber || `${101 + idx}`;
                const roomName = r.name || r.room?.name || `Room ${roomNumber}`;
                const typeName = r.roomType?.name || r.room?.roomType?.name || 'Standard Room';
                const price = r.pricePerNightSnapshot ?? r.pricePerNight ?? r.room?.pricePerNight ?? 0;
                return (
                  <div
                    key={r.id || idx}
                    className="p-4 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-white dark:bg-[#243640] px-2 py-0.5 rounded text-[11px] border border-[#DCD7CF] dark:border-[#40515A]">
                          Room {roomNumber}
                        </span>
                        <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm mt-1">{roomName}</p>
                        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">{typeName}</p>
                      </div>
                    </div>
                    <div className="flex justify-between text-[#38444B] dark:text-[#CDD5D8] pt-2 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60 font-semibold">
                      <span>Rate per Night:</span>
                      <span className="text-[#1F3442] dark:text-[#F7F5F0] font-bold">{formatCurrency(price)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Stay Dates & Duration */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
            <p className="text-[#38444B] dark:text-[#CDD5D8] font-bold uppercase text-[10px] tracking-wider">Check-In</p>
            <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{checkInStr}</p>
          </div>
          <div className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
            <p className="text-[#38444B] dark:text-[#CDD5D8] font-bold uppercase text-[10px] tracking-wider">Check-Out</p>
            <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{checkOutStr}</p>
          </div>
          <div className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
            <p className="text-[#38444B] dark:text-[#CDD5D8] font-bold uppercase text-[10px] tracking-wider">Stay Duration</p>
            <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{nights} {nights === 1 ? 'Night' : 'Nights'}</p>
          </div>
        </div>

        {/* Guest & Payment Summary */}
        <div className="p-4 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-2 text-xs">
          <div className="flex justify-between items-center py-1 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60">
            <span className="text-[#38444B] dark:text-[#CDD5D8] font-semibold">Primary Guest</span>
            <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{booking.contactName}</span>
          </div>
          <div className="flex justify-between items-center py-1 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60">
            <span className="text-[#38444B] dark:text-[#CDD5D8] font-semibold">Contact Email</span>
            <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] break-all">{booking.contactEmail}</span>
          </div>
          <div className="flex justify-between items-center py-1 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60">
            <span className="text-[#38444B] dark:text-[#CDD5D8] font-semibold">Contact Phone</span>
            <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{booking.contactPhone}</span>
          </div>
          {booking.guestCount && (
            <div className="flex justify-between items-center py-1 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60">
              <span className="text-[#38444B] dark:text-[#CDD5D8] font-semibold">Total Guests</span>
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{booking.guestCount}</span>
            </div>
          )}
          {booking.razorpayPaymentId && (
            <div className="flex justify-between items-center py-1 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60">
              <span className="text-[#38444B] dark:text-[#CDD5D8] font-semibold">Razorpay Transaction ID</span>
              <span className="font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">{booking.razorpayPaymentId}</span>
            </div>
          )}
          <div className="flex justify-between items-center pt-2 text-sm font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            <span>Total Amount Paid</span>
            <span className="text-xl font-black">{formatCurrency(booking.totalAmount)}</span>
          </div>
        </div>

        {/* Cancellation Policy Snapshot Terms */}
        {booking.cancellationPolicy && (
          <div className="p-4 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60 pb-2">
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase text-[11px] tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#1EAA64]" />
                Cancellation &amp; Refund Terms Snapshot
              </span>
              <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8]">
                {booking.cancellationPolicy.isConfigured ? 'Policy Sealed' : 'Standard Terms'}
              </span>
            </div>
            {booking.cancellationPolicy.rules?.length > 0 ? (
              <div className="space-y-1.5">
                {booking.cancellationPolicy.rules.map((rule, idx) => (
                  <div key={idx} className="flex justify-between items-center text-[#1F3442] dark:text-[#F7F5F0]">
                    <span>Cancel at least {rule.minHoursBeforeCheckIn} hours before check-in:</span>
                    <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{rule.refundPercentage}% Refund</span>
                  </div>
                ))}
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] pt-1 italic">
                  Check-in time is calculated in lodge local timezone (Asia/Kolkata).
                </p>
              </div>
            ) : (
              <p className="text-[#38444B] dark:text-[#CDD5D8] italic">
                Reservations are non-refundable once confirmed unless an authorized exception is approved.
              </p>
            )}
          </div>
        )}
      </Card>

      {/* ========================================================================= */}
      {/* SCREEN 12 — NOTIFICATION STATUS                                           */}
      {/* ========================================================================= */}
      <Card className="p-6 sm:p-8 space-y-4 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] shadow-md">
        <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#B77952]" />
            <div>
              <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Screen 12 — In-App Notification Outbox Status
              </h3>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                Real-time delivery status from the database-backed notification outbox.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F7F5F0] dark:hover:bg-[#243640] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Check Outbox
          </button>
        </div>

        {/* Development Environment Transparency Banner */}
        {DEV_EMAIL_SIMULATED && (
          <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#B77952] dark:text-[#D79B72]">
              <Info className="w-4 h-4" />
              <span>Development Environment Notice (EMAIL_PROVIDER=console)</span>
            </div>
            <p className="text-[#38444B] dark:text-[#CDD5D8] text-[11px] leading-relaxed">
              External email delivery is simulated. Full transactional HTML email payloads are safely logged to the server terminal console. In production, transactional emails are sent via verified SMTP.
            </p>
          </div>
        )}

        {/* Outbox Items List */}
        {notificationsList.length > 0 ? (
          <div className="space-y-2">
            {notificationsList.map((notif) => {
              const isSent = notif.status === 'SENT';
              const isPending = notif.status === 'PENDING' || notif.status === 'PROCESSING';

              return (
                <div
                  key={notif.id}
                  className="p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0] dark:bg-[#101A20] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                        {notif.eventType === 'BOOKING_CONFIRMED'
                          ? 'Booking Confirmation Receipt'
                          : notif.eventType}
                      </span>
                      <Badge
                        variant={isSent ? 'forest' : isPending ? 'copper' : 'neutral'}
                        className="text-[10px] py-0.5 px-2"
                      >
                        {isSent ? 'DISPATCHED' : notif.status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                      Recipient: <strong>{notif.recipientEmail}</strong>
                    </p>
                    {notif.sentAt && (
                      <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8]">
                        Dispatched at: {formatDateTime(notif.sentAt)}
                      </p>
                    )}
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="text-[11px] font-semibold text-[#1EAA64] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isSent ? 'Outbox Processed' : 'Queued for Delivery'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-xl border border-dashed border-[#DCD7CF] dark:border-[#40515A] text-center text-xs text-[#38444B] dark:text-[#CDD5D8]">
            <p className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
              Transactional Outbox Record Created
            </p>
            <p className="text-[11px] mt-0.5">
              Confirmation event has been enqueued to {booking.contactEmail}. Use 'Check Outbox' to refresh status.
            </p>
          </div>
        )}
      </Card>

      {/* Navigation Actions */}
      <div className="flex flex-col sm:flex-row gap-3 justify-center sm:justify-end pt-2">
        <Link to={`/my-bookings/${bookingId}`}>
          <Button type="button" variant="outline" className="w-full sm:w-auto text-xs py-2.5 px-5 font-bold">
            View Complete Stay Timeline
          </Button>
        </Link>
        <button
          type="button"
          onClick={handleGoToBookings}
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] hover:bg-[#15232d] dark:hover:bg-[#a66a45] transition-all cursor-pointer shadow-xs"
        >
          My Bookings →
        </button>
      </div>
    </main>
  );
}

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import { Search, Lock, AlertTriangle, CheckCircle2, XCircle, Clock, AlertCircle } from 'lucide-react';

const DEV_EMAIL_SIMULATED = import.meta.env.DEV && (import.meta.env.VITE_EMAIL_PROVIDER === 'console' || !import.meta.env.VITE_EMAIL_PROVIDER);

export default function BookingConfirmationPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Fetch authoritative booking details from server — never trust Razorpay callback alone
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
    // Poll every 4s while payment is still PENDING — stops automatically on CONFIRMED/CANCELLED
    refetchInterval: (query) => {
      const b = query.state.data?.data;
      if (!b) return false;
      // Stop polling on terminal states
      const terminalStatuses = ['CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED'];
      return terminalStatuses.includes(b.status) ? false : 4000;
    },
    // Don't show stale data from other pages
    staleTime: 0,
  });

  const booking = bookingData?.data;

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
              <Search className="w-8 h-8 text-[#B78A50]" />
            ) : is401 ? (
              <Lock className="w-8 h-8 text-[#B78A50]" />
            ) : (
              <AlertTriangle className="w-8 h-8 text-amber-600" />
            )
          }
          title={is404 ? 'Booking Not Found' : is401 ? 'Session Expired' : 'Unable to Load Booking'}
          description={
            errMsg ||
            (is401 ? 'Your session has expired. Please sign in again to view your booking.' : 'We could not retrieve your booking details. Please try again or contact lodge support.')
          }
          actionLabel={is401 ? 'Sign In Again' : 'Return to My Bookings'}
          actionTo={is401 ? '/login' : '/my-bookings'}
        />
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="text-xs text-[#B78A50] hover:underline font-medium"
        >
          {isFetching ? 'Refreshing...' : '↺ Retry loading booking'}
        </button>
      </div>
    );
  }

  // ── Derived state ─────────────────────────────────────────────────────────────
  const isConfirmed = booking.status === 'CONFIRMED';
  const isPending   = booking.status === 'PENDING';
  const isCancelled = booking.status === 'CANCELLED';
  const isExpired   = booking.status === 'EXPIRED';

  // Normalize dates
  const rawCheckIn  = booking.checkIn  || booking.checkInDate;
  const rawCheckOut = booking.checkOut || booking.checkOutDate;
  const formatDateStr = (val) => {
    if (!val) return 'N/A';
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const d = new Date(val);
    return isNaN(d.getTime()) ? 'N/A' : d.toISOString().split('T')[0];
  };
  const checkInStr  = formatDateStr(rawCheckIn);
  const checkOutStr = formatDateStr(rawCheckOut);
  const nights = booking.nights || (
    checkInStr !== 'N/A' && checkOutStr !== 'N/A'
      ? Math.max(1, Math.round((new Date(`${checkOutStr}T00:00:00Z`).getTime() - new Date(`${checkInStr}T00:00:00Z`).getTime()) / 86400000))
      : 1
  );

  const roomsList = booking.rooms || booking.bookingRooms || [];

  const handleGoToBookings = () => {
    queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    navigate('/my-bookings');
  };

  // ── Status Banner ─────────────────────────────────────────────────────────────
  const renderStatusBanner = () => {
    if (isConfirmed) {
      return (
        <Card className="p-8 text-center space-y-4 border-emerald-200 bg-gradient-to-br from-emerald-50 to-[#FAF8F4] shadow-xl">
          <div
            className="w-20 h-20 rounded-full bg-[#23473D] text-[#FAF8F4] flex items-center justify-center mx-auto shadow-xl shadow-[#23473D]/25 select-none"
          >
            <CheckCircle2 className="w-10 h-10 text-[#FAF8F4]" />
          </div>
          <div>
            <span className="text-xs font-bold text-[#B78A50] uppercase tracking-widest block">
              Reservation Confirmed
            </span>
            <h1 className="text-3xl font-extrabold text-[#252A27] font-serif mt-1">
              Booking #{booking.bookingNumber}
            </h1>
            <p className="text-sm text-[#717A74] max-w-md mx-auto mt-2 leading-relaxed">
              Your payment has been verified and your physical room reservation is locked. Safe travels!
            </p>
            {DEV_EMAIL_SIMULATED && (
              <p className="text-[10px] text-[#B78A50] mt-2 italic opacity-75">
                Demo mode: email notifications are simulated (console only).
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={handleGoToBookings}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-[#23473D] text-[#FAF8F4] hover:bg-[#19342C] transition-all"
            >
              View My Bookings
            </button>
            <Link to="/">
              <Button type="button" variant="outline" className="text-xs py-2.5 px-6 font-bold">
                Return to Homepage
              </Button>
            </Link>
          </div>
        </Card>
      );
    }

    if (isPending) {
      return (
        <Card className="p-8 text-center space-y-4 border-amber-200 bg-amber-50/50 shadow-md">
          <div
            role="img"
            aria-label="Payment processing"
            className="w-16 h-16 border-4 border-[#B78A50] border-t-transparent rounded-full animate-spin mx-auto"
          />
          <div>
            <Badge variant="gold">Payment Under Verification</Badge>
            <h1 className="text-2xl font-bold text-[#252A27] font-serif mt-2">
              Confirming Your Reservation…
            </h1>
            <p className="text-xs text-[#717A74] max-w-md mx-auto mt-2 leading-relaxed">
              Your payment is being verified with our payment gateway. This page refreshes automatically — please do not close this tab.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="text-xs py-2 px-5"
          >
            {isFetching ? '⏳ Checking...' : '↺ Check Status Now'}
          </Button>
          <Alert type="info" message="If this screen persists for more than a minute, please check My Bookings or contact lodge support with your booking reference." />
        </Card>
      );
    }

    if (isCancelled) {
      return (
        <Card className="p-8 text-center space-y-4 border-rose-200 bg-rose-50/50 shadow-md">
          <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <XCircle className="w-8 h-8 text-rose-600" />
          </div>
          <div>
            <BookingStatusBadge status="CANCELLED" type="booking" />
            <h1 className="text-2xl font-bold text-[#252A27] font-serif mt-2">Reservation Cancelled</h1>
            <p className="text-xs text-[#717A74] max-w-md mx-auto mt-2">
              This reservation was cancelled. If a payment was captured, refund details are available in your booking history.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button type="button" onClick={handleGoToBookings} className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-[#23473D] text-[#FAF8F4] hover:bg-[#19342C] transition-all">
              View My Bookings
            </button>
            <Link to="/rooms">
              <Button type="button" variant="gold" className="text-xs py-2.5 px-6 font-bold">
                Search New Rooms →
              </Button>
            </Link>
          </div>
        </Card>
      );
    }

    if (isExpired) {
      return (
        <Card className="p-8 text-center space-y-4 border-slate-200 bg-slate-50 shadow-md">
          <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Clock className="w-8 h-8 text-slate-500" />
          </div>
          <div>
            <Badge variant="neutral">Hold Expired</Badge>
            <h1 className="text-2xl font-bold text-[#252A27] font-serif mt-2">Reservation Hold Expired</h1>
            <p className="text-xs text-[#717A74] max-w-md mx-auto mt-2">
              This reservation hold expired before payment was completed. No charge has been made. You may search for available rooms to create a new booking.
            </p>
          </div>
          <Link to="/rooms">
            <Button type="button" variant="gold" className="text-xs py-2.5 px-6 font-bold">
              Search Available Rooms →
            </Button>
          </Link>
        </Card>
      );
    }

    // Catch-all for any other status
    return (
      <Card className="p-8 text-center space-y-4 border-slate-200 bg-slate-50/50 shadow-md">
        <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-8 h-8 text-slate-600" />
        </div>
        <div>
          <BookingStatusBadge status={booking.status} type="booking" />
          <h1 className="text-2xl font-bold text-[#252A27] font-serif mt-2">Reservation Not Yet Confirmed</h1>
          <p className="text-xs text-[#717A74] max-w-md mx-auto mt-2">
            Status: <strong>{booking.status}</strong>. Please check My Bookings for the latest information or contact lodge support.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button type="button" variant="outline" onClick={() => refetch()} disabled={isFetching} className="text-xs py-2 px-5">
            {isFetching ? 'Refreshing...' : '↺ Refresh Status'}
          </Button>
          <button type="button" onClick={handleGoToBookings} className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-[#23473D] text-[#FAF8F4] hover:bg-[#19342C] transition-all">
            View My Bookings
          </button>
        </div>
      </Card>
    );
  };

  // ── Main render ───────────────────────────────────────────────────────────────
  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">

      {/* Confirmation State Banner */}
      {renderStatusBanner()}

      {/* Authoritative Booking Details Card — always shown */}
      <Card className="p-8 space-y-6 bg-[#FAF8F4] border border-[#EDE6DB] shadow-md">
        <div className="flex flex-wrap items-center justify-between border-b border-[#EDE6DB] pb-4 gap-3">
          <div>
            <span className="text-[10px] font-bold text-[#B78A50] uppercase tracking-widest">
              Reservation Summary
            </span>
            <h2 className="text-xl font-bold text-[#252A27] font-serif mt-0.5">
              Stay & Room Details
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <BookingStatusBadge status={booking.status} type="booking" />
            {booking.paymentState && (
              <BookingStatusBadge status={booking.paymentState} type="payment" />
            )}
          </div>
        </div>

        {/* Booking Reference */}
        <div className="p-3.5 bg-white rounded-xl border border-[#EDE6DB] flex items-center justify-between text-xs">
          <span className="text-[#717A74] font-semibold">Booking Reference</span>
          <span className="font-mono font-extrabold text-[#23473D] text-sm">#{booking.bookingNumber}</span>
        </div>

        {/* Reserved Rooms */}
        {roomsList.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-[#252A27] uppercase tracking-wider">
              Reserved Rooms ({roomsList.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {roomsList.map((r, idx) => {
                const roomNumber = r.roomNumber || r.room?.roomNumber || `${101 + idx}`;
                const roomName   = r.name       || r.room?.name       || `Room ${roomNumber}`;
                const typeName   = r.roomType?.name || r.room?.roomType?.name || 'Standard Room';
                const price      = r.pricePerNightSnapshot ?? r.pricePerNight ?? r.room?.pricePerNight ?? 0;
                return (
                  <div key={r.id || idx} className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-2 text-xs">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-mono font-bold text-[#23473D] bg-[#23473D]/10 px-2 py-0.5 rounded text-[11px]">
                          Room {roomNumber}
                        </span>
                        <p className="font-bold text-[#252A27] text-sm mt-1">{roomName}</p>
                        <p className="text-[11px] text-[#717A74]">{typeName}</p>
                      </div>
                    </div>
                    <div className="flex justify-between text-[#717A74] pt-2 border-t border-[#EDE6DB]/60 font-bold">
                      <span>Rate per Night:</span>
                      <span className="text-[#252A27]">{formatCurrency(price)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Stay Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-1">
            <p className="text-[#717A74] font-semibold uppercase text-[10px]">Check-In</p>
            <p className="font-bold text-[#23473D] text-sm">{checkInStr}</p>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-1">
            <p className="text-[#717A74] font-semibold uppercase text-[10px]">Check-Out</p>
            <p className="font-bold text-[#23473D] text-sm">{checkOutStr}</p>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-1">
            <p className="text-[#717A74] font-semibold uppercase text-[10px]">Duration</p>
            <p className="font-bold text-[#252A27] text-sm">{nights} {nights === 1 ? 'Night' : 'Nights'}</p>
          </div>
        </div>

        {/* Guest & Payment Summary */}
        <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-2.5 text-xs">
          <div className="flex justify-between items-center py-1 border-b border-[#EDE6DB]/60">
            <span className="text-[#717A74] font-semibold">Guest Name</span>
            <span className="font-bold text-[#252A27]">{booking.contactName}</span>
          </div>
          <div className="flex justify-between items-center py-1 border-b border-[#EDE6DB]/60">
            <span className="text-[#717A74] font-semibold">Contact Email</span>
            <span className="font-bold text-[#252A27] break-all">{booking.contactEmail}</span>
          </div>
          <div className="flex justify-between items-center py-1 border-b border-[#EDE6DB]/60">
            <span className="text-[#717A74] font-semibold">Contact Phone</span>
            <span className="font-bold text-[#252A27]">{booking.contactPhone}</span>
          </div>
          {booking.guestCount && (
            <div className="flex justify-between items-center py-1 border-b border-[#EDE6DB]/60">
              <span className="text-[#717A74] font-semibold">Total Guests</span>
              <span className="font-bold text-[#252A27]">{booking.guestCount}</span>
            </div>
          )}
          <div className="flex justify-between items-center pt-2 text-sm font-bold text-[#23473D]">
            <span>Total Booking Amount</span>
            <span className="text-xl font-black">{formatCurrency(booking.totalAmount)}</span>
          </div>
        </div>

        {/* Cancellation Policy Snapshot Terms */}
        {booking.cancellationPolicy && (
          <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[#EDE6DB]/60 pb-2">
              <span className="font-bold text-[#23473D] uppercase text-[11px] tracking-wider">
                Cancellation &amp; Refund Terms
              </span>
              <span className="text-[10px] text-[#717A74]">
                {booking.cancellationPolicy.isConfigured ? 'Policy Sealed' : 'Standard Terms'}
              </span>
            </div>
            {booking.cancellationPolicy.rules?.length > 0 ? (
              <div className="space-y-1.5">
                {booking.cancellationPolicy.rules.map((rule, idx) => (
                  <div key={idx} className="flex justify-between items-center text-[#252A27]">
                    <span>Cancel at least {rule.minHoursBeforeCheckIn} hours before check-in:</span>
                    <span className="font-bold text-[#23473D]">{rule.refundPercentage}% Refund</span>
                  </div>
                ))}
                <p className="text-[11px] text-[#717A74] pt-1 italic">
                  Check-in time is calculated in lodge local timezone (Asia/Kolkata).
                </p>
              </div>
            ) : (
              <p className="text-[#717A74] italic">
                Reservations are non-refundable once confirmed unless an authorized exception is approved.
              </p>
            )}
          </div>
        )}

        {/* Quick Actions */}
        <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center sm:justify-end">
          <Link to={`/my-bookings/${bookingId}`}>
            <Button type="button" variant="outline" className="w-full sm:w-auto text-xs py-2.5 px-5 font-bold">
              View Full Details
            </Button>
          </Link>
          <button
            type="button"
            onClick={handleGoToBookings}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold bg-[#B78A50] text-white hover:bg-[#A0743B] transition-all shadow-sm shadow-[#B78A50]/20"
          >
            My Bookings →
          </button>
        </div>
      </Card>
    </main>
  );
}

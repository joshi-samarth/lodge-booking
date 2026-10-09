import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';

export default function BookingConfirmationPage() {
  const { bookingId } = useParams();

  // Fetch authoritative booking details from server
  const {
    data: bookingData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['public-booking-details', bookingId],
    queryFn: () => bookingApi.getBookingDetails(bookingId),
    enabled: Boolean(bookingId),
    refetchInterval: (query) => {
      // Auto-poll every 3s if booking is PENDING (up to confirmation)
      const b = query.state.data?.data;
      return b && b.status === 'PENDING' ? 3000 : false;
    },
  });

  const booking = bookingData?.data;

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 space-y-6">
        <Skeleton variant="circle" className="mx-auto" />
        <Skeleton variant="text" className="max-w-md mx-auto h-8" />
        <Skeleton variant="card" count={2} />
      </div>
    );
  }

  if (isError || !booking) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <EmptyState
          icon="❓"
          title="Booking Record Not Found"
          description={error?.response?.data?.message || 'Unable to retrieve reservation details.'}
          actionLabel="Return to Homepage"
          actionTo="/"
        />
      </div>
    );
  }

  const isConfirmed = booking.status === 'CONFIRMED';
  const isPending = booking.status === 'PENDING';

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

  const nights = booking.nights || (
    checkInStr !== 'N/A' && checkOutStr !== 'N/A'
      ? Math.max(1, Math.round((new Date(`${checkOutStr}T00:00:00.000Z`).getTime() - new Date(`${checkInStr}T00:00:00.000Z`).getTime()) / (1000 * 60 * 60 * 24)))
      : 1
  );

  const roomsList = booking.rooms || booking.bookingRooms || [];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      {/* Confirmation State Banner */}
      {isConfirmed ? (
        <Card className="p-8 text-center space-y-4 border-emerald-200 bg-emerald-50/50 shadow-lg">
          <div className="w-20 h-20 rounded-full bg-[#23473D] text-[#FAF8F4] flex items-center justify-center mx-auto text-3xl font-bold shadow-xl shadow-[#23473D]/20">
            ✓
          </div>
          <div>
            <span className="text-xs font-bold text-[#B78A50] uppercase tracking-widest block">
              Reservation Confirmed &amp; Paid
            </span>
            <h1 className="text-3xl font-extrabold text-[#252A27] font-serif mt-1">
              Booking Confirmation #{booking.bookingNumber}
            </h1>
            <p className="text-xs text-[#717A74] max-w-md mx-auto mt-2 leading-relaxed">
              Thank you! Your payment has been verified and physical room reservation is locked. A confirmation record has been generated.
            </p>
          </div>
        </Card>
      ) : isPending ? (
        <Card className="p-8 text-center space-y-4 border-amber-200 bg-amber-50/50 shadow-md">
          <div className="w-16 h-16 border-4 border-[#23473D] border-t-transparent rounded-full animate-spin mx-auto" />
          <div>
            <Badge variant="gold">Processing Payment Confirmation</Badge>
            <h1 className="text-2xl font-bold text-[#252A27] font-serif mt-2">
              Payment Under Verification
            </h1>
            <p className="text-xs text-[#717A74] max-w-md mx-auto mt-2">
              Your payment is being verified by our gateway webhook. This page will update automatically once confirmed.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={() => refetch()} className="text-xs py-2 px-4">
            🔄 Refresh Booking Status
          </Button>
        </Card>
      ) : (
        <Card className="p-8 text-center space-y-4 border-red-200 bg-red-50/50 shadow-md">
          <div className="w-16 h-16 rounded-full bg-red-100 text-red-700 flex items-center justify-center mx-auto text-2xl font-bold">
            ⚠️
          </div>
          <div>
            <Badge variant="danger">Status: {booking.status}</Badge>
            <h1 className="text-2xl font-bold text-[#252A27] font-serif mt-2">
              Reservation Not Confirmed
            </h1>
            <p className="text-xs text-[#717A74] max-w-md mx-auto mt-2">
              This reservation hold is currently {booking.status.toLowerCase()}. You can search date availability to create a new reservation.
            </p>
          </div>
          <Link to="/rooms">
            <Button type="button" variant="gold" className="text-xs py-2.5 px-6 font-bold">
              Search Available Rooms →
            </Button>
          </Link>
        </Card>
      )}

      {/* Booking Details Breakdown Card */}
      <Card className="p-8 space-y-6 bg-[#FAF8F4] border border-[#EDE6DB] shadow-md">
        <div className="flex flex-wrap items-center justify-between border-b border-[#EDE6DB] pb-4 gap-2">
          <div>
            <span className="text-[10px] font-bold text-[#B78A50] uppercase tracking-widest">
              Authoritative Summary
            </span>
            <h2 className="text-xl font-bold text-[#252A27] font-serif">
              Stay &amp; Room Details
            </h2>
          </div>
          <Badge variant={isConfirmed ? 'forest' : 'gold'}>
            Status: {booking.status}
          </Badge>
        </div>

        {/* Physical Rooms Reserved */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-[#252A27] uppercase tracking-wider">
            Reserved Rooms ({roomsList.length})
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {roomsList.map((r, idx) => {
              const roomNumber = r.roomNumber || r.room?.roomNumber || `${101 + idx}`;
              const roomName = r.name || r.room?.name || `Physical Room ${roomNumber}`;
              const price = r.pricePerNightSnapshot ?? r.pricePerNight ?? r.room?.pricePerNight ?? 0;
              return (
                <div
                  key={r.id || idx}
                  className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#23473D] bg-[#23473D]/10 px-2 py-0.5 rounded">
                      Room {roomNumber}
                    </span>
                    <span className="font-bold text-[#252A27]">{roomName}</span>
                  </div>
                  <div className="flex justify-between text-[#717A74] pt-1 border-t border-[#EDE6DB]/60">
                    <span>Nightly Rate:</span>
                    <span className="font-bold text-[#252A27]">{formatCurrency(price)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Stay Parameters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-1">
            <p className="text-[#717A74] font-semibold">Check-In Date</p>
            <p className="font-bold text-[#23473D] text-sm">{checkInStr}</p>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-1">
            <p className="text-[#717A74] font-semibold">Check-Out Date</p>
            <p className="font-bold text-[#23473D] text-sm">{checkOutStr}</p>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-1">
            <p className="text-[#717A74] font-semibold">Total Duration</p>
            <p className="font-bold text-[#252A27] text-sm">{nights} {nights === 1 ? 'Night' : 'Nights'}</p>
          </div>
        </div>

        {/* Guest Contact & Paid Amount */}
        <div className="p-4 bg-white rounded-2xl border border-[#EDE6DB] space-y-3 text-xs">
          <div className="flex justify-between items-center py-1 border-b border-[#EDE6DB]/60">
            <span className="text-[#717A74] font-semibold">Guest Name:</span>
            <span className="font-bold text-[#252A27]">{booking.contactName}</span>
          </div>
          <div className="flex justify-between items-center py-1 border-b border-[#EDE6DB]/60">
            <span className="text-[#717A74] font-semibold">Contact Email:</span>
            <span className="font-bold text-[#252A27]">{booking.contactEmail}</span>
          </div>
          <div className="flex justify-between items-center py-1 border-b border-[#EDE6DB]/60">
            <span className="text-[#717A74] font-semibold">Contact Phone:</span>
            <span className="font-bold text-[#252A27]">{booking.contactPhone}</span>
          </div>
          <div className="flex justify-between items-center pt-2 text-sm font-bold text-[#23473D]">
            <span>Total Booking Amount:</span>
            <span className="text-xl font-black">{formatCurrency(booking.totalAmount)}</span>
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-2 flex justify-center">
          <Link to="/">
            <Button type="button" variant="gold" className="py-3 px-8 text-xs font-bold uppercase tracking-wider">
              Return to Homepage →
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LogIn, LogOut, BedDouble, UserPlus, Wallet, ChevronRight } from 'lucide-react';
import { bookingApi } from '../../api/booking.api.js';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import { getTodayDateString } from '../../utils/dateValidation.js';

const formatInr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

function useBookingList(key, params) {
  return useQuery({
    queryKey: ['front-desk', key, params],
    queryFn: () => bookingApi.getAdminBookings({ limit: 50, ...params }),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });
}

function BookingRow({ booking, onOpen }) {
  const rooms = (booking.roomsSummary || []).map((r) => `#${r.roomNumber}`).join(', ');
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(booking.id)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-[#F0EBE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] dark:hover:bg-[#243640]"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-semibold">
            <span className="truncate">{booking.customer?.name || 'Guest'}</span>
            {booking.source === 'WALK_IN' && (
              <span className="rounded bg-[#B77952]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#B77952] dark:text-[#D79B72]">
                Walk-in
              </span>
            )}
            {booking.paymentState === 'PAY_AT_DESK' && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                Payment due
              </span>
            )}
          </span>
          <span className="block truncate text-xs text-[#38444B] dark:text-[#CDD5D8]">
            {rooms || 'No rooms'} · {booking.checkIn} → {booking.checkOut} · {booking.customer?.phone || 'no phone'}
          </span>
        </span>
        <BookingStatusBadge type="stay" status={booking.stayStatus || 'NOT_CHECKED_IN'} />
        <ChevronRight className="h-4 w-4 shrink-0 text-[#C7B6A0]" aria-hidden="true" />
      </button>
    </li>
  );
}

function BookingListCard({ title, Icon, query, emptyText, filterFn, onOpen }) {
  const bookings = (query.data?.data || []).filter(filterFn || (() => true));
  return (
    <Card
      header={
        <span className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-[#B77952]" aria-hidden="true" /> {title}
          </span>
          <span className="rounded-full bg-[#F0EBE4] px-2 py-0.5 text-xs font-bold dark:bg-[#243640]">
            {query.isLoading ? '…' : bookings.length}
          </span>
        </span>
      }
    >
      {query.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : query.isError ? (
        <p className="text-sm text-rose-600">Could not load this list.</p>
      ) : bookings.length === 0 ? (
        <p className="text-sm text-[#38444B] dark:text-[#CDD5D8]">{emptyText}</p>
      ) : (
        <ul className="-mx-3 divide-y divide-[#DCD7CF]/60 dark:divide-[#40515A]/60">
          {bookings.map((b) => (
            <BookingRow key={b.id} booking={b} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Receptionist home: today's arrivals and departures, guests in house, and walk-ins still to be paid. */
export default function FrontDeskPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const today = getTodayDateString('Asia/Kolkata');

  const arrivals = useBookingList('arrivals', { filter: 'todayArrivals' });
  const departures = useBookingList('departures', { filter: 'todayDepartures' });
  const inHouse = useBookingList('in-house', { filter: 'currentlyCheckedIn' });
  const walkIns = useBookingList('walk-ins', { source: 'WALK_IN', status: 'CONFIRMED' });

  const openBooking = (id) => navigate(`/admin/bookings/${id}`);
  const unpaid = (walkIns.data?.data || []).filter((b) => b.paymentState === 'PAY_AT_DESK');
  const unpaidTotal = unpaid.reduce((sum, b) => sum + Number(b.totalAmount || 0), 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Front desk"
        subtitle={`Good to see you${user?.name ? `, ${user.name.split(' ')[0]}` : ''}. Lodge date: ${today}.`}
        action={
          <Button className="gap-2" onClick={() => navigate('/admin/walk-in')}>
            <UserPlus className="h-4 w-4" aria-hidden="true" /> New walk-in booking
          </Button>
        }
      />

      {unpaid.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <Wallet className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="flex-1">
            <strong>{unpaid.length}</strong> walk-in booking{unpaid.length === 1 ? '' : 's'} still to be paid ({formatInr(unpaidTotal)}). Guests cannot check out until payment is recorded.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BookingListCard
          title="Arriving today"
          Icon={LogIn}
          query={arrivals}
          filterFn={(b) => b.status === 'CONFIRMED' && b.stayStatus === 'NOT_CHECKED_IN'}
          emptyText="No more arrivals expected today."
          onOpen={openBooking}
        />
        <BookingListCard
          title="Departing today"
          Icon={LogOut}
          query={departures}
          emptyText="No check-outs due today."
          onOpen={openBooking}
        />
        <BookingListCard
          title="In house"
          Icon={BedDouble}
          query={inHouse}
          emptyText="No guests are checked in right now."
          onOpen={openBooking}
        />
        <BookingListCard
          title="Walk-ins awaiting payment"
          Icon={Wallet}
          query={walkIns}
          filterFn={(b) => b.paymentState === 'PAY_AT_DESK'}
          emptyText="All walk-in bookings are paid."
          onOpen={openBooking}
        />
      </div>
    </div>
  );
}

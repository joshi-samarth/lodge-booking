import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { getTodayDateString } from '../../utils/dateValidation.js';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';

export default function MyBookingsPage() {
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const todayStr = useMemo(() => getTodayDateString('Asia/Kolkata'), []);

  // Map active filter to backend API status query param if applicable
  const backendStatusParam = useMemo(() => {
    if (['PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED'].includes(activeFilter)) {
      return activeFilter;
    }
    return undefined;
  }, [activeFilter]);

  // 1. Fetch Lodge info for property name
  const { data: lodgeData } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodgeName = lodgeData?.name || 'Lodge Stay';

  // 2. Fetch Customer Bookings list
  const {
    data: bookingsData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['my-bookings', page, backendStatusParam],
    queryFn: () => bookingApi.getUserBookings({ page, limit: 10, status: backendStatusParam }),
  });

  const pagination = bookingsData?.pagination;

  // Filter derived categories (UPCOMING vs PAST) in-memory if requested
  const filteredBookings = useMemo(() => {
    const rawBookings = bookingsData?.data || [];
    if (activeFilter === 'UPCOMING') {
      return rawBookings.filter((b) => b.checkIn >= todayStr && b.status !== 'CANCELLED');
    }
    if (activeFilter === 'PAST') {
      return rawBookings.filter((b) => b.checkOut < todayStr || b.status === 'COMPLETED');
    }
    return rawBookings;
  }, [bookingsData?.data, activeFilter, todayStr]);

  const filterTabs = [
    { key: 'ALL', label: 'All Stays' },
    { key: 'UPCOMING', label: 'Upcoming' },
    { key: 'CONFIRMED', label: 'Confirmed' },
    { key: 'PENDING', label: 'Awaiting Payment' },
    { key: 'PAST', label: 'Past Stays' },
    { key: 'CANCELLED', label: 'Cancelled' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <PageHeader
        title="My Reservations"
        subtitle="View and manage your physical room stay reservations."
      />

      {/* Filter Tabs Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#EDE6DB]">
        {filterTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveFilter(tab.key);
              setPage(1);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeFilter === tab.key
                ? 'bg-[#23473D] text-[#FAF8F4] shadow-md'
                : 'bg-white text-[#717A74] hover:text-[#252A27] border border-[#EDE6DB]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Bookings Grid */}
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton variant="card" count={3} />
        </div>
      ) : isError ? (
        <EmptyState
          icon="⚠️"
          title="Could Not Load Bookings"
          description={error?.response?.data?.message || 'Unable to retrieve your reservation history.'}
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          icon="🧳"
          title={activeFilter === 'ALL' ? "You Haven't Made Any Reservations Yet" : 'No Bookings Match This Filter'}
          description={
            activeFilter === 'ALL'
              ? 'Explore our comfortable physical rooms and select your stay dates.'
              : 'Try selecting a different filter tab above to view your other stays.'
          }
          actionLabel="Explore Rooms &amp; Rates"
          actionTo="/rooms"
        />
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((booking) => {
            const roomsList = booking.roomsSummary || [];
            const checkInFormatted = booking.checkIn;
            const checkOutFormatted = booking.checkOut;

            return (
              <Card key={booking.id} hoverable className="p-6 space-y-4 border-[#EDE6DB] bg-[#FAF8F4]">
                {/* Header Row */}
                <div className="flex flex-wrap items-center justify-between border-b border-[#EDE6DB]/60 pb-3 gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-base">🏡</span>
                    <div>
                      <h3 className="font-bold text-[#252A27] text-base font-serif">
                        {lodgeName} — <span className="text-[#23473D] font-mono">#{booking.bookingNumber}</span>
                      </h3>
                      <p className="text-[11px] text-[#717A74]">
                        Booked on {new Date(booking.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <BookingStatusBadge status={booking.status} type="booking" />
                  </div>
                </div>

                {/* Content Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {/* Stay Dates */}
                  <div className="p-3 bg-white rounded-xl border border-[#EDE6DB] space-y-1">
                    <p className="text-[#717A74] font-semibold text-[10px] uppercase">Stay Range</p>
                    <p className="font-bold text-[#23473D]">
                      {checkInFormatted} → {checkOutFormatted}
                    </p>
                    <p className="text-[#717A74]">{booking.nights} {booking.nights === 1 ? 'Night' : 'Nights'}</p>
                  </div>

                  {/* Reserved Rooms */}
                  <div className="p-3 bg-white rounded-xl border border-[#EDE6DB] space-y-1 md:col-span-2 flex flex-col justify-between">
                    <div>
                      <p className="text-[#717A74] font-semibold text-[10px] uppercase">Reserved Physical Rooms ({roomsList.length})</p>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {roomsList.map((r, idx) => (
                          <span key={idx} className="font-mono text-[11px] font-bold text-[#23473D] bg-[#23473D]/10 px-2 py-0.5 rounded">
                            Room {r.roomNumber} ({r.roomType || r.name})
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between border-t border-[#EDE6DB]/60 pt-2 mt-2">
                      <span className="text-[#717A74] font-medium">Total Amount:</span>
                      <span className="text-base font-black text-[#23473D]">
                        {formatCurrency(booking.totalAmount)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Link */}
                <div className="pt-2 flex justify-end">
                  <Link to={`/my-bookings/${booking.id}`}>
                    <Button type="button" variant="gold" className="text-xs py-2 px-5 font-bold">
                      View Reservation Details →
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t border-[#EDE6DB]">
          <span className="text-xs text-[#717A74]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.totalItems} reservations)
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="text-xs py-1.5 px-3"
            >
              ← Prev
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="text-xs py-1.5 px-3"
            >
              Next →
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

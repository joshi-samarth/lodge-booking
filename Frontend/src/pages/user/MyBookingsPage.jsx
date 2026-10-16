import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import { Hotel, CheckCircle2, Clock, Award, AlertTriangle, RefreshCw, BedDouble, Building } from 'lucide-react';

const FILTER_TABS = [
  { key: 'ALL',       label: 'All Stays',       backendStatus: undefined },
  { key: 'CONFIRMED', label: 'Confirmed',        backendStatus: 'CONFIRMED' },
  { key: 'PENDING',   label: 'Awaiting Payment', backendStatus: 'PENDING' },
  { key: 'COMPLETED', label: 'Completed',        backendStatus: 'COMPLETED' },
  { key: 'CANCELLED', label: 'Cancelled',        backendStatus: 'CANCELLED' },
];

/**
 * Derive a human-readable stay category from backend-authoritative stayStatus.
 * Never infer CHECKED_IN from dates — only use stayStatus field.
 */
function getStayCategoryLabel(booking) {
  const ss = booking.stayStatus || booking.checkInStatus;
  if (ss === 'CHECKED_IN')  return 'Currently Staying';
  if (ss === 'CHECKED_OUT') return 'Checked Out';
  if (ss === 'NO_SHOW')     return 'No-Show';
  return null;
}

/**
 * Determine the urgency / highlight level for a booking card.
 */
function getBookingUrgency(booking) {
  const ss = booking.stayStatus;
  if (ss === 'CHECKED_IN') return 'staying';
  if (booking.status === 'PENDING') return 'pending';
  if (ss === 'NO_SHOW') return 'noshow';
  return 'default';
}

// ── Summary Statistics Bar ────────────────────────────────────────────────────
function SummaryBar({ bookings }) {
  const counts = useMemo(() => {
    const all = bookings || [];
    return {
      staying:   all.filter((b) => b.stayStatus === 'CHECKED_IN').length,
      confirmed: all.filter((b) => b.status === 'CONFIRMED' && b.stayStatus !== 'CHECKED_IN').length,
      pending:   all.filter((b) => b.status === 'PENDING').length,
      completed: all.filter((b) => b.status === 'COMPLETED').length,
    };
  }, [bookings]);

  if (!bookings?.length) return null;

  const items = [
    { label: 'Currently Staying', value: counts.staying, Icon: Hotel, color: 'text-[#1F3442] dark:text-[#F7F5F0] bg-[#F0EBE4] dark:bg-[#243640]', show: counts.staying > 0 },
    { label: 'Confirmed',         value: counts.confirmed, Icon: CheckCircle2,  color: 'text-[#1EAA64] bg-[#1EAA64]/10' },
    { label: 'Awaiting Payment',  value: counts.pending,  Icon: Clock,  color: 'text-[#F59E0B] bg-[#F59E0B]/10' },
    { label: 'Completed Stays',   value: counts.completed, Icon: Award, color: 'text-[#3B82F6] bg-[#3B82F6]/10' },
  ].filter((item) => item.show !== false);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {items.map((item) => (
        <div key={item.label} className={`rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-4 text-center ${item.color}`}>
          <p className="text-2xl font-bold">{item.value}</p>
          <p className="text-[11px] font-semibold mt-0.5 opacity-80 inline-flex items-center justify-center gap-1.5 w-full">
            <item.Icon className="w-3.5 h-3.5" />
            <span>{item.label}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

export default function MyBookingsPage() {
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const activeTab = FILTER_TABS.find((t) => t.key === activeFilter) || FILTER_TABS[0];

  // 1. Fetch lodge name
  const { data: lodgeData } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
    staleTime: 5 * 60 * 1000,
  });
  const lodgeName = lodgeData?.name || 'Lodge Stay';

  // 2. Fetch customer bookings — poll for PENDING holds (check if any exist)
  const {
    data: bookingsData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['my-bookings', page, activeTab.backendStatus],
    queryFn: () =>
      bookingApi.getUserBookings({ page, limit: 10, status: activeTab.backendStatus }),
    // Poll every 8s if showing PENDING tab or if we're on the ALL tab
    refetchInterval: (query) => {
      const bookings = query.state.data?.data || [];
      const hasPending = bookings.some((b) => b.status === 'PENDING');
      return hasPending ? 8000 : false;
    },
  });

  const pagination = bookingsData?.pagination;
  const allBookings = bookingsData?.data || [];

  const filteredBookings = useMemo(() => {
    if (activeFilter === 'ALL') return allBookings;
    return allBookings; // Backend already filters by status
  }, [allBookings, activeFilter]);

  const handleTabChange = (key) => {
    setActiveFilter(key);
    setPage(1);
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <PageHeader
          title="My Reservations"
          subtitle="View and manage your physical room stay reservations."
        />
        <button
          type="button"
          onClick={handleRefresh}
          className="text-xs text-[#B78A50] hover:underline font-semibold self-start sm:self-center"
          aria-label="Refresh bookings list"
        >
          ↺ Refresh
        </button>
      </div>

      {/* Summary Bar (only on ALL tab with data) */}
      {activeFilter === 'ALL' && !isLoading && filteredBookings.length > 0 && (
        <SummaryBar bookings={filteredBookings} />
      )}

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Booking status filter"
        className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#DCD7CF] dark:border-[#40515A]"
      >
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={activeFilter === tab.key}
            type="button"
            onClick={() => handleTabChange(tab.key)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer focus:outline-none ${
              activeFilter === tab.key
                ? 'bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20] shadow-xs'
                : 'bg-white dark:bg-[#1B2A32] text-[#38444B] dark:text-[#CDD5D8] hover:bg-[#F0EBE4] dark:hover:bg-[#243640] border border-[#DCD7CF] dark:border-[#40515A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Booking List */}
      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton variant="card" count={3} />
        </div>
      ) : isError ? (
        <div className="space-y-3">
          <EmptyState
            icon={<AlertTriangle className="w-8 h-8 text-amber-600" />}
            title="Could Not Load Bookings"
            description={error?.response?.data?.message || 'Unable to retrieve your reservation history.'}
          />
          <div className="text-center">
            <button
              type="button"
              onClick={() => refetch()}
              className="text-xs text-[#B78A50] hover:underline font-semibold inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Try Again
            </button>
          </div>
        </div>
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          icon={<BedDouble className="w-8 h-8 text-[#B78A50]" />}
          title={
            activeFilter === 'ALL'
              ? "You Haven't Made Any Reservations Yet"
              : `No ${activeTab.label} Bookings`
          }
          description={
            activeFilter === 'ALL'
              ? 'Explore our comfortable rooms and select your stay dates to get started.'
              : 'Try a different filter above to view your other stays.'
          }
          actionLabel="Explore Rooms & Rates"
          actionTo="/rooms"
        />
      ) : (
        <div className="space-y-4" role="list" aria-label="Your bookings">
          {filteredBookings.map((booking) => {
            const roomsList = booking.roomsSummary || [];
            const stayCat   = getStayCategoryLabel(booking);
            const urgency   = getBookingUrgency(booking);
            const isStaying = urgency === 'staying';
            const isPendingB = urgency === 'pending';
            const isNoShow  = urgency === 'noshow';

            // Card border styling by urgency
            const cardBorder = isStaying
              ? 'border-[#B77952] ring-2 ring-[#B77952]/20'
              : isPendingB
              ? 'border-amber-400 ring-1 ring-amber-300/40'
              : isNoShow
              ? 'border-rose-300'
              : 'border-[#DCD7CF] dark:border-[#40515A]';

            return (
              <Card
                key={booking.id}
                hoverable
                role="listitem"
                className={`p-0 overflow-hidden border bg-white dark:bg-[#1B2A32] text-[#1F3442] dark:text-[#F7F5F0] transition-all ${cardBorder}`}
              >
                {/* Currently Staying Banner */}
                {isStaying && (
                  <div className="flex items-center gap-2.5 px-5 py-3 bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20]">
                    <Hotel className="w-4 h-4" />
                    <span className="text-xs font-bold tracking-wide">CURRENTLY STAYING</span>
                    <span className="ml-auto text-[10px] opacity-75 font-medium">Guest checked in</span>
                  </div>
                )}

                {/* Awaiting Payment Banner */}
                {isPendingB && (
                  <div className="flex items-center gap-2.5 px-5 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800">
                    <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                      Awaiting Payment — hold expires soon
                    </span>
                    {booking.expiresAt && (
                      <span className="ml-auto text-[10px] text-amber-600 dark:text-amber-400 font-mono font-bold">
                        Expires: {new Date(booking.expiresAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                )}

                <div className="p-5 space-y-4">
                  {/* Header Row */}
                  <div className="flex flex-wrap items-start justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3 gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#F0EBE4] dark:bg-[#243640] flex items-center justify-center font-bold text-xs text-[#1F3442] dark:text-[#D79B72]">
                        <Building className="w-4 h-4 text-[#B77952]" />
                      </div>
                      <div>
                        <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">
                          {lodgeName} —{' '}
                          <span className="text-[#1F3442] dark:text-[#F7F5F0] font-mono">#{booking.bookingNumber}</span>
                        </h3>
                        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                          Booked on{' '}
                          {new Date(booking.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                    </div>

                    {/* Status Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      <BookingStatusBadge status={booking.status} type="booking" />
                      {booking.paymentState && (
                        <BookingStatusBadge status={booking.paymentState} type="payment" />
                      )}
                      {booking.stayStatus && booking.stayStatus !== 'NOT_CHECKED_IN' && (
                        <BookingStatusBadge status={booking.stayStatus} type="stay" />
                      )}
                      {booking.status === 'CANCELLED' && booking.refundStatus && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            booking.refundStatus === 'SUCCESS' || booking.refundStatus === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : booking.refundStatus === 'FAILED'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {booking.refundStatus === 'SUCCESS' || booking.refundStatus === 'COMPLETED'
                            ? `Refunded ${booking.refundAmount ? `₹${Number(booking.refundAmount).toLocaleString('en-IN')}` : ''}`
                            : booking.refundStatus === 'FAILED'
                            ? 'Refund Failed'
                            : 'Refund Processing'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Content Row */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    {/* Stay Dates */}
                    <div className="p-3 bg-sand-light/40 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-1">
                      <p className="text-slate dark:text-slate-light font-semibold text-[10px] uppercase">Stay Range</p>
                      <p className="font-bold text-navy dark:text-ivory">
                        {booking.checkIn} → {booking.checkOut}
                      </p>
                      <p className="text-slate dark:text-slate-light">
                        {booking.nights} {booking.nights === 1 ? 'Night' : 'Nights'}
                      </p>
                      {stayCat && (
                        <p className="text-[10px] font-bold text-copper dark:text-copper-light uppercase mt-1">{stayCat}</p>
                      )}
                    </div>

                    {/* Room Details */}
                    <div className="p-3 bg-sand-light/40 dark:bg-navy-900/60 rounded-xl border border-border dark:border-navy-700 space-y-1 md:col-span-2 flex flex-col justify-between">
                      <div>
                        <p className="text-slate dark:text-slate-light font-semibold text-[10px] uppercase">
                          Reserved Rooms ({roomsList.length})
                        </p>
                        <div className="flex flex-wrap gap-2 mt-1">
                          {roomsList.length > 0 ? (
                            roomsList.map((r, idx) => (
                              <span
                                key={idx}
                                className="font-mono text-[11px] font-bold text-navy dark:text-copper-light bg-navy/10 dark:bg-copper/10 px-2 py-0.5 rounded"
                              >
                                Room {r.roomNumber} ({r.roomType || r.roomName || 'Room'})
                              </span>
                            ))
                          ) : (
                            <span className="text-slate dark:text-slate-light italic">No room details available</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between border-t border-border/60 dark:border-navy-700/60 pt-2 mt-2">
                        <span className="text-slate dark:text-slate-light font-medium">Total Amount:</span>
                        <span className="text-base font-bold text-navy dark:text-copper-light">
                          {formatCurrency(booking.totalAmount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="pt-1 flex justify-end">
                    <Link to={`/my-bookings/${booking.id}`}>
                      <Button
                        type="button"
                        variant={isStaying ? 'primary' : 'gold'}
                        className="text-xs py-2 px-5 font-bold"
                        aria-label={`View details for booking ${booking.bookingNumber}`}
                      >
                        {isStaying ? 'View Stay Details →' : 'View Reservation Details →'}
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <nav
          aria-label="Booking list pagination"
          className="flex items-center justify-between pt-4 border-t border-[#EDE6DB]"
        >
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
              aria-label="Previous page"
            >
              ← Prev
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="text-xs py-1.5 px-3"
              aria-label="Next page"
            >
              Next →
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}

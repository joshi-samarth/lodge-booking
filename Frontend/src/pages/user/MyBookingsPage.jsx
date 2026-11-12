import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatTime, formatDate } from '../../utils/formatDateTime.js';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import Badge from '../../components/ui/Badge.jsx';
import {
  Hotel,
  CheckCircle2,
  Clock,
  Award,
  AlertTriangle,
  RefreshCw,
  BedDouble,
  Building,
  Calendar,
  DollarSign,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
  Sparkles,
  FileDown,
  Loader2,
} from 'lucide-react';


const FILTER_TABS = [
  { key: 'ALL', label: 'All Stays', backendStatus: undefined },
  { key: 'CONFIRMED', label: 'Upcoming / Confirmed', backendStatus: 'CONFIRMED' },
  { key: 'COMPLETED', label: 'Completed Stays', backendStatus: 'COMPLETED' },
  { key: 'CANCELLED', label: 'Past & Refunds', backendStatus: 'CANCELLED' },
  { key: 'PENDING', label: 'Awaiting Payment', backendStatus: 'PENDING' },
];

/**
 * Derive a human-readable stay category from backend-authoritative stayStatus.
 * Never infer CHECKED_IN from dates — only use stayStatus field.
 */
function getStayCategoryLabel(booking) {
  const ss = booking.stayStatus || booking.checkInStatus;
  if (ss === 'CHECKED_IN') return 'Currently Staying';
  if (ss === 'CHECKED_OUT') return 'Checked Out';
  if (ss === 'NO_SHOW') return 'No-Show';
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
      staying: all.filter((b) => b.stayStatus === 'CHECKED_IN').length,
      confirmed: all.filter((b) => b.status === 'CONFIRMED' && b.stayStatus !== 'CHECKED_IN').length,
      pending: all.filter((b) => b.status === 'PENDING').length,
      completed: all.filter((b) => b.status === 'COMPLETED').length,
      cancelled: all.filter((b) => b.status === 'CANCELLED').length,
    };
  }, [bookings]);

  if (!bookings?.length) return null;

  const items = [
    { label: 'Currently Staying', value: counts.staying, Icon: Hotel, color: 'text-[#1F3442] dark:text-[#F7F5F0] bg-[#F7F5F0] dark:bg-[#243640]', show: counts.staying > 0 },
    { label: 'Confirmed Stays', value: counts.confirmed, Icon: CheckCircle2, color: 'text-[#1EAA64] bg-[#1EAA64]/10' },
    { label: 'Completed Stays', value: counts.completed, Icon: Award, color: 'text-[#3B82F6] bg-[#3B82F6]/10' },
    { label: 'Past & Cancelled', value: counts.cancelled, Icon: RotateCcw, color: 'text-[#B77952] bg-[#B77952]/10', show: counts.cancelled > 0 },
    { label: 'Awaiting Payment', value: counts.pending, Icon: Clock, color: 'text-[#F59E0B] bg-[#F59E0B]/10', show: counts.pending > 0 },
  ].filter((item) => item.show !== false);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {items.map((item) => (
        <div key={item.label} className={`rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-4 text-center ${item.color}`}>
          <p className="text-2xl font-bold font-serif">{item.value}</p>
          <p className="text-[11px] font-semibold mt-0.5 opacity-90 inline-flex items-center justify-center gap-1.5 w-full">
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
  const [downloadingId, setDownloadingId] = useState(null);

  const handleDownloadPdf = async (e, bookingId, bookingNumber) => {
    e.preventDefault();
    e.stopPropagation();
    setDownloadingId(bookingId);
    try {
      await bookingApi.downloadConfirmationPdf(bookingId, bookingNumber);
    } catch (err) {
      alert(
        err?.response?.data?.message ||
        err?.message ||
        'Unable to download booking confirmation PDF. Please try again.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  // 1. Fetch lodge info
  const { data: lodgeData } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
    staleTime: 5 * 60 * 1000,
  });
  const lodgeName = lodgeData?.name || 'City Lodge Sanctuary';

  // 2. Fetch customer bookings — poll for PENDING holds
  const {
    data: bookingsData,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['my-bookings', page, activeTab.backendStatus],
    queryFn: () =>
      bookingApi.getUserBookings({ page, limit: 10, status: activeTab.backendStatus }),
    refetchInterval: (query) => {
      const bookings = query.state.data?.data || [];
      // Only poll for holds that can still be paid: an expired PENDING hold never changes on its own
      const now = Date.now();
      const hasLivePending = bookings.some(
        (b) => b.status === 'PENDING' && (!b.expiresAt || new Date(b.expiresAt).getTime() > now)
      );
      return hasLivePending ? 8000 : false;
    },
  });

  const pagination = bookingsData?.pagination;
  const filteredBookings = bookingsData?.data || [];

  const handleTabChange = (key) => {
    setActiveFilter(key);
    setPage(1);
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Page Header (Screen 13) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DCD7CF] dark:border-[#40515A] pb-6">
        <div>
          <span className="text-xs font-bold text-[#B77952] dark:text-[#D79B72] uppercase tracking-widest flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Guest Reservations
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight mt-1">
            My Reservations &amp; Stay History
          </h1>
          <p className="text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] mt-1">
            Review active room bookings, historical stays, and real-time refund transaction statuses.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F7F5F0] dark:hover:bg-[#243640] transition-all cursor-pointer self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          <span>{isFetching ? 'Refreshing...' : 'Refresh Bookings'}</span>
        </button>
      </div>

      {/* Summary Statistics Bar */}
      {activeFilter === 'ALL' && !isLoading && filteredBookings.length > 0 && (
        <SummaryBar bookings={filteredBookings} />
      )}

      {/* Filter Tabs (Screen 13 & Screen 18 Filter) */}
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
                : 'bg-white dark:bg-[#1B2A32] text-[#38444B] dark:text-[#CDD5D8] hover:bg-[#F7F5F0] dark:hover:bg-[#243640] border border-[#DCD7CF] dark:border-[#40515A]'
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
            title="Could Not Retrieve Bookings"
            description={error?.response?.data?.message || 'Unable to connect to the bookings service.'}
          />
          <div className="text-center">
            <button
              type="button"
              onClick={() => refetch()}
              className="text-xs text-[#B77952] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Retry Loading
            </button>
          </div>
        </div>
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          icon={<BedDouble className="w-8 h-8 text-[#B77952]" />}
          title={
            activeFilter === 'ALL'
              ? 'No Stays Booked Yet'
              : `No ${activeTab.label} Found`
          }
          description={
            activeFilter === 'ALL'
              ? 'View our boutique rooms and check live calendar availability to reserve your stay.'
              : 'Try selecting a different filter above to review other reservations.'
          }
          actionLabel="Explore Available Rooms"
          actionTo="/rooms"
        />
      ) : (
        <div className="space-y-4" role="list" aria-label="Your bookings">
          {filteredBookings.map((booking) => {
            const roomsList = booking.roomsSummary || [];
            const stayCat = getStayCategoryLabel(booking);
            const urgency = getBookingUrgency(booking);
            const isStaying = urgency === 'staying';
            const isPendingB = urgency === 'pending';
            const isNoShow = urgency === 'noshow';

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
                className={`p-0 overflow-hidden border bg-white dark:bg-[#1B2A32] text-[#1F3442] dark:text-[#F7F5F0] transition-all shadow-xs ${cardBorder}`}
              >
                {/* Currently Staying Banner */}
                {isStaying && (
                  <div className="flex items-center gap-2.5 px-5 py-2.5 bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20]">
                    <Hotel className="w-4 h-4" />
                    <span className="text-xs font-bold tracking-wide">CURRENTLY STAYING</span>
                    <span className="ml-auto text-[10px] opacity-80 font-medium">Guest checked in</span>
                  </div>
                )}

                {/* Awaiting Payment Banner */}
                {isPendingB && (
                  <div className="flex items-center gap-2.5 px-5 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800">
                    <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                      Awaiting Payment — temporary hold active
                    </span>
                    {booking.expiresAt && (
                      <span className="ml-auto text-[10px] text-amber-600 dark:text-amber-400 font-mono font-bold">
                        Expires: {formatTime(booking.expiresAt)}
                      </span>
                    )}
                  </div>
                )}

                <div className="p-5 space-y-4">
                  {/* Header Row */}
                  <div className="flex flex-wrap items-start justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3 gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#F7F5F0] dark:bg-[#243640] flex items-center justify-center font-bold text-xs text-[#1F3442] dark:text-[#D79B72]">
                        <Building className="w-4 h-4 text-[#B77952]" />
                      </div>
                      <div>
                        <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">
                          {lodgeName} —{' '}
                          <span className="font-mono text-sm">#{booking.bookingNumber}</span>
                        </h3>
                        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                          Booked on {formatDate(booking.createdAt)}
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
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                            booking.refundStatus === 'SUCCESS' || booking.refundStatus === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : booking.refundStatus === 'FAILED'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {booking.refundStatus === 'SUCCESS' || booking.refundStatus === 'COMPLETED'
                            ? `Refunded ${booking.refundAmount ? formatCurrency(booking.refundAmount) : ''}`
                            : booking.refundStatus === 'FAILED'
                            ? 'Refund Deferred / Support Required'
                            : 'Refund Processing'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Content Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    {/* Stay Dates */}
                    <div className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
                      <p className="text-[#38444B] dark:text-[#CDD5D8] font-bold text-[10px] uppercase tracking-wider">Stay Range</p>
                      <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
                        {booking.checkIn} → {booking.checkOut}
                      </p>
                      <p className="text-[#38444B] dark:text-[#CDD5D8]">
                        {booking.nights} {booking.nights === 1 ? 'Night' : 'Nights'}
                      </p>
                      {stayCat && (
                        <p className="text-[10px] font-bold text-[#B77952] dark:text-[#D79B72] uppercase mt-1">
                          {stayCat}
                        </p>
                      )}
                    </div>

                    {/* Room Details & Pricing */}
                    <div className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-1 md:col-span-2 flex flex-col justify-between">
                      <div>
                        <p className="text-[#38444B] dark:text-[#CDD5D8] font-bold text-[10px] uppercase tracking-wider">
                          Reserved Physical Rooms ({roomsList.length})
                        </p>
                        <div className="flex flex-wrap gap-2 mt-1.5">
                          {roomsList.length > 0 ? (
                            roomsList.map((r, idx) => (
                              <span
                                key={idx}
                                className="font-mono text-[11px] font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-white dark:bg-[#243640] px-2 py-0.5 rounded border border-[#DCD7CF] dark:border-[#40515A]"
                              >
                                Room {r.roomNumber} ({r.roomType || r.roomName || 'Physical Room'})
                              </span>
                            ))
                          ) : (
                            <span className="text-[#38444B] dark:text-[#CDD5D8] italic">No room details available</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60 pt-2 mt-2">
                        <span className="text-[#38444B] dark:text-[#CDD5D8] font-medium">Total Amount:</span>
                        <span className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                          {formatCurrency(booking.totalAmount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* SCREEN 18: Cancellation & Refund Breakdown Info Box for Cancelled Stays */}
                  {booking.status === 'CANCELLED' && (
                    <div className="p-3 bg-white dark:bg-[#243640] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <RotateCcw className="w-4 h-4 text-[#B77952]" />
                        <span className="text-[#38444B] dark:text-[#CDD5D8]">
                          Refund Entitlement Status:{' '}
                          <strong className="text-[#1F3442] dark:text-[#F7F5F0]">
                            {booking.refundStatus === 'SUCCESS' || booking.refundStatus === 'COMPLETED'
                              ? `Completed (${formatCurrency(booking.refundAmount || 0)})`
                              : booking.refundStatus === 'FAILED'
                              ? 'Failed / Support Required'
                              : booking.refundAmount
                              ? `Processing (${formatCurrency(booking.refundAmount)})`
                              : 'Non-refundable Cancellation'}
                          </strong>
                        </span>
                      </div>
                      <Link to={`/my-bookings/${booking.id}`}>
                        <span className="text-[11px] text-[#B77952] dark:text-[#D79B72] font-bold hover:underline">
                          View Refund Audit Trail →
                        </span>
                      </Link>
                    </div>
                  )}

                  {/* Actions Row */}
                  <div className="flex items-center justify-between border-t border-[#DCD7CF] dark:border-[#40515A] pt-3">
                    <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                      Party: {booking.guestCount || 1} {booking.guestCount === 1 ? 'Guest' : 'Guests'}
                    </span>
                    <div className="flex items-center gap-2">
                      {booking.status === 'CONFIRMED' && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={(e) => handleDownloadPdf(e, booking.id, booking.bookingNumber)}
                          disabled={downloadingId === booking.id}
                          className="text-xs py-2 px-3 font-semibold flex items-center gap-1.5 cursor-pointer"
                          title="Download Booking Confirmation PDF"
                        >
                          {downloadingId === booking.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileDown className="w-3.5 h-3.5 text-[#B77952]" />
                          )}
                          <span>PDF</span>
                        </Button>
                      )}
                      <Link to={`/my-bookings/${booking.id}`}>
                        <Button type="button" variant="primary" className="text-xs py-2 px-4 font-bold flex items-center gap-1.5 cursor-pointer">
                          <span>View Details</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>

                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination controls if needed */}
      {pagination && pagination.pages > 1 && (
        <div className="flex justify-center items-center gap-3 pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="text-xs py-1.5 px-3"
          >
            Previous
          </Button>
          <span className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
            Page {page} of {pagination.pages}
          </span>
          <Button
            type="button"
            variant="outline"
            disabled={page >= pagination.pages}
            onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
            className="text-xs py-1.5 px-3"
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

import { useAuth } from '../../hooks/useAuth.js';
import { isAdmin } from '../../utils/roles.js';
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { bookingApi } from '../../api/booking.api.js';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { RefreshCw, X } from 'lucide-react';

export default function AdminBookingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { user } = useAuth();
  const [manualPayouts, setManualPayouts] = useState(searchParams.get('filter') === 'manualPayouts');
  const initialPage = parseInt(searchParams.get('page') || '1', 10);
  const initialStatus = searchParams.get('status') || 'ALL';
  const initialSearch = searchParams.get('search') || '';

  const [page, setPage] = useState(initialPage);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);

  // Debounce search input changes by 400ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 400);

    return () => clearTimeout(handler);
  }, [searchInput]);

  // Sync state to URL search parameters
  useEffect(() => {
    const params = {};
    if (manualPayouts) params.filter = 'manualPayouts';
    if (page > 1) params.page = page.toString();
    if (statusFilter !== 'ALL') params.status = statusFilter;
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();

    setSearchParams(params, { replace: true });
  }, [page, statusFilter, debouncedSearch, setSearchParams, manualPayouts]);

  // Query parameters for API request
  const queryParams = {
    page,
    limit: 10,
    ...(manualPayouts && { filter: 'manualPayouts' }),
    ...(statusFilter !== 'ALL' && { status: statusFilter }),
    ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-bookings-list', queryParams],
    queryFn: () => bookingApi.getAdminBookings(queryParams),
    keepPreviousData: true,
  });

  const bookings = Array.isArray(data?.data) ? data.data : (data?.data?.bookings || []);
  const pagination = data?.pagination || data?.data?.pagination || { page: 1, limit: 10, totalItems: 0, totalPages: 1 };

  const handleStatusChange = (e) => {
    setStatusFilter(e.target.value);
    setPage(1);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">Reservation Management</h1>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
            Inspect customer bookings, review stay dates, and manage payment states.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => refetch()}
            className="text-xs py-2 px-3 border-[#DCD7CF] dark:border-[#40515A] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh List
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
        <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
          {isAdmin(user) && (
            <button type="button" aria-pressed={manualPayouts}
              className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-amber-100 aria-pressed:text-amber-950"
              onClick={() => { setManualPayouts(!manualPayouts); setStatusFilter('ALL'); setPage(1); }}>
              Awaiting manual payout
            </button>
          )}
          {/* Search Input */}
          <div className="relative flex-1">
            <svg
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#38444B] dark:text-[#CDD5D8]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search reference, guest name, email, or phone..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border border-[#DCD7CF] dark:border-[#40515A] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#B77952] bg-[#FAF8F4] dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] text-xs font-bold p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter Dropdown */}
          <div className="flex items-center gap-2">
            <label htmlFor="status-filter" className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8] whitespace-nowrap">
              Status:
            </label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={handleStatusChange}
              className="text-xs border border-[#DCD7CF] dark:border-[#40515A] rounded-lg px-3 py-2 bg-white dark:bg-[#101A20] focus:outline-none focus:ring-1 focus:ring-[#B77952] font-medium text-[#1F3442] dark:text-[#F7F5F0]"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending Hold</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Error Alert */}
      {isError && (
        <Alert variant="danger" title="Failed to load reservations">
          {error.response?.data?.message || error.message}
        </Alert>
      )}

      {/* Desktop Table View */}
      <div className="hidden md:block bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#1F3442] dark:bg-[#101A20] text-white dark:text-[#F7F5F0] text-[11px] font-bold uppercase tracking-wider">
              <th className="py-3 px-4">Booking Ref</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Room(s)</th>
              <th className="py-3 px-4">Check-In</th>
              <th className="py-3 px-4">Check-Out</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Amount</th>
              <th className="py-3 px-4 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCD7CF]/60 dark:divide-[#40515A]/60 text-xs">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-3.5 px-4"><Skeleton className="h-4 w-24" /></td>
                  <td className="py-3.5 px-4"><Skeleton className="h-4 w-32" /></td>
                  <td className="py-3.5 px-4"><Skeleton className="h-4 w-20" /></td>
                  <td className="py-3.5 px-4"><Skeleton className="h-4 w-20" /></td>
                  <td className="py-3.5 px-4"><Skeleton className="h-4 w-20" /></td>
                  <td className="py-3.5 px-4"><Skeleton className="h-5 w-24" /></td>
                  <td className="py-3.5 px-4 text-right"><Skeleton className="h-4 w-16 ml-auto" /></td>
                  <td className="py-3.5 px-4 text-center"><Skeleton className="h-6 w-16 mx-auto" /></td>
                </tr>
              ))
            ) : bookings.length === 0 ? (
              <tr>
                <td colSpan="8" className="py-12 text-center text-[#38444B] dark:text-[#CDD5D8]">
                  <p className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">No reservations found</p>
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">Try resetting your search query or status filter.</p>
                </td>
              </tr>
            ) : (
              bookings.map((b) => {
                const roomList = (b.roomsSummary || [])
                  .map((r) => `#${r.roomNumber} (${r.roomType})`)
                  .join(', ');

                return (
                  <tr key={b.id} className="hover:bg-[#FAF8F4]/80 dark:hover:bg-[#243640]/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                      {b.bookingNumber}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{b.customer?.name || 'Guest'}</div>
                      <div className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] truncate max-w-[180px]">
                        {b.customer?.email}
                      </div>
                      {b.customer?.phone && (
                        <div className="text-[10px] text-[#38444B] dark:text-[#CDD5D8]">{b.customer.phone}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                      {roomList || 'N/A'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-[#38444B] dark:text-[#CDD5D8] font-medium">
                      {b.checkIn}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-[#38444B] dark:text-[#CDD5D8] font-medium">
                      {b.checkOut}
                      <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] block">({b.nights} {b.nights === 1 ? 'night' : 'nights'}{b.guestCount > 0 ? `, ${b.guestCount} ${b.guestCount === 1 ? 'guest' : 'guests'}` : ''})</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <BookingStatusBadge status={b.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                      ₹{b.totalAmount ? b.totalAmount.toLocaleString('en-IN') : '0'}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => navigate(`/admin/bookings/${b.id}`)}
                        className="text-[11px] py-1 px-2.5 border-[#DCD7CF] dark:border-[#40515A] hover:bg-[#FAF8F4] dark:hover:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0]"
                      >
                        Details &rarr;
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Card View */}
      <div className="block md:hidden space-y-4">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <Card key={idx} className="p-4 space-y-3">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-24" />
            </Card>
          ))
        ) : bookings.length === 0 ? (
          <Card className="p-8 text-center text-[#38444B] dark:text-[#CDD5D8]">
            <p className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">No reservations found</p>
            <p className="text-xs mt-1">Try changing search query or status filter.</p>
          </Card>
        ) : (
          bookings.map((b) => {
            const roomList = (b.roomsSummary || [])
              .map((r) => `#${r.roomNumber}`)
              .join(', ');

            return (
              <Card key={b.id} className="p-4 space-y-3 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
                <div className="flex items-center justify-between border-b border-[#DCD7CF]/40 dark:border-[#40515A]/40 pb-2">
                  <span className="font-mono font-bold text-xs text-[#1F3442] dark:text-[#F7F5F0]">{b.bookingNumber}</span>
                  <BookingStatusBadge status={b.status} />
                </div>

                <div className="text-xs space-y-1">
                  <p className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{b.customer?.name}</p>
                  <p className="text-[#38444B] dark:text-[#CDD5D8] text-[11px]">{b.customer?.email} {b.customer?.phone ? `• ${b.customer.phone}` : ''}</p>
                  <p className="text-[#1F3442] dark:text-[#F7F5F0] font-medium">Rooms: {roomList || 'N/A'}</p>
                  <p className="text-[#38444B] dark:text-[#CDD5D8] text-[11px]">Dates: {b.checkIn} to {b.checkOut} ({b.nights} night{b.nights > 1 ? 's' : ''}){b.guestCount > 0 ? ` • ${b.guestCount} ${b.guestCount === 1 ? 'guest' : 'guests'}` : ''}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#DCD7CF]/40 dark:border-[#40515A]/40">
                  <span className="font-serif font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                    ₹{b.totalAmount ? b.totalAmount.toLocaleString('en-IN') : '0'}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate(`/admin/bookings/${b.id}`)}
                    className="text-xs py-1 px-3 border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0]"
                  >
                    View Details &rarr;
                  </Button>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Pagination Controls */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between bg-white dark:bg-[#1B2A32] px-4 py-3 rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
            Showing Page <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{pagination.page}</span> of{' '}
            <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{pagination.totalPages}</span> ({pagination.totalItems} total bookings)
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isLoading}
              className="text-xs py-1 px-3"
            >
              &larr; Prev
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              disabled={page >= pagination.totalPages || isLoading}
              className="text-xs py-1 px-3"
            >
              Next &rarr;
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

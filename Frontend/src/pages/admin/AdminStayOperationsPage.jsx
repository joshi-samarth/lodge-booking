import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingApi } from '../../api/booking.api.js';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { LogIn, BedDouble, LogOut, AlertTriangle, RefreshCw, Hotel, X, Key } from 'lucide-react';

export default function AdminStayOperationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = searchParams.get('tab') || 'todayArrivals';
  const initialSearch = searchParams.get('search') || '';
  const initialPage = parseInt(searchParams.get('page') || '1', 10);

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [page, setPage] = useState(initialPage);

  // Modal States
  const [checkInModal, setCheckInModal] = useState(null); // booking object
  const [checkOutModal, setCheckOutModal] = useState(null); // booking object
  const [noShowModal, setNoShowModal] = useState(null); // booking object
  const [selectedRoomIds, setSelectedRoomIds] = useState([]);
  const [noShowReason, setNoShowReason] = useState('');
  const [actionError, setActionError] = useState(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Sync tab & search parameters to URL
  useEffect(() => {
    const params = { tab: activeTab };
    if (page > 1) params.page = page.toString();
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    setSearchParams(params, { replace: true });
  }, [activeTab, page, debouncedSearch, setSearchParams]);

  // Fetch stay operational list
  const queryParams = {
    filter: activeTab,
    page,
    limit: 10,
    ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['admin-stays', queryParams],
    queryFn: () => bookingApi.getAdminBookings(queryParams),
    keepPreviousData: true,
  });

  const bookings = Array.isArray(data?.data) ? data.data : (data?.data?.bookings || []);
  const pagination = data?.pagination || data?.data?.pagination || { page: 1, limit: 10, totalItems: 0, totalPages: 1 };

  // Check-In Mutation
  const checkInMutation = useMutation({
    mutationFn: ({ bookingId, roomIds }) => bookingApi.checkInBooking(bookingId, { roomIds }),
    onSuccess: () => {
      queryClient.invalidateQueries(['admin-stays']);
      queryClient.invalidateQueries(['admin-bookings-list']);
      setCheckInModal(null);
      setSelectedRoomIds([]);
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err.response?.data?.message || err.message || 'Check-in failed');
    },
  });

  // Check-Out Mutation
  const checkOutMutation = useMutation({
    mutationFn: ({ bookingId, roomIds }) => bookingApi.checkOutBooking(bookingId, { roomIds }),
    onSuccess: () => {
      queryClient.invalidateQueries(['admin-stays']);
      queryClient.invalidateQueries(['admin-bookings-list']);
      setCheckOutModal(null);
      setSelectedRoomIds([]);
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err.response?.data?.message || err.message || 'Check-out failed');
    },
  });

  // No-Show Mutation
  const noShowMutation = useMutation({
    mutationFn: ({ bookingId, reason }) => bookingApi.noShowBooking(bookingId, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries(['admin-stays']);
      queryClient.invalidateQueries(['admin-bookings-list']);
      setNoShowModal(null);
      setNoShowReason('');
      setActionError(null);
    },
    onError: (err) => {
      setActionError(err.response?.data?.message || err.message || 'Failed to mark no-show');
    },
  });

  const handleOpenCheckIn = (booking) => {
    setCheckInModal(booking);
    setSelectedRoomIds((booking.roomsSummary || []).map((r) => r.roomId));
    setActionError(null);
  };

  const handleOpenCheckOut = (booking) => {
    setCheckOutModal(booking);
    // Select rooms that are currently checked in
    const checkedInRooms = (booking.roomsSummary || [])
      .filter((r) => r.stayStatus === 'CHECKED_IN')
      .map((r) => r.roomId);
    setSelectedRoomIds(checkedInRooms.length > 0 ? checkedInRooms : (booking.roomsSummary || []).map((r) => r.roomId));
    setActionError(null);
  };

  const handleOpenNoShow = (booking) => {
    setNoShowModal(booking);
    setNoShowReason('');
    setActionError(null);
  };

  const toggleRoomSelection = (roomId) => {
    setSelectedRoomIds((prev) =>
      prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId]
    );
  };

  const tabs = [
    { id: 'todayArrivals', label: "Today's Arrivals", Icon: LogIn },
    { id: 'currentlyCheckedIn', label: 'Currently Checked In', Icon: BedDouble },
    { id: 'todayDepartures', label: "Today's Departures", Icon: LogOut },
    { id: 'noShows', label: 'No-Shows', Icon: AlertTriangle },
  ];

  const getTabEmptyMessage = (tabId) => {
    switch (tabId) {
      case 'todayArrivals':
        return 'No guest arrivals are scheduled for today.';
      case 'currentlyCheckedIn':
        return 'There are currently no guests checked into rooms.';
      case 'todayDepartures':
        return 'No guest departures are scheduled for today.';
      case 'noShows':
        return 'No reservations have been marked as no-show.';
      default:
        return 'There are currently no stay records matching this category.';
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-forest-950 dark:text-[#F4F1EA]">Guest Stay Operations</h1>
          <p className="text-xs text-muted dark:text-[#B8C4BB] mt-1">
            Manage guest check-ins, physical room allocations, departures, and no-shows in real time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="text-xs py-2 px-3 border-sand dark:border-[#394940] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {isFetching ? 'Refreshing...' : 'Refresh Stays'}
          </Button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div
        role="tablist"
        aria-label="Guest Stay Status"
        className="flex overflow-x-auto gap-2 border-b border-sand dark:border-[#394940] pb-2 scrollbar-none"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isSelected}
              type="button"
              onClick={() => {
                setSearchParams({ tab: tab.id, page: '1' });
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-xs whitespace-nowrap transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-gold-500/50 ${
                isSelected
                  ? 'bg-[#23473D] text-white dark:bg-[#6EAA8D] dark:text-[#101A16] font-bold shadow-sm'
                  : 'bg-white dark:bg-[#202B26] text-charcoal/80 dark:text-[#B8C4BB] hover:bg-sand/40 dark:hover:bg-[#29362F] hover:text-charcoal dark:hover:text-[#F4F1EA] border border-sand dark:border-[#394940]'
              }`}
            >
              <tab.Icon
                className={`w-4 h-4 shrink-0 ${
                  isSelected ? 'text-white dark:text-[#101A16]' : 'text-muted dark:text-[#B8C4BB]'
                }`}
                aria-hidden="true"
              />
              <span className="font-semibold">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 border-sand dark:border-[#394940] bg-white dark:bg-[#202B26] shadow-xs">
        <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <svg
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted dark:text-[#B8C4BB]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search by guest name, email, phone, or booking reference..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border border-sand dark:border-[#394940] rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-500/50 bg-[#FAF8F4]/50 dark:bg-[#151D1A] text-charcoal dark:text-[#F4F1EA] placeholder-muted dark:placeholder-[#B8C4BB]/60"
            />
          </div>
          {searchInput && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSearchInput('');
                setDebouncedSearch('');
              }}
              className="text-xs py-2 px-3 border-sand dark:border-[#394940]"
            >
              Clear Search
            </Button>
          )}
        </div>
      </Card>

      {/* Error Alert */}
      {isError && (
        <Alert variant="danger" title="Failed to Load Stay Operations Data">
          {error?.response?.data?.message || error?.message || 'An error occurred while loading guest stays.'}
        </Alert>
      )}

      {/* Table Content */}
      <Card className="border-sand dark:border-[#394940] bg-white dark:bg-[#202B26] shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-4">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : bookings.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-full bg-sand/30 dark:bg-[#29362F] text-charcoal/40 flex items-center justify-center mx-auto mb-3">
              <Hotel className="w-6 h-6 text-forest-800 dark:text-[#6EAA8D]" />
            </div>
            <h3 className="font-serif font-bold text-forest-950 dark:text-[#F4F1EA] text-base mb-1">
              No {tabs.find((t) => t.id === activeTab)?.label || 'Guest Stays'} Found
            </h3>
            <p className="text-xs text-muted dark:text-[#B8C4BB] max-w-md mx-auto">
              {getTabEmptyMessage(activeTab)}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF8F4] dark:bg-[#101A16] border-b border-sand dark:border-[#394940] text-muted dark:text-[#B8C4BB] font-medium">
                  <th className="py-3 px-4">Booking Ref</th>
                  <th className="py-3 px-4">Guest Info</th>
                  <th className="py-3 px-4">Allocated Room(s)</th>
                  <th className="py-3 px-4">Stay Dates</th>
                  <th className="py-3 px-4">Booking / Stay Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/60 dark:divide-[#394940]">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-sand/10 dark:hover:bg-[#29362F]/40 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-forest-900 dark:text-[#6EAA8D]">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/bookings/${b.id}`)}
                        className="hover:underline text-gold-700 dark:text-[#D4AC73]"
                      >
                        {b.bookingNumber}
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-charcoal dark:text-[#F4F1EA]">{b.customer?.name}</div>
                      <div className="text-[11px] text-muted dark:text-[#B8C4BB]">{b.customer?.email}</div>
                      <div className="text-[10px] text-muted dark:text-[#B8C4BB]">{b.customer?.phone}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {b.roomsSummary && b.roomsSummary.length > 0 ? (
                        <div className="space-y-1">
                          {b.roomsSummary.map((r) => (
                            <div key={r.roomId} className="flex items-center gap-1.5">
                              <span className="font-bold text-forest-950 dark:text-[#F4F1EA] bg-forest-50 dark:bg-[#151D1A] px-1.5 py-0.5 rounded border border-forest-200 dark:border-[#394940]">
                                Room {r.roomNumber}
                              </span>
                              <span className="text-[11px] text-muted dark:text-[#B8C4BB]">({r.roomType})</span>
                              {r.stayStatus && (
                                <BookingStatusBadge status={r.stayStatus} type="stay" className="text-[9px] py-0 px-1" />
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted dark:text-[#B8C4BB]">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-charcoal dark:text-[#F4F1EA]">
                        {b.checkIn} → {b.checkOut}
                      </div>
                      <div className="text-[10px] text-muted dark:text-[#B8C4BB]">{b.nights} Night(s)</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1 items-start">
                        <BookingStatusBadge status={b.status} type="booking" />
                        <BookingStatusBadge status={b.stayStatus} type="stay" />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Check In Action */}
                        {b.status === 'CONFIRMED' && b.stayStatus !== 'CHECKED_IN' && b.stayStatus !== 'CHECKED_OUT' && (
                          <Button
                            type="button"
                            variant="forest"
                            onClick={() => handleOpenCheckIn(b)}
                            className="text-[11px] py-1 px-2.5 inline-flex items-center gap-1 bg-[#23473D] hover:bg-[#1a362e] text-white dark:bg-[#6EAA8D] dark:text-[#101A16] dark:hover:bg-[#5b957b]"
                          >
                            <Hotel className="w-3 h-3" /> Check In
                          </Button>
                        )}

                        {/* Check Out Action */}
                        {b.stayStatus === 'CHECKED_IN' && (
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => handleOpenCheckOut(b)}
                            className="text-[11px] py-1 px-2.5 bg-[#23473D] text-white hover:bg-[#1a362e] dark:bg-[#6EAA8D] dark:text-[#101A16] dark:hover:bg-[#5b957b] inline-flex items-center gap-1"
                          >
                            <Key className="w-3 h-3" /> Check Out
                          </Button>
                        )}

                        {/* No Show Action */}
                        {b.status === 'CONFIRMED' && b.stayStatus === 'NOT_CHECKED_IN' && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleOpenNoShow(b)}
                            className="text-[11px] py-1 px-2 border-danger-300 dark:border-red-900/50 text-danger-700 dark:text-red-400 hover:bg-danger-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3 h-3" /> No-Show
                          </Button>
                        )}

                        {/* Details Action */}
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => navigate(`/admin/bookings/${b.id}`)}
                          className="text-[11px] py-1 px-2 border-sand dark:border-[#394940] dark:text-[#F4F1EA] dark:hover:bg-[#29362F]"
                        >
                          View
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {pagination.totalPages > 1 && (
          <div className="p-4 border-t border-sand dark:border-[#394940] bg-[#FAF8F4] dark:bg-[#101A16] flex items-center justify-between">
            <span className="text-xs text-muted dark:text-[#B8C4BB]">
              Page {pagination.page} of {pagination.totalPages} ({pagination.totalItems} stays)
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="text-xs py-1 px-3 border-sand dark:border-[#394940] dark:text-[#F4F1EA]"
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="text-xs py-1 px-3 border-sand dark:border-[#394940] dark:text-[#F4F1EA]"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Check In Modal Dialog */}
      {checkInModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="max-w-lg w-full bg-white dark:bg-[#202B26] p-6 space-y-4 shadow-xl border-sand dark:border-[#394940]">
            <div className="flex justify-between items-start border-b border-sand dark:border-[#394940] pb-3">
              <div>
                <h3 className="font-serif font-bold text-lg text-forest-950 dark:text-[#F4F1EA]">Confirm Guest Check-in</h3>
                <p className="text-xs text-muted dark:text-[#B8C4BB]">Booking Reference: {checkInModal.bookingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setCheckInModal(null)}
                className="text-muted dark:text-[#B8C4BB] hover:text-charcoal dark:hover:text-[#F4F1EA] p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <Alert variant="danger" title="Check-in Failed">
                {actionError}
              </Alert>
            )}

            <div className="space-y-3 text-xs text-charcoal dark:text-[#F4F1EA]">
              <div className="bg-[#FAF8F4] dark:bg-[#151D1A] p-3 rounded-lg border border-sand dark:border-[#394940] space-y-1">
                <div>
                  <span className="font-semibold text-muted dark:text-[#B8C4BB]">Guest: </span>
                  <span className="font-bold">{checkInModal.customer?.name}</span> ({checkInModal.customer?.email})
                </div>
                <div>
                  <span className="font-semibold text-muted dark:text-[#B8C4BB]">Stay Dates: </span>
                  <span>
                    {checkInModal.checkIn} to {checkOutModal?.checkOut} ({checkInModal.nights} Nights)
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-forest-950 dark:text-[#F4F1EA] mb-1">
                  Select Physical Room(s) to Check-In:
                </label>
                <div className="space-y-2 max-h-40 overflow-y-auto p-2 border border-sand dark:border-[#394940] rounded-lg bg-white dark:bg-[#151D1A]">
                  {(checkInModal.roomsSummary || []).map((r) => (
                    <label key={r.roomId} className="flex items-center gap-2 cursor-pointer p-1.5 rounded hover:bg-sand/20 dark:hover:bg-[#29362F]/40">
                      <input
                        type="checkbox"
                        checked={selectedRoomIds.includes(r.roomId)}
                        onChange={() => toggleRoomSelection(r.roomId)}
                        className="rounded text-forest-800 focus:ring-gold-500"
                      />
                      <span className="font-bold text-forest-950 dark:text-[#F4F1EA]">Room {r.roomNumber}</span>
                      <span className="text-muted dark:text-[#B8C4BB]">({r.roomType})</span>
                      {r.stayStatus && (
                        <BookingStatusBadge status={r.stayStatus} type="stay" className="text-[9px] py-0 px-1 ml-auto" />
                      )}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-sand dark:border-[#394940]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCheckInModal(null)}
                disabled={checkInMutation.isLoading}
                className="text-xs border-sand dark:border-[#394940] dark:text-[#F4F1EA]"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="forest"
                disabled={selectedRoomIds.length === 0 || checkInMutation.isLoading}
                onClick={() =>
                  checkInMutation.mutate({
                    bookingId: checkInModal.id,
                    roomIds: selectedRoomIds,
                  })
                }
                className="text-xs bg-[#23473D] hover:bg-[#1a362e] text-white dark:bg-[#6EAA8D] dark:text-[#101A16] dark:hover:bg-[#5b957b]"
              >
                {checkInMutation.isLoading ? 'Checking In...' : 'Confirm Check-In'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Check Out Modal Dialog */}
      {checkOutModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="max-w-lg w-full bg-white dark:bg-[#202B26] p-6 space-y-4 shadow-xl border-sand dark:border-[#394940]">
            <div className="flex justify-between items-start border-b border-sand dark:border-[#394940] pb-3">
              <div>
                <h3 className="font-serif font-bold text-lg text-forest-950 dark:text-[#F4F1EA]">Confirm Guest Check-Out</h3>
                <p className="text-xs text-muted dark:text-[#B8C4BB]">Booking Reference: {checkOutModal.bookingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setCheckOutModal(null)}
                className="text-muted dark:text-[#B8C4BB] hover:text-charcoal dark:hover:text-[#F4F1EA] p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <Alert variant="danger" title="Check-Out Failed">
                {actionError}
              </Alert>
            )}

            <div className="space-y-3 text-xs text-charcoal dark:text-[#F4F1EA]">
              <div className="bg-[#FAF8F4] dark:bg-[#151D1A] p-3 rounded-lg border border-sand dark:border-[#394940] space-y-1">
                <div>
                  <span className="font-semibold text-muted dark:text-[#B8C4BB]">Guest: </span>
                  <span className="font-bold">{checkOutModal.customer?.name}</span>
                </div>
                <div>
                  <span className="font-semibold text-muted dark:text-[#B8C4BB]">Check-In Timestamp: </span>
                  <span>{checkOutModal.checkedInAt ? new Date(checkOutModal.checkedInAt).toLocaleString() : 'N/A'}</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-forest-950 dark:text-[#F4F1EA] mb-1">
                  Select Physical Room(s) to Check-Out:
                </label>
                <div className="space-y-2 max-h-40 overflow-y-auto p-2 border border-sand dark:border-[#394940] rounded-lg bg-white dark:bg-[#151D1A]">
                  {(checkOutModal.roomsSummary || []).map((r) => (
                    <label key={r.roomId} className="flex items-center gap-2 cursor-pointer p-1.5 rounded hover:bg-sand/20 dark:hover:bg-[#29362F]/40">
                      <input
                        type="checkbox"
                        checked={selectedRoomIds.includes(r.roomId)}
                        onChange={() => toggleRoomSelection(r.roomId)}
                        className="rounded text-forest-800 focus:ring-gold-500"
                      />
                      <span className="font-bold text-forest-950 dark:text-[#F4F1EA]">Room {r.roomNumber}</span>
                      <span className="text-muted dark:text-[#B8C4BB]">({r.roomType})</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-sand dark:border-[#394940]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCheckOutModal(null)}
                disabled={checkOutMutation.isLoading}
                className="text-xs border-sand dark:border-[#394940] dark:text-[#F4F1EA]"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={selectedRoomIds.length === 0 || checkOutMutation.isLoading}
                onClick={() =>
                  checkOutMutation.mutate({
                    bookingId: checkOutModal.id,
                    roomIds: selectedRoomIds,
                  })
                }
                className="text-xs bg-[#23473D] text-white hover:bg-[#1a362e] dark:bg-[#6EAA8D] dark:text-[#101A16] dark:hover:bg-[#5b957b]"
              >
                {checkOutMutation.isLoading ? 'Checking Out...' : 'Confirm Check-Out'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* No Show Modal Dialog */}
      {noShowModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="max-w-lg w-full bg-white dark:bg-[#202B26] p-6 space-y-4 shadow-xl border-sand dark:border-[#394940]">
            <div className="flex justify-between items-start border-b border-sand dark:border-[#394940] pb-3">
              <div>
                <h3 className="font-serif font-bold text-lg text-danger-700 dark:text-red-400">Mark Booking as No-Show</h3>
                <p className="text-xs text-muted dark:text-[#B8C4BB]">Booking Reference: {noShowModal.bookingNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setNoShowModal(null)}
                className="text-muted dark:text-[#B8C4BB] hover:text-charcoal dark:hover:text-[#F4F1EA] p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && (
              <Alert variant="danger" title="No-Show Marking Failed">
                {actionError}
              </Alert>
            )}

            <div className="space-y-3 text-xs text-charcoal dark:text-[#F4F1EA]">
              <p className="text-muted dark:text-[#B8C4BB]">
                Are you sure you want to mark this confirmed reservation as a <strong>No-Show</strong>? This indicates the guest failed to arrive for their scheduled stay.
              </p>

              <div>
                <label className="block font-semibold text-forest-950 dark:text-[#F4F1EA] mb-1">
                  Reason / Notes (Optional):
                </label>
                <textarea
                  rows={3}
                  value={noShowReason}
                  onChange={(e) => setNoShowReason(e.target.value)}
                  placeholder="e.g. Guest did not arrive by midnight cutoff..."
                  className="w-full p-2 border border-sand dark:border-[#394940] rounded-lg focus:outline-none focus:ring-2 focus:ring-gold-500 text-xs bg-white dark:bg-[#151D1A] text-charcoal dark:text-[#F4F1EA] placeholder:text-muted dark:placeholder:text-[#B8C4BB]/60"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-sand dark:border-[#394940]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setNoShowModal(null)}
                disabled={noShowMutation.isLoading}
                className="text-xs border-sand dark:border-[#394940] dark:text-[#F4F1EA]"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={noShowMutation.isLoading}
                onClick={() =>
                  noShowMutation.mutate({
                    bookingId: noShowModal.id,
                    reason: noShowReason.trim(),
                  })
                }
                className="text-xs"
              >
                {noShowMutation.isLoading ? 'Updating...' : 'Mark as No-Show'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { roomApi } from '../../api/room.api.js';
import { getTodayDateString } from '../../utils/dateValidation.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';
import {
  CalendarDays,
  Key,
  LogIn,
  LogOut,
  DoorOpen,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Clock,
  ArrowRight,
  ExternalLink,
  Wrench,
  ShieldAlert,
  Plus,
  Building2,
  Images,
} from 'lucide-react';

export default function AdminDashboardPage() {
  const todayStr = getTodayDateString();

  // 1. Fetch physical rooms
  const {
    data: roomsData,
    isLoading: roomsLoading,
    isError: roomsError,
    error: roomsFetchError,
    refetch: refetchRooms,
  } = useQuery({
    queryKey: ['admin-dashboard-rooms'],
    queryFn: () => roomApi.getRooms(),
  });

  // 2. Fetch admin bookings
  const {
    data: bookingsData,
    isLoading: bookingsLoading,
    isError: bookingsError,
    error: bookingsFetchError,
    refetch: refetchBookings,
  } = useQuery({
    queryKey: ['admin-dashboard-bookings'],
    queryFn: () => bookingApi.getAdminBookings({ limit: 50 }),
  });

  const rooms = useMemo(() => {
    if (Array.isArray(roomsData?.data)) return roomsData.data;
    if (Array.isArray(roomsData?.data?.rooms)) return roomsData.data.rooms;
    return [];
  }, [roomsData]);

  const bookings = useMemo(() => {
    if (Array.isArray(bookingsData?.data)) return bookingsData.data;
    if (Array.isArray(bookingsData?.data?.bookings)) return bookingsData.data.bookings;
    return [];
  }, [bookingsData]);

  const isLoading = roomsLoading || bookingsLoading;
  const hasError = roomsError || bookingsError;
  const errorMessage =
    roomsFetchError?.response?.data?.message ||
    bookingsFetchError?.response?.data?.message ||
    roomsFetchError?.message ||
    bookingsFetchError?.message ||
    'Failed to load operational data.';

  // Calculations for real operational KPIs
  const totalPhysicalRooms = rooms.length;
  const roomsInMaintenance = rooms.filter((r) => r.status === 'MAINTENANCE');
  const maintenanceRoomsCount = roomsInMaintenance.length;

  // Occupied rooms for today based on actual booking date ranges
  const activeBookingsToday = useMemo(() => {
    return bookings.filter(
      (b) =>
        (b.status === 'CONFIRMED' || b.stayStatus === 'CHECKED_IN') &&
        (b.checkIn || b.checkInDate) <= todayStr &&
        (b.checkOut || b.checkOutDate) > todayStr
    );
  }, [bookings, todayStr]);

  const occupiedRoomIds = useMemo(() => {
    const ids = new Set();
    activeBookingsToday.forEach((b) => {
      if (b.roomsSummary && b.roomsSummary.length > 0) {
        b.roomsSummary.forEach((r) => {
          if (r.roomId) ids.add(r.roomId);
          else if (r.id) ids.add(r.id);
        });
      } else if (b.bookingRooms && b.bookingRooms.length > 0) {
        b.bookingRooms.forEach((br) => {
          if (br.roomId) ids.add(br.roomId);
        });
      }
    });
    return ids;
  }, [activeBookingsToday]);

  const occupiedRoomsCount = occupiedRoomIds.size;

  // Available rooms today = total physical rooms minus occupied rooms minus maintenance rooms
  const availableRoomsToday = Math.max(
    0,
    totalPhysicalRooms - occupiedRoomsCount - maintenanceRoomsCount
  );

  // Today's Arrivals
  const todayArrivalsList = useMemo(() => {
    return bookings.filter(
      (b) => (b.checkIn || b.checkInDate) === todayStr && (b.status === 'CONFIRMED' || b.stayStatus === 'CHECKED_IN')
    );
  }, [bookings, todayStr]);

  // Today's Departures
  const todayDeparturesList = useMemo(() => {
    return bookings.filter(
      (b) => (b.checkOut || b.checkOutDate) === todayStr && (b.status === 'CONFIRMED' || b.stayStatus === 'CHECKED_IN')
    );
  }, [bookings, todayStr]);

  // Currently Checked In Guests
  const currentlyCheckedInList = useMemo(() => {
    return bookings.filter((b) => b.stayStatus === 'CHECKED_IN' || b.status === 'CHECKED_IN');
  }, [bookings]);

  // Upcoming Reservations
  const upcomingReservationsList = useMemo(() => {
    return bookings.filter((b) => (b.checkIn || b.checkInDate) > todayStr && b.status === 'CONFIRMED');
  }, [bookings, todayStr]);

  // Pending Refund Actions
  const pendingRefundsList = useMemo(() => {
    return bookings.filter((b) => {
      const isCancelled = b.status === 'CANCELLED';
      const refundStatus = b.refundStatus || b.refund?.status;
      const isPendingRefund =
        refundStatus === 'PENDING' ||
        refundStatus === 'INITIATED' ||
        refundStatus === 'FAILED' ||
        (b.eligibleRefundAmount && Number(b.eligibleRefundAmount) > 0 && !b.refundProcessedAt);
      return isCancelled && isPendingRefund;
    });
  }, [bookings]);

  const handleRetry = () => {
    if (roomsError) refetchRooms();
    if (bookingsError) refetchBookings();
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto font-sans">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 border-b border-[#DCD7CF] pb-5 dark:border-[#40515A]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">Overview</h1>
          <p className="text-sm text-[#38444B] dark:text-[#CDD5D8] mt-1">
            Today at the lodge: rooms, arrivals, departures and anything that needs your attention.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Quick actions">
          <Link
            to="/admin/rooms/new"
            className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1F3442] px-5 text-sm font-semibold text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] focus-visible:ring-offset-2 dark:bg-[#B77952] dark:text-[#101A20] sm:col-span-1"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add room
          </Link>
          {[
            ['/admin/rooms', 'Manage rooms', DoorOpen],
            ['/admin/lodge', 'Update lodge', Building2],
            ['/admin/lodge/images', 'Manage photos', Images],
          ].map(([to, label, Icon]) => (
            <Link
              key={to}
              to={to}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#DCD7CF] bg-white px-4 text-sm font-semibold text-[#1F3442] hover:bg-[#F0EBE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] dark:border-[#40515A] dark:bg-[#1B2A32] dark:text-[#F7F5F0] dark:hover:bg-[#243640]"
            >
              <Icon className="h-4 w-4 text-[#B77952]" aria-hidden="true" /> {label}
            </Link>
          ))}
        </div>
      </div>

      {/* API Error State */}
      {hasError && (
        <Alert
          type="error"
          title="Data Loading Error"
          message={`Unable to retrieve dashboard operational statistics: ${errorMessage}`}
          action={
            <Button
              type="button"
              variant="primary"
              onClick={handleRetry}
              className="text-xs py-1 px-3 mt-1"
            >
              Retry Loading Data
            </Button>
          }
        />
      )}

      {/* Operational KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total rooms */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Total rooms
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#1F3442]/10 dark:bg-[#F7F5F0]/10 text-[#1F3442] dark:text-[#F7F5F0] flex items-center justify-center">
              <DoorOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {isLoading ? <Skeleton className="h-8 w-12" /> : totalPhysicalRooms}
          </div>
          <Link
            to="/admin/rooms"
            className="text-[11px] font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline flex items-center gap-1"
          >
            Manage rooms &rarr;
          </Link>
        </Card>

        {/* Available Rooms Today */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Available Today
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#1EAA64]/10 text-[#1EAA64] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1EAA64]">
            {isLoading ? <Skeleton className="h-8 w-12" /> : availableRoomsToday}
          </div>
          <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
            Date-range available for {todayStr}
          </p>
        </Card>

        {/* Occupied Rooms Today */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Occupied Rooms
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#3B82F6]/10 text-[#3B82F6] flex items-center justify-center">
              <Key className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {isLoading ? <Skeleton className="h-8 w-12" /> : occupiedRoomsCount}
          </div>
          <Link
            to="/admin/stays?tab=currentlyCheckedIn"
            className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] hover:underline"
          >
            {currentlyCheckedInList.length} checked-in guest stays &rarr;
          </Link>
        </Card>

        {/* Rooms Under Maintenance */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Under Maintenance
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/10 text-[#F59E0B] flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {isLoading ? <Skeleton className="h-8 w-12" /> : maintenanceRoomsCount}
          </div>
          <Link
            to="/admin/maintenance"
            className="text-[11px] text-[#B77952] dark:text-[#D79B72] hover:underline"
          >
            View maintenance schedules &rarr;
          </Link>
        </Card>
      </div>

      {/* Secondary Operations Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Today's Arrivals */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Today's Arrivals
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#B77952]/10 text-[#B77952] flex items-center justify-center">
              <LogIn className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {isLoading ? <Skeleton className="h-8 w-12" /> : todayArrivalsList.length}
          </div>
          <Link
            to="/admin/stays?tab=todayArrivals"
            className="text-[11px] text-[#B77952] dark:text-[#D79B72] hover:underline"
          >
            Manage check-in desk &rarr;
          </Link>
        </Card>

        {/* Today's Departures */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Today's Departures
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/10 text-[#F59E0B] flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {isLoading ? <Skeleton className="h-8 w-12" /> : todayDeparturesList.length}
          </div>
          <Link
            to="/admin/stays?tab=todayDepartures"
            className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] hover:underline"
          >
            Review check-outs &rarr;
          </Link>
        </Card>

        {/* Upcoming Reservations */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Upcoming Reservations
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#3B82F6]/10 text-[#3B82F6] flex items-center justify-center">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {isLoading ? <Skeleton className="h-8 w-12" /> : upcomingReservationsList.length}
          </div>
          <Link
            to="/admin/bookings"
            className="text-[11px] text-[#B77952] dark:text-[#D79B72] hover:underline"
          >
            View confirmed pipeline &rarr;
          </Link>
        </Card>

        {/* Pending Refund Actions */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Pending Refunds
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400">
            {isLoading ? <Skeleton className="h-8 w-12" /> : pendingRefundsList.length}
          </div>
          <Link
            to="/admin/reports"
            className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
          >
            Review refund audit ledger &rarr;
          </Link>
        </Card>
      </div>

      {/* Middle Row: Today's Arrivals & Currently Checked-In Stays */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Arrivals Widget */}
        <Card className="p-5 sm:p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4">
          <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[#1F3442] dark:text-[#F7F5F0]">
                Today's Scheduled Arrivals
              </h3>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Guests arriving for check-in on {todayStr}
              </p>
            </div>
            <Link
              to="/admin/stays?tab=todayArrivals"
              className="text-xs font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline flex items-center gap-1"
            >
              Stays Desk <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          ) : todayArrivalsList.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#38444B] dark:text-[#CDD5D8] border border-dashed border-[#DCD7CF] dark:border-[#40515A] rounded-xl p-4">
              <LogIn className="w-6 h-6 text-[#38444B]/40 dark:text-[#CDD5D8]/40 mx-auto mb-2" />
              No guest arrivals scheduled for today ({todayStr}).
            </div>
          ) : (
            <div className="space-y-2.5">
              {todayArrivalsList.slice(0, 5).map((b) => {
                const guestName = b.user?.name || b.contactName || 'Guest';
                const roomInfo =
                  b.roomsSummary?.map((r) => r.roomName || `Room ${r.roomNumber}`).join(', ') ||
                  'Assigned Unit';

                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#1F3442] text-white flex items-center justify-center font-bold text-xs shrink-0">
                        {guestName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] truncate">
                          {guestName}
                        </p>
                        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] truncate">
                          {roomInfo} • {b.bookingNumber}
                        </p>
                      </div>
                    </div>
                    <Link to={`/admin/bookings/${b.id}`}>
                      <Button type="button" variant="outline" className="text-[11px] py-1 px-2.5">
                        Details
                      </Button>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Currently Checked-In Widget */}
        <Card className="p-5 sm:p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4">
          <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[#1F3442] dark:text-[#F7F5F0]">
                Currently In-House Stays
              </h3>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Guests actively checked into physical rooms
              </p>
            </div>
            <Link
              to="/admin/stays?tab=currentlyCheckedIn"
              className="text-xs font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline flex items-center gap-1"
            >
              All In-House <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          ) : currentlyCheckedInList.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#38444B] dark:text-[#CDD5D8] border border-dashed border-[#DCD7CF] dark:border-[#40515A] rounded-xl p-4">
              <Key className="w-6 h-6 text-[#38444B]/40 dark:text-[#CDD5D8]/40 mx-auto mb-2" />
              No guests are currently checked into physical rooms.
            </div>
          ) : (
            <div className="space-y-2.5">
              {currentlyCheckedInList.slice(0, 5).map((b) => {
                const guestName = b.user?.name || b.contactName || 'Guest';
                const roomInfo =
                  b.roomsSummary?.map((r) => `Room ${r.roomNumber}`).join(', ') || 'In-House';

                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#B77952] text-white flex items-center justify-center font-bold text-xs shrink-0">
                        {guestName.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] truncate">
                          {guestName}
                        </p>
                        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] truncate">
                          {roomInfo} • Checkout: {b.checkOut}
                        </p>
                      </div>
                    </div>
                    <Link to={`/admin/bookings/${b.id}`}>
                      <Button type="button" variant="outline" className="text-[11px] py-1 px-2.5">
                        Manage
                      </Button>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Reservations Table */}
      <Card className="p-5 sm:p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4">
        <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-[#1F3442] dark:text-[#F7F5F0]">
              Recent Reservations
            </h3>
            <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
              Latest booking records across all channels
            </p>
          </div>
          <Link
            to="/admin/bookings"
            className="text-xs font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline flex items-center gap-1"
          >
            All Bookings <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {isLoading ? (
          <Skeleton className="h-44 w-full rounded-xl" />
        ) : bookings.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#38444B] dark:text-[#CDD5D8] border border-dashed border-[#DCD7CF] dark:border-[#40515A] rounded-xl p-6">
            <CalendarDays className="w-8 h-8 text-[#38444B]/40 dark:text-[#CDD5D8]/40 mx-auto mb-2" />
            No booking records currently exist in the system.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] text-[#38444B] dark:text-[#CDD5D8] uppercase text-[10px] tracking-wider font-semibold">
                  <th className="py-2.5 px-3">Booking #</th>
                  <th className="py-2.5 px-3">Guest Name</th>
                  <th className="py-2.5 px-3">Dates</th>
                  <th className="py-2.5 px-3">Rooms</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/60 dark:divide-[#40515A]/60">
                {bookings.slice(0, 6).map((b) => {
                  const guestName = b.user?.name || b.contactName || 'Guest';
                  const roomDesc =
                    b.roomsSummary?.[0]?.roomName ||
                    (b.roomsSummary?.[0]?.roomNumber
                      ? `Room ${b.roomsSummary[0].roomNumber}`
                      : 'Standard Room');

                  return (
                    <tr
                      key={b.id}
                      className="hover:bg-[#F7F5F0]/60 dark:hover:bg-[#101A20]/60 transition-colors"
                    >
                      <td className="py-3 px-3 font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                        {b.bookingNumber}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                        {guestName}
                      </td>
                      <td className="py-3 px-3 text-[#38444B] dark:text-[#CDD5D8]">
                        {b.checkIn} → {b.checkOut}
                      </td>
                      <td className="py-3 px-3 text-[#38444B] dark:text-[#CDD5D8]">
                        {roomDesc}
                      </td>
                      <td className="py-3 px-3">
                        <Badge status={b.status} />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <Link
                          to={`/admin/bookings/${b.id}`}
                          className="text-xs font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline inline-flex items-center gap-1"
                        >
                          View Details <ExternalLink className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

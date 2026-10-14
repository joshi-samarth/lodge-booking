import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { bookingApi } from '../../api/booking.api.js';
import { getTodayDateString } from '../../utils/dateValidation.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Button from '../../components/ui/Button.jsx';
import {
  CalendarDays,
  Key,
  LogIn,
  LogOut,
  ChevronRight,
  MoreHorizontal,
  ExternalLink,
  Clock,
  CheckCircle2,
} from 'lucide-react';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const todayStr = getTodayDateString();
  const [filterPeriod, setFilterPeriod] = useState('today');

  // Fetch admin bookings
  const { data: bookingsData, isLoading: bookingsLoading } = useQuery({
    queryKey: ['admin-bookings-overview'],
    queryFn: () => bookingApi.getAdminBookings({ limit: 50 }),
  });

  const bookings = bookingsData?.data?.bookings || [];

  // Derived real KPI metrics
  const totalBookings = bookings.length;
  const confirmedCount = bookings.filter((b) => b.status === 'CONFIRMED').length;

  // Real today's arrivals
  const todayArrivalsList = bookings.filter(
    (b) => b.checkIn === todayStr && (b.status === 'CONFIRMED' || b.status === 'CHECKED_IN')
  );

  // Real today's departures
  const todayDeparturesList = bookings.filter(
    (b) => b.checkOut === todayStr && (b.status === 'CONFIRMED' || b.status === 'CHECKED_IN')
  );

  // Real currently checked-in stays
  const currentlyCheckedInList = bookings.filter(
    (b) =>
      b.status === 'CHECKED_IN' ||
      (b.status === 'CONFIRMED' && b.checkIn <= todayStr && b.checkOut > todayStr)
  );

  const checkedInCount = currentlyCheckedInList.length;
  const arrivalsCount = todayArrivalsList.length;
  const departuresCount = todayDeparturesList.length;

  // Recent reservations for table (limit to 5)
  const recentReservations = bookings.slice(0, 5);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Title & Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
            Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
            Welcome back! Here's what's happening today.
          </p>
        </div>

        {/* Date Selector Dropdown */}
        <div className="flex items-center gap-2">
          <select
            value={filterPeriod}
            onChange={(e) => setFilterPeriod(e.target.value)}
            className="px-3 py-1.5 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] rounded-lg text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] focus:outline-none cursor-pointer shadow-xs"
            aria-label="Filter dashboard by time period"
          >
            <option value="today">Today</option>
            <option value="this-week">This Week</option>
            <option value="this-month">This Month</option>
          </select>
        </div>
      </div>

      {/* Top 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Bookings */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Total Bookings
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#3B82F6]/10 text-[#3B82F6] flex items-center justify-center">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {bookingsLoading ? <Skeleton className="h-8 w-12" /> : totalBookings}
          </div>
          <p className="text-[11px] font-semibold text-[#1EAA64] flex items-center gap-1">
            <span>↑</span> {confirmedCount} confirmed stays
          </p>
        </Card>

        {/* Checked In */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Checked In
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#1EAA64]/10 text-[#1EAA64] flex items-center justify-center">
              <Key className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {bookingsLoading ? <Skeleton className="h-8 w-12" /> : checkedInCount}
          </div>
          <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
            Currently in house
          </p>
        </Card>

        {/* Arrivals Today */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Arrivals Today
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#B77952]/10 text-[#B77952] flex items-center justify-center">
              <LogIn className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {bookingsLoading ? <Skeleton className="h-8 w-12" /> : arrivalsCount}
          </div>
          <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
            Expected arrivals
          </p>
        </Card>

        {/* Departures Today */}
        <Card className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Departures Today
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/10 text-[#F59E0B] flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {bookingsLoading ? <Skeleton className="h-8 w-12" /> : departuresCount}
          </div>
          <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
            Expected departures
          </p>
        </Card>
      </div>

      {/* Middle Row: Today's Arrivals & Currently Checked In */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Arrivals Widget */}
        <Card className="p-5 border-[#DCD7CF] dark:border-[#40515A] space-y-4">
          <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
            <h3 className="font-bold text-sm sm:text-base text-[#1F3442] dark:text-[#F7F5F0]">
              Today's Arrivals
            </h3>
            <Link
              to="/admin/stays?tab=todayArrivals"
              className="text-xs font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline"
            >
              View All
            </Link>
          </div>

          {bookingsLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full rounded-lg" count={3} />
            </div>
          ) : todayArrivalsList.length === 0 ? (
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] py-6 text-center">
              No guest arrivals scheduled for today.
            </p>
          ) : (
            <div className="space-y-3">
              {todayArrivalsList.slice(0, 4).map((b) => {
                const guestName = b.user?.name || b.contactName || 'Guest';
                const roomNames =
                  b.roomsSummary?.map((r) => r.roomName || `Room ${r.roomNumber}`).join(', ') ||
                  'Deluxe Suite';

                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A]"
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
                          {roomNames} • {b.guestCount || 2} Guests
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="success">Confirmed</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Currently Checked In Widget */}
        <Card className="p-5 border-[#DCD7CF] dark:border-[#40515A] space-y-4">
          <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
            <h3 className="font-bold text-sm sm:text-base text-[#1F3442] dark:text-[#F7F5F0]">
              Currently Checked In
            </h3>
            <Link
              to="/admin/stays?tab=currentlyCheckedIn"
              className="text-xs font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline"
            >
              View All
            </Link>
          </div>

          {bookingsLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full rounded-lg" count={3} />
            </div>
          ) : currentlyCheckedInList.length === 0 ? (
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] py-6 text-center">
              No guests currently checked into rooms.
            </p>
          ) : (
            <div className="space-y-3">
              {currentlyCheckedInList.slice(0, 4).map((b) => {
                const guestName = b.user?.name || b.contactName || 'Guest';
                const roomNames =
                  b.roomsSummary?.map((r) => `Room ${r.roomNumber}`).join(', ') ||
                  'Room 101';

                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A]"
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
                          {roomNames}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="success">Checked In</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Section: Recent Reservations Table */}
      <Card className="p-5 border-[#DCD7CF] dark:border-[#40515A] space-y-4">
        <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
          <h3 className="font-bold text-sm sm:text-base text-[#1F3442] dark:text-[#F7F5F0]">
            Recent Reservations
          </h3>
          <Link
            to="/admin/bookings"
            className="text-xs font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline"
          >
            View All Bookings &rarr;
          </Link>
        </div>

        {bookingsLoading ? (
          <Skeleton className="h-40 w-full rounded-lg" />
        ) : recentReservations.length === 0 ? (
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] py-8 text-center">
            No reservations found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] text-[#38444B] dark:text-[#CDD5D8] uppercase text-[10px] tracking-wider font-semibold">
                  <th className="py-2.5 px-3">Guest</th>
                  <th className="py-2.5 px-3">Room</th>
                  <th className="py-2.5 px-3">Check In</th>
                  <th className="py-2.5 px-3">Check Out</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/60 dark:divide-[#40515A]/60">
                {recentReservations.map((b) => {
                  const guestName = b.user?.name || b.contactName || 'Guest';
                  const roomName =
                    b.roomsSummary?.[0]?.roomName ||
                    (b.roomsSummary?.[0]?.roomNumber
                      ? `Room ${b.roomsSummary[0].roomNumber}`
                      : 'Standard Room');

                  return (
                    <tr
                      key={b.id}
                      className="hover:bg-[#F7F5F0]/60 dark:hover:bg-[#101A20]/60 transition-colors"
                    >
                      <td className="py-3 px-3 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                        {guestName}
                      </td>
                      <td className="py-3 px-3 text-[#38444B] dark:text-[#CDD5D8]">
                        {roomName}
                      </td>
                      <td className="py-3 px-3 text-[#38444B] dark:text-[#CDD5D8]">
                        {b.checkIn}
                      </td>
                      <td className="py-3 px-3 text-[#38444B] dark:text-[#CDD5D8]">
                        {b.checkOut}
                      </td>
                      <td className="py-3 px-3">
                        {b.status === 'CONFIRMED' && (
                          <Badge variant="success">Confirmed</Badge>
                        )}
                        {b.status === 'PENDING' && (
                          <Badge variant="warning">Pending</Badge>
                        )}
                        {b.status === 'CANCELLED' && (
                          <Badge variant="danger">Cancelled</Badge>
                        )}
                        {b.status === 'CHECKED_IN' && (
                          <Badge variant="success">Checked In</Badge>
                        )}
                        {b.status === 'COMPLETED' && (
                          <Badge variant="info">Completed</Badge>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <Link
                          to={`/admin/bookings/${b.id}`}
                          className="p-1 rounded hover:bg-[#F0EBE4] dark:hover:bg-[#243640] inline-block text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0]"
                          title="View Details"
                        >
                          <MoreHorizontal className="w-4 h-4" />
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

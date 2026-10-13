import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import { bookingApi } from '../../api/booking.api.js';
import { getTodayDateString } from '../../utils/dateValidation.js';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Card from '../../components/ui/Card.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { BarChart3, CalendarDays, Clock, BedDouble, CheckCircle2, AlertTriangle, Building, Wrench, Tag, Key, Hotel, FolderTree, DoorOpen, Sparkles } from 'lucide-react';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const todayStr = getTodayDateString();

  // Fetch lodges
  const { data: lodgesData, isLoading: lodgesLoading, error: lodgesError } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getLodges(),
  });

  const primaryLodge = lodgesData?.data?.[0];
  const lodgeId = primaryLodge?.id;

  // Fetch all rooms
  const { data: roomsData, isLoading: roomsLoading } = useQuery({
    queryKey: ['admin-rooms', lodgeId],
    queryFn: () => roomApi.getRooms(),
  });

  // Fetch room types
  const { data: roomTypesData, isLoading: roomTypesLoading } = useQuery({
    queryKey: ['admin-room-types', lodgeId],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodgeId),
    enabled: Boolean(lodgeId),
  });

  // Fetch admin bookings summary
  const { data: bookingsData, isLoading: bookingsLoading } = useQuery({
    queryKey: ['admin-bookings-overview'],
    queryFn: () => bookingApi.getAdminBookings({ limit: 50 }),
  });

  const rooms = roomsData?.data || [];
  const roomTypes = roomTypesData?.data || [];
  const bookings = bookingsData?.data?.bookings || [];

  const totalRooms = rooms.length;
  const activeRooms = rooms.filter((r) => r.status === 'ACTIVE').length;
  const maintenanceRooms = rooms.filter((r) => r.status === 'MAINTENANCE').length;
  const totalRoomTypes = roomTypes.length;

  const confirmedCount = bookings.filter((b) => b.status === 'CONFIRMED').length;
  const pendingHoldCount = bookings.filter((b) => b.status === 'PENDING').length;
  const todayCheckIns = bookings.filter((b) => b.checkIn === todayStr && b.status === 'CONFIRMED').length;
  const todayCheckOuts = bookings.filter((b) => b.checkOut === todayStr && b.status === 'CONFIRMED').length;
  const attentionCount = bookings.filter(
    (b) => b.status === 'PENDING' || (b.status === 'CANCELLED' && b.totalAmount > 0)
  ).length;

  const isLoading = lodgesLoading || roomsLoading || roomTypesLoading || bookingsLoading;

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="bg-[#142822] rounded-2xl p-6 sm:p-8 text-ivory shadow-lg border border-[#23473D] relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1 bg-gold-500/20 text-gold-400 rounded-full border border-gold-500/30">
            Property Overview
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-ivory">
            {primaryLodge ? primaryLodge.name : 'Lodge Management Dashboard'}
          </h1>
          <p className="text-sand/80 text-xs sm:text-sm leading-relaxed">
            {primaryLodge
              ? `${primaryLodge.addressLine || ''}, ${primaryLodge.city || ''}, ${primaryLodge.state || ''}`
              : 'Manage physical rooms, reservations, payments, and property details.'}
          </p>
        </div>
      </div>

      {lodgesError && (
        <Alert variant="danger" title="Failed to load lodge information">
          {lodgesError.response?.data?.message || lodgesError.message}
        </Alert>
      )}

      {/* Reservation Overview Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-serif font-bold text-forest-950">Reservation Status Overview</h2>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/admin/analytics')}
              className="text-xs py-1.5 px-3 bg-forest text-ivory hover:bg-[#19342C] inline-flex items-center gap-1.5"
            >
              <BarChart3 className="w-3.5 h-3.5" /> View Analytics & Trends &rarr;
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/admin/bookings')}
              className="text-xs py-1.5 px-3 border-sand"
            >
              View All Reservations &rarr;
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="p-5 space-y-2 border-sand bg-white">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Confirmed</span>
              <div className="w-8 h-8 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm">
                <CalendarDays className="w-4 h-4 text-emerald-700" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-emerald-800">
              {isLoading ? <Skeleton className="h-8 w-12" /> : confirmedCount}
            </div>
            <p className="text-[11px] text-muted">Confirmed upcoming stays</p>
          </Card>

          <Card className="p-5 space-y-2 border-sand bg-white">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Pending Holds</span>
              <div className="w-8 h-8 rounded-md bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-sm">
                <Clock className="w-4 h-4 text-amber-700" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-amber-700">
              {isLoading ? <Skeleton className="h-8 w-12" /> : pendingHoldCount}
            </div>
            <p className="text-[11px] text-muted">Awaiting checkout payment</p>
          </Card>

          <Card className="p-5 space-y-2 border-sand bg-white">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Today's Check-ins</span>
              <div className="w-8 h-8 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-sm">
                <BedDouble className="w-4 h-4 text-blue-700" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-blue-800">
              {isLoading ? <Skeleton className="h-8 w-12" /> : todayCheckIns}
            </div>
            <p className="text-[11px] text-muted">Arriving today ({todayStr})</p>
          </Card>

          <Card className="p-5 space-y-2 border-sand bg-white">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Today's Check-outs</span>
              <div className="w-8 h-8 rounded-md bg-purple-50 text-purple-700 flex items-center justify-center font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-purple-700" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-purple-800">
              {isLoading ? <Skeleton className="h-8 w-12" /> : todayCheckOuts}
            </div>
            <p className="text-[11px] text-muted">Departing today</p>
          </Card>

          <Card className="p-5 space-y-2 border-sand bg-white">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Needs Attention</span>
              <div className="w-8 h-8 rounded-md bg-rose-50 text-rose-700 flex items-center justify-center font-bold text-sm">
                <AlertTriangle className="w-4 h-4 text-rose-700" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-rose-700">
              {isLoading ? <Skeleton className="h-8 w-12" /> : attentionCount}
            </div>
            <p className="text-[11px] text-muted">Pending or cancelled stays</p>
          </Card>
        </div>
      </div>

      {/* Property Metrics Grid */}
      <div className="space-y-4">
        <h2 className="text-base font-serif font-bold text-forest-950">Property & Room Inventory</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Physical Rooms */}
          <Card className="p-5 space-y-2 border-sand">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Total Rooms</span>
              <div className="w-8 h-8 rounded-md bg-forest-50 text-forest-800 flex items-center justify-center font-bold text-sm">
                <Building className="w-4 h-4 text-forest-800" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-forest-950">
              {isLoading ? <Skeleton className="h-8 w-12" /> : totalRooms}
            </div>
            <p className="text-[11px] text-muted">Physical inventory units</p>
          </Card>

          {/* Active Rooms */}
          <Card className="p-5 space-y-2 border-sand">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Active Rooms</span>
              <div className="w-8 h-8 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-emerald-700">
              {isLoading ? <Skeleton className="h-8 w-12" /> : activeRooms}
            </div>
            <p className="text-[11px] text-muted">Operational & bookable</p>
          </Card>

          {/* Maintenance Rooms */}
          <Card className="p-5 space-y-2 border-sand">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Maintenance</span>
              <div className="w-8 h-8 rounded-md bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-sm">
                <Wrench className="w-4 h-4 text-amber-700" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-amber-700">
              {isLoading ? <Skeleton className="h-8 w-12" /> : maintenanceRooms}
            </div>
            <p className="text-[11px] text-muted">Under repair / blocked</p>
          </Card>

          {/* Total Room Types */}
          <Card className="p-5 space-y-2 border-sand">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Room Categories</span>
              <div className="w-8 h-8 rounded-md bg-gold-50 text-gold-700 flex items-center justify-center font-bold text-sm">
                <Tag className="w-4 h-4 text-gold-700" />
              </div>
            </div>
            <div className="text-3xl font-serif font-bold text-gold-700">
              {isLoading ? <Skeleton className="h-8 w-12" /> : totalRoomTypes}
            </div>
            <p className="text-[11px] text-muted">Categories defined</p>
          </Card>
        </div>
      </div>


      {/* Quick Action Navigation Cards */}
      <div className="space-y-4">
        <h2 className="text-base font-serif font-bold text-forest-950">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="p-6 space-y-4 flex flex-col justify-between border-sand">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center font-bold">
                <Key className="w-5 h-5 text-emerald-800" />
              </div>
              <h3 className="font-serif font-bold text-forest-950 text-base">Guest Stays</h3>
              <p className="text-xs text-muted leading-relaxed">
                Check guests in/out, view expected arrivals/departures, and mark no-shows.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={() => navigate('/admin/stays')}
              className="w-full text-xs justify-between bg-emerald-800 hover:bg-emerald-900 text-white"
            >
              <span>Manage Guest Stays</span>
              <span>&rarr;</span>
            </Button>
          </Card>

          <Card className="p-6 space-y-4 flex flex-col justify-between border-sand">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-lg bg-gold-50 text-gold-700 flex items-center justify-center font-bold">
                <CalendarDays className="w-5 h-5 text-gold-700" />
              </div>
              <h3 className="font-serif font-bold text-forest-950 text-base">Reservations</h3>
              <p className="text-xs text-muted leading-relaxed">
                Filter bookings, view stay details, process cancellations & refunds.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/admin/bookings')}
              className="w-full text-xs justify-between"
            >
              <span>Manage Bookings</span>
              <span>&rarr;</span>
            </Button>
          </Card>

          <Card className="p-6 space-y-4 flex flex-col justify-between border-sand">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-lg bg-gold-50 text-gold-700 flex items-center justify-center font-bold">
                <Hotel className="w-5 h-5 text-gold-700" />
              </div>
              <h3 className="font-serif font-bold text-forest-950 text-base">Lodge Info</h3>
              <p className="text-xs text-muted leading-relaxed">
                Update lodge details, contact info, check-in/out times, and map link.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/admin/lodge')}
              className="w-full text-xs justify-between"
            >
              <span>Manage Lodge</span>
              <span>&rarr;</span>
            </Button>
          </Card>

          <Card className="p-6 space-y-4 flex flex-col justify-between border-sand">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-lg bg-forest-50 text-forest-800 flex items-center justify-center font-bold">
                <FolderTree className="w-5 h-5 text-forest-800" />
              </div>
              <h3 className="font-serif font-bold text-forest-950 text-base">Room Categories</h3>
              <p className="text-xs text-muted leading-relaxed">
                Define room types (Deluxe Suite, Standard Room, Cottage, etc.).
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/admin/room-types')}
              className="w-full text-xs justify-between"
            >
              <span>Manage Categories</span>
              <span>&rarr;</span>
            </Button>
          </Card>

          <Card className="p-6 space-y-4 flex flex-col justify-between border-sand">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center font-bold">
                <DoorOpen className="w-5 h-5 text-emerald-800" />
              </div>
              <h3 className="font-serif font-bold text-forest-950 text-base">Physical Rooms</h3>
              <p className="text-xs text-muted leading-relaxed">
                Manage room numbers, prices, capacity, status, and photos.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              onClick={() => navigate('/admin/rooms')}
              className="w-full text-xs justify-between"
            >
              <span>Manage Rooms</span>
              <span>&rarr;</span>
            </Button>
          </Card>

          <Card className="p-6 space-y-4 flex flex-col justify-between border-sand">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5 text-amber-800" />
              </div>
              <h3 className="font-serif font-bold text-forest-950 text-base">Amenities</h3>
              <p className="text-xs text-muted leading-relaxed">
                Manage global amenities like Wi-Fi, Pool, Parking, and Power Backup.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/admin/amenities')}
              className="w-full text-xs justify-between"
            >
              <span>Manage Amenities</span>
              <span>&rarr;</span>
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}


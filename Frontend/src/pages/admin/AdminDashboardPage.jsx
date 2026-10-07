import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Card from '../../components/ui/Card.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';

export default function AdminDashboardPage() {
  const navigate = useNavigate();

  // Fetch lodges
  const { data: lodgesData, isLoading: lodgesLoading, error: lodgesError } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getLodges(),
  });

  const primaryLodge = lodgesData?.data?.[0];
  const lodgeId = primaryLodge?.id;

  // Fetch all rooms (Admin query includes all statuses)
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

  const rooms = roomsData?.data || [];
  const roomTypes = roomTypesData?.data || [];

  const totalRooms = rooms.length;
  const activeRooms = rooms.filter((r) => r.status === 'ACTIVE').length;
  const maintenanceRooms = rooms.filter((r) => r.status === 'MAINTENANCE').length;
  const inactiveRooms = rooms.filter((r) => r.status === 'INACTIVE').length;
  const totalRoomTypes = roomTypes.length;

  const isLoading = lodgesLoading || roomsLoading || roomTypesLoading;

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
              : 'Manage physical rooms, room categories, global amenities, and property information.'}
          </p>
        </div>
      </div>

      {lodgesError && (
        <Alert variant="danger" title="Failed to load lodge information">
          {lodgesError.response?.data?.message || lodgesError.message}
        </Alert>
      )}

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Physical Rooms */}
        <Card className="p-5 space-y-2 border-sand">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Total Rooms</span>
            <div className="w-8 h-8 rounded-md bg-forest-50 text-forest-800 flex items-center justify-center font-bold text-sm">
              🏢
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
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Active</span>
            <div className="w-8 h-8 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm">
              ✅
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
              🛠️
            </div>
          </div>
          <div className="text-3xl font-serif font-bold text-amber-700">
            {isLoading ? <Skeleton className="h-8 w-12" /> : maintenanceRooms}
          </div>
          <p className="text-[11px] text-muted">Under repair / blocked</p>
        </Card>

        {/* Inactive Rooms */}
        <Card className="p-5 space-y-2 border-sand">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Inactive</span>
            <div className="w-8 h-8 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-sm">
              ⛔
            </div>
          </div>
          <div className="text-3xl font-serif font-bold text-slate-600">
            {isLoading ? <Skeleton className="h-8 w-12" /> : inactiveRooms}
          </div>
          <p className="text-[11px] text-muted">Removed from list</p>
        </Card>

        {/* Total Room Types */}
        <Card className="p-5 space-y-2 border-sand">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">Room Types</span>
            <div className="w-8 h-8 rounded-md bg-gold-50 text-gold-700 flex items-center justify-center font-bold text-sm">
              🏷️
            </div>
          </div>
          <div className="text-3xl font-serif font-bold text-gold-700">
            {isLoading ? <Skeleton className="h-8 w-12" /> : totalRoomTypes}
          </div>
          <p className="text-[11px] text-muted">Categories defined</p>
        </Card>
      </div>

      {/* Quick Action Navigation Cards */}
      <div className="space-y-4">
        <h2 className="text-base font-serif font-bold text-forest-950">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="p-6 space-y-4 flex flex-col justify-between border-sand">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-lg bg-gold-50 text-gold-700 flex items-center justify-center font-bold">
                🏨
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
                📂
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
                🚪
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
                ✨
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


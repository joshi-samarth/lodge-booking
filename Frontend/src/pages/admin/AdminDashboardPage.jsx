import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';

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
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 bg-purple-500/30 text-purple-200 rounded-full backdrop-blur-sm border border-purple-400/20">
            Property Overview
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {primaryLodge ? primaryLodge.name : 'Lodge Management Dashboard'}
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm">
            {primaryLodge
              ? `${primaryLodge.addressLine}, ${primaryLodge.city}, ${primaryLodge.state}`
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-6">
        {/* Total Physical Rooms */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-2 hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Total Rooms</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-sm">
              🏢
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900">
            {isLoading ? <span className="animate-pulse">...</span> : totalRooms}
          </div>
          <p className="text-[11px] text-slate-400">Physical inventory units</p>
        </div>

        {/* Active Rooms */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-2 hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Active</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-sm">
              ✅
            </div>
          </div>
          <div className="text-3xl font-extrabold text-emerald-600">
            {isLoading ? <span className="animate-pulse">...</span> : activeRooms}
          </div>
          <p className="text-[11px] text-slate-400">Operational & bookable</p>
        </div>

        {/* Maintenance Rooms */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-2 hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Maintenance</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-sm">
              🛠️
            </div>
          </div>
          <div className="text-3xl font-extrabold text-amber-600">
            {isLoading ? <span className="animate-pulse">...</span> : maintenanceRooms}
          </div>
          <p className="text-[11px] text-slate-400">Under repair / cleaning</p>
        </div>

        {/* Inactive Rooms */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-2 hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Inactive</span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-sm">
              ⛔
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-600">
            {isLoading ? <span className="animate-pulse">...</span> : inactiveRooms}
          </div>
          <p className="text-[11px] text-slate-400">Removed from inventory</p>
        </div>

        {/* Total Room Types */}
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-2 hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Room Types</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-sm">
              🏷️
            </div>
          </div>
          <div className="text-3xl font-extrabold text-purple-600">
            {isLoading ? <span className="animate-pulse">...</span> : totalRoomTypes}
          </div>
          <p className="text-[11px] text-slate-400">Category classifications</p>
        </div>
      </div>

      {/* Quick Action Navigation Cards */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Admin Shortcuts</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                🏨
              </div>
              <h3 className="font-bold text-slate-900 text-base">Lodge Information</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Update lodge details, contact info, check-in/out times, and property-wide amenities.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/admin/lodge')}
              className="w-full text-xs"
            >
              Manage Lodge &rarr;
            </Button>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                📂
              </div>
              <h3 className="font-bold text-slate-900 text-base">Room Categories</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Define room types (Deluxe Suite, Standard Room, Mountain View, etc.) and slugs.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/admin/room-types')}
              className="w-full text-xs"
            >
              Manage Room Types &rarr;
            </Button>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                🚪
              </div>
              <h3 className="font-bold text-slate-900 text-base">Physical Rooms</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Add physical room numbers, update pricing, occupancy, status, and room amenities.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/admin/rooms')}
              className="w-full text-xs"
            >
              Manage Rooms &rarr;
            </Button>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                ✨
              </div>
              <h3 className="font-bold text-slate-900 text-base">Global Amenities</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Create and manage amenities like Wi-Fi, Air Conditioning, Parking, and Swimming Pool.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/admin/amenities')}
              className="w-full text-xs"
            >
              Manage Amenities &rarr;
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

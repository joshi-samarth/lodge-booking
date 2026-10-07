import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Select from '../../components/ui/Select.jsx';

export default function PublicRoomsPage() {
  const [selectedType, setSelectedType] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [adults, setAdults] = useState('');

  // 1. Fetch Primary Lodge
  const { data: lodgeData } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodge = lodgeData;

  // 2. Fetch Room Types
  const { data: roomTypesData } = useQuery({
    queryKey: ['public-room-types', lodge?.id],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodge.id),
    enabled: Boolean(lodge?.id),
  });

  const roomTypes = roomTypesData?.data || [];

  // 3. Fetch Public Active Physical Rooms
  const {
    data: roomsData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['public-rooms', lodge?.id, selectedType, minPrice, maxPrice, adults],
    queryFn: () =>
      roomApi.getRooms({
        lodgeId: lodge?.id,
        roomTypeId: selectedType || undefined,
        minPrice: minPrice || undefined,
        maxPrice: maxPrice || undefined,
        adults: adults || undefined,
      }),
  });

  const rooms = roomsData?.data || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Available Rooms &amp; Rates</h1>
        <p className="text-slate-500 text-sm mt-1">
          Explore comfortable physical rooms available at {lodge?.name || 'our lodge'}.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <Select
          label="Room Type"
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          options={[
            { value: '', label: 'All Room Types' },
            ...roomTypes.map((rt) => ({ value: rt.id, label: rt.name })),
          ]}
        />

        <Input
          label="Min Price (₹)"
          type="number"
          placeholder="e.g. 1000"
          value={minPrice}
          onChange={(e) => setMinPrice(e.target.value)}
        />

        <Input
          label="Max Price (₹)"
          type="number"
          placeholder="e.g. 5000"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
        />

        <Input
          label="Min Adults Capacity"
          type="number"
          placeholder="e.g. 2"
          value={adults}
          onChange={(e) => setAdults(e.target.value)}
        />
      </div>

      {/* Rooms Grid */}
      {isLoading ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-600 border-t-transparent mb-3" />
          <p className="text-sm font-semibold text-slate-600">Loading rooms inventory...</p>
        </div>
      ) : isError ? (
        <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 text-rose-700">
          <h3 className="font-bold text-base mb-1">Could Not Load Rooms</h3>
          <p className="text-sm">{error?.response?.data?.message || 'Unable to retrieve physical room listings.'}</p>
        </div>
      ) : rooms.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <h3 className="text-lg font-bold text-slate-800">No Rooms Match Your Criteria</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Try resetting your price or occupancy filters to browse all available rooms.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {rooms.map((room) => {
            const primaryImg = room.images?.find((img) => img.isPrimary) || room.images?.[0];
            const roomTypeName = room.roomType?.name || 'Standard Room';

            return (
              <div
                key={room.id}
                className="group bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
              >
                {/* Room Image */}
                <div className="relative aspect-4/3 w-full bg-slate-900 overflow-hidden">
                  {primaryImg ? (
                    <img
                      src={primaryImg.url}
                      alt={room.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
                      <svg className="w-10 h-10 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5" />
                      </svg>
                      <span className="text-xs font-semibold mt-1">Photo coming soon</span>
                    </div>
                  )}

                  {/* Room Number Badge */}
                  <div className="absolute top-3 left-3 bg-slate-900/80 backdrop-blur-xs text-white px-2.5 py-1 rounded-lg text-xs font-bold font-mono shadow-md">
                    Room {room.roomNumber}
                  </div>

                  {/* Room Type Tag */}
                  <div className="absolute bottom-3 left-3 bg-purple-600 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider shadow-md">
                    {roomTypeName}
                  </div>
                </div>

                {/* Card Content */}
                <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 group-hover:text-purple-600 transition-colors">
                      {room.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {room.description || 'Comfortable, well-maintained room with premium bedding and modern amenities.'}
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs text-slate-600 font-medium">
                      <span>Max Occupancy:</span>
                      <span className="font-bold text-slate-900">
                        {room.maxAdults} Adults{room.maxChildren > 0 ? `, ${room.maxChildren} Children` : ''}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xl font-extrabold text-slate-900">
                          {formatCurrency(room.pricePerNight)}
                        </span>
                        <span className="text-xs text-slate-400 font-normal"> / night</span>
                      </div>
                      <Link to={`/rooms/${room.id}`}>
                        <Button type="button" className="text-xs py-2 px-4">
                          View Details
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

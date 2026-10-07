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
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';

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

  const handleResetFilters = () => {
    setSelectedType('');
    setMinPrice('');
    setMaxPrice('');
    setAdults('');
  };

  const hasActiveFilters = Boolean(selectedType || minPrice || maxPrice || adults);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <PageHeader
        title="Available Rooms & Rates"
        subtitle={`Explore physical accommodations available at ${lodge?.name || 'our lodge'}.`}
      />

      {/* Filter Bar */}
      <Card className="p-5">
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#EDE6DB]/60">
          <span className="text-xs font-bold text-[#B78A50] uppercase tracking-wider">Filter Rooms</span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs text-[#23473D] font-bold hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <Select
            label="Room Category"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            options={[
              { value: '', label: 'All Room Types' },
              ...roomTypes.map((rt) => ({ value: rt.id, label: rt.name })),
            ]}
          />

          <Input
            label="Min Price (₹ INR)"
            type="number"
            placeholder="e.g. 1000"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
          />

          <Input
            label="Max Price (₹ INR)"
            type="number"
            placeholder="e.g. 5000"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />

          <Input
            label="Adults Capacity"
            type="number"
            placeholder="e.g. 2"
            value={adults}
            onChange={(e) => setAdults(e.target.value)}
          />
        </div>
      </Card>

      {/* Rooms Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <Skeleton variant="card" count={6} />
        </div>
      ) : isError ? (
        <EmptyState
          icon="⚠️"
          title="Could Not Load Rooms"
          description={error?.response?.data?.message || 'Unable to retrieve physical room listings.'}
        />
      ) : rooms.length === 0 ? (
        <EmptyState
          icon="🔍"
          title="No Rooms Match Your Criteria"
          description="Try resetting your price or capacity filters to browse all physical rooms."
          actionLabel="Reset Filters"
          onAction={handleResetFilters}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {rooms.map((room) => {
            const primaryImg = room.images?.find((img) => img.isPrimary) || room.images?.[0];
            const roomTypeName = room.roomType?.name || 'Standard Room';

            return (
              <Card
                key={room.id}
                hoverable
                className="group p-0 overflow-hidden flex flex-col justify-between"
              >
                {/* Room Image */}
                <div className="relative aspect-4/3 w-full bg-[#EDE6DB]/40 overflow-hidden">
                  {primaryImg ? (
                    <img
                      src={primaryImg.url}
                      alt={room.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#717A74]">
                      <svg className="w-10 h-10 text-[#B78A50]/60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5" />
                      </svg>
                      <span className="text-xs font-semibold mt-1">Photo coming soon</span>
                    </div>
                  )}

                  {/* Room Number Badge */}
                  <div className="absolute top-3 left-3 bg-[#252A27]/90 backdrop-blur-xs text-white px-2.5 py-1 rounded-lg text-xs font-bold font-mono shadow-md">
                    Room {room.roomNumber}
                  </div>

                  {/* Room Type Tag */}
                  <div className="absolute bottom-3 left-3">
                    <Badge variant="gold">{roomTypeName}</Badge>
                  </div>
                </div>

                {/* Card Content */}
                <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-[#252A27] group-hover:text-[#23473D] transition-colors font-serif">
                      {room.name}
                    </h3>
                    <p className="text-xs text-[#717A74] mt-1 line-clamp-2">
                      {room.description || 'Comfortable, well-maintained room with premium bedding and modern amenities.'}
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[#EDE6DB]/60">
                    <div className="flex items-center justify-between text-xs text-[#717A74] font-medium">
                      <span>Max Occupancy:</span>
                      <span className="font-bold text-[#252A27]">
                        {room.maxAdults} Adults{room.maxChildren > 0 ? `, ${room.maxChildren} Children` : ''}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xl font-extrabold text-[#23473D]">
                          {formatCurrency(room.pricePerNight)}
                        </span>
                        <span className="text-xs text-[#717A74]"> / night</span>
                      </div>
                      <Link to={`/rooms/${room.id}`}>
                        <Button type="button" variant="gold" className="text-xs py-2 px-4">
                          View Details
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
    </div>
  );
}

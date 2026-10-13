import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { imageApi } from '../../api/image.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { Hotel, Clock, FileText, DoorOpen, CheckCircle2, Phone, Mail, MapPin } from 'lucide-react';

import BookingSearch from '../../components/booking/BookingSearch.jsx';

export default function HomePage() {
  // 1. Fetch Primary Lodge
  const { data: lodgesData, isLoading: isLodgeLoading } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodge = lodgesData;
  const lodgeId = lodge?.id;

  // 2. Fetch Lodge Amenities
  const { data: amenitiesData } = useQuery({
    queryKey: ['public-lodge-amenities', lodgeId],
    queryFn: () => lodgeApi.getLodgeAmenities(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const amenities = amenitiesData?.data || [];

  // 3. Fetch Lodge Gallery Images
  const { data: imagesData } = useQuery({
    queryKey: ['public-lodge-images', lodgeId],
    queryFn: () => imageApi.getLodgeImages(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const images = imagesData?.data || [];
  const primaryImage = images.find((img) => img.isPrimary) || images[0];

  // 4. Fetch Featured Active Rooms (limit to 3 for preview)
  const { data: roomsData, isLoading: isRoomsLoading } = useQuery({
    queryKey: ['public-featured-rooms', lodgeId],
    queryFn: () => roomApi.getRooms({ lodgeId, limit: 3 }),
    enabled: Boolean(lodgeId),
  });

  const featuredRooms = (roomsData?.data || []).slice(0, 3);

  // 5. Fetch Cancellation Rules
  const { data: cancellationData } = useQuery({
    queryKey: ['public-cancellation-rules', lodgeId],
    queryFn: () => cancellationRuleApi.getCancellationRules(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const cancellationRules = cancellationData?.data || [];
  const sortedCancellationRules = [...cancellationRules].sort(
    (a, b) => b.minHoursBeforeCheckIn - a.minHoursBeforeCheckIn
  );

  if (isLodgeLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center space-y-4">
        <Skeleton variant="circle" className="mx-auto" />
        <Skeleton variant="text" className="max-w-md mx-auto h-8" />
        <p className="text-sm font-semibold text-[#717A74]">Welcome! Loading lodge details...</p>
      </div>
    );
  }

  if (!lodge) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <EmptyState
          icon={<Hotel className="w-8 h-8 text-[#23473D]" />}
          title="Welcome to Lodge Booking"
          description="No lodge property information has been configured yet. Admins can initialize property details in the Admin Portal."
          actionLabel="Browse Available Rooms"
          actionTo="/rooms"
        />
      </div>
    );
  }

  return (
    <div className="space-y-16 pb-12">
      {/* Hero Banner Section */}
      <section className="relative bg-[#23473D] text-[#FAF8F4] overflow-hidden py-20 md:py-32">
        {primaryImage ? (
          <div className="absolute inset-0 z-0 opacity-30">
            <img
              src={primaryImage.url}
              alt={lodge.name}
              className="w-full h-full object-cover filter blur-[2px]"
            />
          </div>
        ) : (
          <div className="absolute inset-0 z-0 bg-gradient-to-br from-[#23473D] via-[#19342C] to-[#252A27]" />
        )}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest bg-[#B78A50]/30 text-[#FAF8F4] border border-[#B78A50]/50 backdrop-blur-xs">
            Welcome to {lodge.city || 'Our Lodge'}
          </span>
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-tight font-serif">
            {lodge.name}
          </h1>
          <p className="text-[#FAF8F4]/80 text-base sm:text-xl max-w-2xl mx-auto leading-relaxed">
            {lodge.description || 'Experience peaceful mountain lodging with comfortable physical rooms, top amenities, and dedicated hospitality.'}
          </p>
          {/* Embedded Date Search Box */}
          <div className="pt-6 text-left max-w-5xl mx-auto">
            <BookingSearch variant="hero" />
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Quick Details & Policies Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Location & Address */}
          <Card className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EDE6DB]/60 text-[#23473D] flex items-center justify-center font-bold text-xl">
              <MapPin className="w-6 h-6 text-[#23473D]" />
            </div>
            <h3 className="font-bold text-[#252A27] text-lg font-serif">Location &amp; Address</h3>
            <p className="text-xs text-[#717A74] leading-relaxed">
              {lodge.addressLine && `${lodge.addressLine}, `}
              {lodge.city && `${lodge.city}, `}
              {lodge.state && `${lodge.state}, `}
              {lodge.country} {lodge.pincode}
            </p>
            {(lodge.phone || lodge.email) && (
              <div className="pt-3 border-t border-[#EDE6DB]/60 text-xs text-[#717A74] space-y-1.5">
                {lodge.phone && <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-[#23473D]" /> {lodge.phone}</p>}
                {lodge.email && <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-[#23473D]" /> {lodge.email}</p>}
              </div>
            )}
            {lodge.googleMapsUrl && (
              <div className="pt-3 border-t border-[#EDE6DB]/60">
                <a
                  href={lodge.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center w-full px-4 py-2.5 bg-[#23473D] hover:bg-[#19342C] text-white font-semibold text-xs rounded-xl shadow-xs transition-colors gap-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  Get Directions in Google Maps
                </a>
              </div>
            )}
          </Card>

          {/* Timings */}
          <Card className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EDE6DB]/60 text-[#23473D] flex items-center justify-center font-bold text-xl">
              <Clock className="w-6 h-6 text-[#23473D]" />
            </div>
            <h3 className="font-bold text-[#252A27] text-lg font-serif">Check-In &amp; Check-Out</h3>
            <div className="text-xs text-[#717A74] space-y-3 pt-1">
              <div className="flex justify-between items-center py-2 border-b border-[#EDE6DB]/60">
                <span className="font-medium">Standard Check-In:</span>
                <span className="font-bold text-[#23473D] bg-[#23473D]/10 px-2.5 py-1 rounded-lg">
                  {lodge.checkInTime || '14:00'}
                </span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="font-medium">Standard Check-Out:</span>
                <span className="font-bold text-[#23473D] bg-[#23473D]/10 px-2.5 py-1 rounded-lg">
                  {lodge.checkOutTime || '11:00'}
                </span>
              </div>
            </div>
          </Card>

          {/* House Rules */}
          <Card className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EDE6DB]/60 text-[#23473D] flex items-center justify-center font-bold text-xl">
              <FileText className="w-6 h-6 text-[#23473D]" />
            </div>
            <h3 className="font-bold text-[#252A27] text-lg font-serif">House Rules</h3>
            <p className="text-xs text-[#717A74] leading-relaxed">
              {lodge.houseRules || 'Standard guest guidelines apply. Valid government identity proof is required upon arrival at check-in.'}
            </p>
          </Card>
        </div>

        {/* Featured Rooms Section */}
        <div className="space-y-6">
          <div className="flex items-end justify-between border-b border-[#EDE6DB] pb-4">
            <div>
              <span className="text-xs font-bold text-[#B78A50] uppercase tracking-widest">Comfortable Stays</span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#252A27] font-serif mt-1">Featured Physical Rooms</h2>
            </div>
            <Link to="/rooms">
              <Button type="button" variant="outline" className="text-xs py-2 px-4">
                View All Rooms →
              </Button>
            </Link>
          </div>

          {isRoomsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Skeleton variant="card" count={3} />
            </div>
          ) : featuredRooms.length === 0 ? (
            <EmptyState
              icon={<DoorOpen className="w-8 h-8 text-[#23473D]" />}
              title="No Rooms Available Currently"
              description="Check back soon as room inventory is being configured."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {featuredRooms.map((room) => {
                const primaryImg = room.images?.find((img) => img.isPrimary) || room.images?.[0];
                return (
                  <Card key={room.id} hoverable className="flex flex-col justify-between overflow-hidden p-0">
                    <div className="relative aspect-4/3 w-full bg-[#EDE6DB]/50 overflow-hidden">
                      {primaryImg ? (
                        <img
                          src={primaryImg.url}
                          alt={room.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-[#717A74]">
                          <span className="text-xs font-semibold">Photo coming soon</span>
                        </div>
                      )}
                      <div className="absolute top-3 left-3 bg-[#252A27]/90 text-white px-2.5 py-1 rounded-lg text-xs font-bold font-mono">
                        Room {room.roomNumber}
                      </div>
                    </div>
                    <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h3 className="font-bold text-[#252A27] text-base">{room.name}</h3>
                          <Badge variant="forest">{room.roomType?.name || 'Standard'}</Badge>
                        </div>
                        <p className="text-xs text-[#717A74] line-clamp-2">
                          {room.description || 'Comfortable physical room with high quality bedding and amenities.'}
                        </p>
                      </div>
                      <div className="pt-3 border-t border-[#EDE6DB]/60 flex items-center justify-between">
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
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Lodge Amenities */}
        {amenities.length > 0 && (
          <Card className="space-y-6 p-8">
            <div>
              <span className="text-xs font-bold text-[#B78A50] uppercase tracking-widest">Included Facilities</span>
              <h2 className="text-2xl font-bold text-[#252A27] font-serif mt-1">Property-Wide Amenities</h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {amenities.map((amenity) => (
                <div
                  key={amenity.id}
                  className="flex items-center gap-3 p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EDE6DB] text-[#23473D] text-xs font-bold"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#B78A50] flex-shrink-0" />
                  <span>{amenity.name}</span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Property Gallery Preview */}
        {images.length > 0 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-[#EDE6DB] pb-4">
              <div>
                <span className="text-xs font-bold text-[#B78A50] uppercase tracking-widest">Visual Experience</span>
                <h2 className="text-2xl font-bold text-[#252A27] font-serif mt-1">Property Photos</h2>
              </div>
              <span className="text-xs text-[#717A74] font-semibold">{images.length} Photos</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {images.slice(0, 4).map((img, idx) => (
                <div
                  key={img.id}
                  className="aspect-4/3 rounded-2xl overflow-hidden border border-[#EDE6DB] bg-[#FAF8F4]"
                >
                  <img
                    src={img.url}
                    alt={`Lodge photo ${idx + 1}`}
                    loading="lazy"
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Cancellation Policy Overview */}
        {sortedCancellationRules.length > 0 && (
          <Card className="space-y-6 p-8">
            <div>
              <span className="text-xs font-bold text-[#B78A50] uppercase tracking-widest">Transparent Policy</span>
              <h2 className="text-2xl font-bold text-[#252A27] font-serif mt-1">Cancellation Rules</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {sortedCancellationRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-4 rounded-xl bg-[#FAF8F4] border border-[#EDE6DB] text-xs space-y-1.5"
                >
                  <p className="font-bold text-[#23473D]">
                    {formatHoursDuration(rule.minHoursBeforeCheckIn)}
                  </p>
                  <p className="text-[#252A27] font-extrabold text-base">
                    {rule.refundPercentage}% Refund
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

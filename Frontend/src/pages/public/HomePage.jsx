import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { imageApi } from '../../api/image.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import {
  Hotel,
  Clock,
  FileText,
  DoorOpen,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  Users,
  BedDouble,
  Wifi,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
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
        <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading City Lodge details...</p>
      </div>
    );
  }

  // Fallback hero background if property image isn't set yet
  const heroImageSrc =
    primaryImage?.url ||
    'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1920&q=80';

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="relative px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <div className="max-w-7xl mx-auto">
          <div className="relative rounded-2xl overflow-hidden min-h-[460px] sm:min-h-[500px] flex flex-col justify-between p-6 sm:p-12 lg:p-16 shadow-lg">
            {/* Background Image */}
            <img
              src={getOptimizedImageUrl(heroImageSrc, { width: 1600 })}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              alt={lodge?.name || 'City Lodge Hotel Room'}
              className="absolute inset-0 w-full h-full object-cover z-0"
            />
            {/* Dark & Gradient Overlay for legibility */}
            <div className="absolute inset-0 z-1 bg-gradient-to-r from-[#101A20]/90 via-[#101A20]/75 to-transparent" />
            <div className="absolute inset-0 z-1 bg-black/20" />

            {/* Hero Copy */}
            <div className="relative z-10 max-w-2xl space-y-3 pt-4">
              <span className="inline-block text-xs font-bold uppercase tracking-widest text-[#D79B72]">
                WELCOME TO {lodge?.name ? lodge.name.toUpperCase() : 'CITY LODGE'}
              </span>
              <h1 className="text-3xl sm:text-5xl lg:text-5xl font-bold tracking-tight text-white leading-[1.15]">
                Comfortable Stays in the Heart of the City
              </h1>
              <p className="text-[#F7F5F0]/90 text-sm sm:text-base leading-relaxed pt-1 max-w-xl">
                {lodge?.description ||
                  'Clean rooms, modern amenities, and a convenient location for business and leisure travelers.'}
              </p>
            </div>

            {/* Embedded Availability Search Bar */}
            <div className="relative z-10 pt-8 mt-auto max-w-4xl">
              <BookingSearch variant="hero" />
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Featured Rooms Section */}
        <section id="rooms" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Featured Rooms
              </h2>
              <p className="text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] mt-1">
                Explore our well-maintained rooms designed for a comfortable city stay.
              </p>
            </div>
            <Link
              to="/rooms"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B77952] dark:text-[#D79B72] hover:underline"
            >
              <span>View All Rooms</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {isRoomsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Skeleton variant="card" count={3} />
            </div>
          ) : featuredRooms.length === 0 ? (
            <EmptyState
              icon={<DoorOpen className="w-6 h-6 text-[#1F3442] dark:text-[#D79B72]" />}
              title="No Rooms Available Currently"
              description="Check back soon as room inventory is being configured."
              actionLabel="Browse Available Rooms"
              actionTo="/rooms"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {featuredRooms.map((room) => {
                const primaryImg = room.images?.find((img) => img.isPrimary) || room.images?.[0];
                const fallbackRoomImg =
                  'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80';

                return (
                  <Card
                    key={room.id}
                    hoverable
                    className="flex flex-col justify-between overflow-hidden p-0 rounded-xl border-[#DCD7CF] dark:border-[#40515A]"
                  >
                    {/* Room Image */}
                    <div className="relative aspect-16/10 w-full bg-[#F0EBE4] dark:bg-[#101A20] overflow-hidden flex items-center justify-center">
                      <img
                        src={getOptimizedImageUrl(primaryImg ? primaryImg.url : fallbackRoomImg, { width: 600 })}
                        loading="lazy"
                        decoding="async"
                        alt={room.name}
                        onError={(e) => {
                          e.target.style.display = 'none';
                          const fallback = e.target.parentElement.querySelector('.home-image-fallback');
                          if (fallback) fallback.style.display = 'flex';
                        }}
                        className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                      <div className="home-image-fallback hidden w-full h-full flex-col items-center justify-center text-[#38444B] dark:text-[#CDD5D8]">
                        <BedDouble className="w-8 h-8 text-[#B77952] mb-1.5 opacity-60" />
                        <span className="text-xs font-semibold">Room Preview</span>
                      </div>
                      <div className="absolute top-3 left-3 bg-[#1F3442]/90 text-white px-2 py-0.5 rounded text-[11px] font-semibold font-mono shadow-xs">
                        Room {room.roomNumber}
                      </div>
                    </div>

                    {/* Room Details */}
                    <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-base text-[#1F3442] dark:text-[#F7F5F0]">
                            {room.name}
                          </h3>
                        </div>
                        <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] line-clamp-1">
                          {room.description || 'Spacious, elegant, and comfortable city room.'}
                        </p>

                        {/* Inline Amenities with Icons */}
                        <div className="flex flex-wrap items-center gap-3 pt-2 text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                          <span className="flex items-center gap-1 font-medium">
                            <Users className="w-3.5 h-3.5 text-[#B77952]" />
                            {room.maxGuests || 2} Guests
                          </span>
                          <span className="flex items-center gap-1 font-medium">
                            <BedDouble className="w-3.5 h-3.5 text-[#B77952]" />
                            {room.roomType?.name || '1 King Bed'}
                          </span>
                          <span className="flex items-center gap-1 font-medium">
                            <Wifi className="w-3.5 h-3.5 text-[#B77952]" />
                            Free Wi-Fi
                          </span>
                        </div>
                      </div>

                      {/* Bottom Pricing & View Details Action */}
                      <div className="pt-3 border-t border-[#DCD7CF] dark:border-[#40515A] flex items-center justify-between">
                        <div>
                          <span className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                            {formatCurrency(room.pricePerNight)}
                          </span>
                          <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]"> / night</span>
                        </div>
                        <Link to={`/rooms/${room.id}`}>
                          <Button
                            type="button"
                            variant="outline"
                            className="text-xs py-1.5 px-3.5 font-semibold"
                          >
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
        </section>

        {/* Property Information Cards Grid */}
        <section id="about" className="space-y-6">
          <div className="border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
            <h2 className="text-xl sm:text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              Property Information
            </h2>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
              Everything you need to know about your upcoming stay at City Lodge.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Location & Address */}
            <Card id="location" className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#D79B72] flex items-center justify-center font-bold">
                <MapPin className="w-5 h-5 text-[#B77952]" />
              </div>
              <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">
                Location &amp; Address
              </h3>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
                {lodge?.addressLine && `${lodge.addressLine}, `}
                {lodge?.city && `${lodge.city}, `}
                {lodge?.state && `${lodge.state}, `}
                {lodge?.country} {lodge?.pincode}
              </p>
              {(lodge?.phone || lodge?.email) && (
                <div className="pt-2 border-t border-[#DCD7CF] dark:border-[#40515A] text-xs text-[#38444B] dark:text-[#CDD5D8] space-y-1.5">
                  {lodge?.phone && (
                    <p className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-[#B77952]" /> {lodge.phone}
                    </p>
                  )}
                  {lodge?.email && (
                    <p className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-[#B77952]" /> {lodge.email}
                    </p>
                  )}
                </div>
              )}
            </Card>

            {/* Check-In & Check-Out Timings */}
            <Card className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#D79B72] flex items-center justify-center font-bold">
                <Clock className="w-5 h-5 text-[#B77952]" />
              </div>
              <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">
                Check-In &amp; Check-Out
              </h3>
              <div className="text-xs text-[#38444B] dark:text-[#CDD5D8] space-y-2 pt-1">
                <div className="flex justify-between items-center py-1.5 border-b border-[#DCD7CF] dark:border-[#40515A]">
                  <span className="font-medium">Standard Check-In:</span>
                  <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-[#F0EBE4] dark:bg-[#243640] px-2.5 py-0.5 rounded">
                    {lodge?.checkInTime || '14:00'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1.5">
                  <span className="font-medium">Standard Check-Out:</span>
                  <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-[#F0EBE4] dark:bg-[#243640] px-2.5 py-0.5 rounded">
                    {lodge?.checkOutTime || '11:00'}
                  </span>
                </div>
              </div>
            </Card>

            {/* House Rules */}
            <Card id="house-rules" className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#D79B72] flex items-center justify-center font-bold">
                <FileText className="w-5 h-5 text-[#B77952]" />
              </div>
              <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">House Rules</h3>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
                {lodge?.houseRules ||
                  'Valid government photo identification is required at check-in. Quiet hours observed between 10:00 PM and 7:00 AM.'}
              </p>
            </Card>
          </div>
        </section>

        {/* Facilities & Amenities */}
        {amenities.length > 0 && (
          <section id="facilities" className="space-y-4">
            <div className="border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              <h2 className="text-xl sm:text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Common Facilities &amp; Amenities
              </h2>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                Enjoy property-wide conveniences provided during your stay.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {amenities.map((amenity) => (
                <div
                  key={amenity.id}
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] text-xs font-semibold"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#1EAA64] shrink-0" />
                  <span className="truncate">{amenity.name}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Cancellation Policy */}
        {sortedCancellationRules.length > 0 && (
          <section className="space-y-4">
            <div className="border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              <h2 className="text-xl sm:text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Cancellation Policy
              </h2>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                Clear and transparent cancellation tiers before check-in time.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {sortedCancellationRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-xs space-y-1.5"
                >
                  <p className="font-semibold text-[#38444B] dark:text-[#CDD5D8]">
                    {formatHoursDuration(rule.minHoursBeforeCheckIn)}
                  </p>
                  <p className="text-[#1F3442] dark:text-[#F7F5F0] font-bold text-base">
                    {rule.refundPercentage}% Refund
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

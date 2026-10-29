import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { imageApi } from '../../api/image.api.js';
import { roomApi } from '../../api/room.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { reviewApi } from '../../api/review.api.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDateTime.js';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer.js';
import { getAmenityIconComponent } from '../../utils/amenityIcons.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import {
  Hotel,
  MapPin,
  Phone,
  Mail,
  Clock,
  FileText,
  CheckCircle2,
  ExternalLink,
  BedDouble,
  Users,
  ShieldCheck,
  Star,
  MessageSquare,
  ArrowRight,
  Sparkles,
  Compass,
  Navigation,
} from 'lucide-react';

export default function LodgeDetailsPage() {
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const location = useLocation();

  // Scroll to hash target on mount or hash update
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const timer = setTimeout(() => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [location.hash]);

  // 1. Fetch Primary Lodge details
  const { data: lodgesData, isLoading: isLodgeLoading, isError: isLodgeError } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodge = lodgesData;
  const lodgeId = lodge?.id;

  // 2. Fetch Lodge Gallery Images
  const { data: imagesData } = useQuery({
    queryKey: ['public-lodge-images', lodgeId],
    queryFn: () => imageApi.getLodgeImages(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const images = imagesData?.data || [];
  const activeImage = images[selectedPhotoIndex] || images[0];

  // 3. Fetch Lodge Common Amenities
  const { data: amenitiesData } = useQuery({
    queryKey: ['public-lodge-amenities', lodgeId],
    queryFn: () => lodgeApi.getLodgeAmenities(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const amenities = amenitiesData?.data || [];

  // 4. Fetch Physical Rooms for Accommodations Preview
  const { data: roomsData, isLoading: isRoomsLoading } = useQuery({
    queryKey: ['public-lodge-rooms-preview', lodgeId],
    queryFn: () => roomApi.getRooms({ lodgeId, limit: 6 }),
    enabled: Boolean(lodgeId),
  });

  const rooms = roomsData?.data || [];

  // 5. Fetch Cancellation Policy Rules
  const { data: cancellationData } = useQuery({
    queryKey: ['public-cancellation-rules', lodgeId],
    queryFn: () => cancellationRuleApi.getCancellationRules(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const cancellationRules = cancellationData?.data || [];
  const sortedCancellationRules = [...cancellationRules].sort(
    (a, b) => b.minHoursBeforeCheckIn - a.minHoursBeforeCheckIn
  );

  // 6. Fetch Verified Guest Reviews
  const { data: reviewsData } = useQuery({
    queryKey: ['public-lodge-reviews', lodgeId],
    queryFn: () => reviewApi.getLodgeReviews(lodgeId, { limit: 10 }),
    enabled: Boolean(lodgeId),
  });

  const reviews = reviewsData?.data?.reviews || [];
  const reviewCount = reviewsData?.data?.pagination?.totalItems || reviews.length;

  if (isLodgeLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
        <Skeleton variant="text" className="h-10 w-1/3" />
        <Skeleton variant="rect" className="h-96 w-full rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton variant="card" count={3} />
        </div>
      </div>
    );
  }

  if (isLodgeError || !lodge) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <EmptyState
          icon={<Hotel className="w-8 h-8 text-[#B77952]" />}
          title="Lodge Information Unavailable"
          description="Could not load lodge property profile at this time. Please try refreshing."
          actionLabel="Return Home"
          actionTo="/"
        />
      </div>
    );
  }

  const fallbackHero =
    'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1600&q=80';
  const primaryHeroUrl = activeImage?.url || fallbackHero;

  const mapsUrl =
    lodge.googleMapsUrl ||
    (lodge.latitude && lodge.longitude
      ? `https://maps.google.com/?q=${lodge.latitude},${lodge.longitude}`
      : `https://maps.google.com/?q=${encodeURIComponent(
          `${lodge.name}, ${lodge.addressLine || ''}, ${lodge.city || ''}, ${lodge.country || ''}`
        )}`);

  const appleMapsUrl =
    lodge.latitude && lodge.longitude
      ? `https://maps.apple.com/?ll=${lodge.latitude},${lodge.longitude}&q=${encodeURIComponent(lodge.name)}`
      : `https://maps.apple.com/?q=${encodeURIComponent(
          `${lodge.name}, ${lodge.addressLine || ''}, ${lodge.city || ''}, ${lodge.country || ''}`
        )}`;

  const mapQuery =
    lodge.latitude && lodge.longitude
      ? `${lodge.latitude},${lodge.longitude}`
      : `${lodge.name}, ${lodge.addressLine || ''}, ${lodge.city || ''}, ${lodge.country || ''}`;

  const mapEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCD7CF] dark:border-[#40515A] pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B77952] dark:text-[#D79B72]">
            <Link to="/" className="hover:underline">Home</Link>
            <span>/</span>
            <span className="text-[#38444B] dark:text-[#CDD5D8]">Property Overview</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-4xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
              {lodge.name}
            </h1>
            <Badge variant="copper">Boutique City Lodge</Badge>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-[#38444B] dark:text-[#CDD5D8] pt-1">
            <MapPin className="w-3.5 h-3.5 text-[#B77952] shrink-0" />
            <span>
              {lodge.addressLine ? `${lodge.addressLine}, ` : ''}
              {lodge.city ? `${lodge.city}, ` : ''}
              {lodge.state ? `${lodge.state}, ` : ''}
              {lodge.country} {lodge.pincode ? `• ${lodge.pincode}` : ''}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/rooms">
            <Button type="button" variant="primary" className="text-xs py-2.5 px-5 shadow-xs font-bold">
              Check Room Availability
            </Button>
          </Link>
        </div>
      </div>

      {/* Property Photo Gallery Showcase */}
      <div className="space-y-4">
        <div className="relative aspect-16/9 sm:aspect-21/9 w-full rounded-2xl overflow-hidden bg-[#F0EBE4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] shadow-md flex items-center justify-center">
          <img
            src={getOptimizedImageUrl(primaryHeroUrl, { width: 1400 })}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            alt={lodge.name}
            className="w-full h-full object-cover transition-all duration-300"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D79B72]">
                Property Photography
              </p>
              <h2 className="text-lg sm:text-xl font-bold drop-shadow-sm">{lodge.name}</h2>
            </div>
            {images.length > 0 && (
              <span className="text-xs font-mono bg-black/60 px-2.5 py-1 rounded-md backdrop-blur-xs">
                Photo {selectedPhotoIndex + 1} of {images.length}
              </span>
            )}
          </div>
        </div>

        {/* Thumbnails strip */}
        {images.length > 1 && (
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
            {images.map((img, idx) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setSelectedPhotoIndex(idx)}
                className={`relative w-20 h-16 sm:w-28 sm:h-20 rounded-xl overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                  selectedPhotoIndex === idx
                    ? 'border-[#B77952] ring-2 ring-[#B77952]/40 scale-102'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
                aria-label={`View photo ${idx + 1}`}
              >
                <img
                  src={getOptimizedImageUrl(img.url, { width: 240 })}
                  alt={`Thumbnail ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quick Jump Section Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#DCD7CF] dark:border-[#40515A] text-xs font-semibold scrollbar-none">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('overview')?.scrollIntoView({ behavior: 'smooth' });
            window.history.pushState(null, '', '#overview');
          }}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] dark:hover:text-[#D79B72] hover:border-[#B77952] whitespace-nowrap shadow-2xs transition-colors"
        >
          Property Overview
        </a>
        <a
          href="#facilities"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('facilities')?.scrollIntoView({ behavior: 'smooth' });
            window.history.pushState(null, '', '#facilities');
          }}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] dark:hover:text-[#D79B72] hover:border-[#B77952] whitespace-nowrap shadow-2xs transition-colors"
        >
          Facilities &amp; Amenities
        </a>
        <a
          href="#location"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('location')?.scrollIntoView({ behavior: 'smooth' });
            window.history.pushState(null, '', '#location');
          }}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] dark:hover:text-[#D79B72] hover:border-[#B77952] whitespace-nowrap shadow-2xs transition-colors"
        >
          Location &amp; Directions
        </a>
        <a
          href="#house-rules"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('house-rules')?.scrollIntoView({ behavior: 'smooth' });
            window.history.pushState(null, '', '#house-rules');
          }}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] dark:hover:text-[#D79B72] hover:border-[#B77952] whitespace-nowrap shadow-2xs transition-colors"
        >
          House Rules &amp; Policies
        </a>
      </div>

      {/* Two Column Layout: Main Details + Sidebar Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column (8 cols): Description, Amenities, Rooms */}
        <div className="lg:col-span-8 space-y-10">
          {/* Property Description */}
          <section id="overview" className="space-y-4 scroll-mt-24">
            <h2 className="text-xl sm:text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              About the Lodge
            </h2>
            <div className="p-6 bg-white dark:bg-[#1B2A32] rounded-2xl border border-[#DCD7CF] dark:border-[#40515A] text-[#38444B] dark:text-[#CDD5D8] text-xs sm:text-sm leading-relaxed space-y-3 shadow-xs">
              <p>
                {lodge.description ||
                  'Green Valley Sanctuary Lodge is a boutique lodge providing peaceful, comfortable accommodations equipped with modern essentials, verified physical room inventories, and dedicated guest hospitality.'}
              </p>
              <div className="pt-3 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60 flex flex-wrap gap-4 text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Government-Registered Hospitality
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#B77952]" />
                  Verified Real Inventory
                </span>
              </div>
            </div>
          </section>

          {/* Common Property Amenities */}
          <section id="facilities" className="space-y-4 scroll-mt-24">
            <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  Property Facilities &amp; Amenities
                </h2>
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                  Shared amenities accessible to all guests staying at our property.
                </p>
              </div>
            </div>

            {amenities.length === 0 ? (
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] italic">No common amenities listed yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {amenities.map((item) => {
                  const IconComp = getAmenityIconComponent(item.icon, item.name);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 p-3.5 rounded-xl bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] text-xs font-semibold shadow-xs"
                    >
                      <IconComp className="w-4 h-4 text-[#B77952] shrink-0" />
                      <span className="truncate">{item.name}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Property Location & Surroundings (Map) */}
          <section id="location" className="space-y-4 scroll-mt-24">
            <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  Location &amp; Surrounding
                </h2>
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                  Verified property location and navigation directions for arriving guests.
                </p>
              </div>
            </div>

            <Card className="overflow-hidden border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs p-0">
              {/* Embedded Map Container */}
              <div className="relative w-full h-72 sm:h-80 bg-[#F0EBE4] dark:bg-[#101A20]">
                <iframe
                  title={`Map showing location of ${lodge.name}`}
                  src={mapEmbedUrl}
                  className="w-full h-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  aria-label={`Interactive map of ${lodge.name}`}
                />
              </div>

              {/* Address details bar & External map navigation links */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#15232D]">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                    <MapPin className="w-4 h-4 text-[#B77952] shrink-0" />
                    <span>{lodge.addressLine}</span>
                  </div>
                  <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] pl-5.5">
                    {lodge.city}, {lodge.state}, {lodge.country} — {lodge.pincode}
                    {lodge.latitude && lodge.longitude && (
                      <span className="font-mono ml-2 text-[10px] text-[#38444B]/70 dark:text-[#CDD5D8]/70">
                        ({Number(lodge.latitude).toFixed(4)}°, {Number(lodge.longitude).toFixed(4)}°)
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] dark:hover:text-[#D79B72] transition-colors shadow-2xs"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#B77952]" />
                    <span>Google Maps</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>

                  <a
                    href={appleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:text-[#B77952] dark:hover:text-[#D79B72] transition-colors shadow-2xs"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#B77952]" />
                    <span>Apple Maps</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                </div>
              </div>
            </Card>
          </section>

          {/* Available Rooms Preview */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  Available Physical Accommodations
                </h2>
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                  Explore individual rooms with private layouts and configurations.
                </p>
              </div>
              <Link
                to="/rooms"
                className="text-xs font-bold text-[#B77952] dark:text-[#D79B72] hover:underline inline-flex items-center gap-1"
              >
                <span>View All Rooms</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {isRoomsLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Skeleton variant="card" count={4} />
              </div>
            ) : rooms.length === 0 ? (
              <EmptyState
                icon={<BedDouble className="w-6 h-6 text-[#B77952]" />}
                title="No Physical Rooms Configured"
                description="Physical room configurations will appear here once listed."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {rooms.map((room) => {
                  const roomImg =
                    room.images?.find((i) => i.isPrimary)?.url ||
                    room.images?.[0]?.url ||
                    'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80';

                  return (
                    <Card
                      key={room.id}
                      hoverable
                      className="p-0 overflow-hidden flex flex-col justify-between border-[#DCD7CF] dark:border-[#40515A]"
                    >
                      <div className="aspect-16/10 w-full bg-[#F0EBE4] dark:bg-[#101A20] relative">
                        <img
                          src={getOptimizedImageUrl(roomImg, { width: 600 })}
                          alt={room.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2.5 left-2.5 bg-[#1F3442]/90 text-white font-mono text-[11px] font-bold px-2 py-0.5 rounded shadow-xs">
                          Room #{room.roomNumber}
                        </div>
                      </div>
                      <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                        <div>
                          <h3 className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                            {room.name}
                          </h3>
                          <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] line-clamp-1 mt-0.5">
                            {room.description || 'Spacious, well-appointed room.'}
                          </p>
                          <div className="flex items-center gap-3 pt-2 text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                            <span className="flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-[#B77952]" /> {room.maxGuests || 2} Guests
                            </span>
                            <span className="flex items-center gap-1">
                              <BedDouble className="w-3.5 h-3.5 text-[#B77952]" /> {room.roomType?.name || 'Standard'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#DCD7CF] dark:border-[#40515A] flex items-center justify-between">
                          <div>
                            <span className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                              {formatCurrency(room.pricePerNight)}
                            </span>
                            <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8]"> / night</span>
                          </div>
                          <Link to={`/rooms/${room.id}`}>
                            <Button type="button" variant="outline" className="text-xs py-1 px-3">
                              Details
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

          {/* Verified Guest Reviews Section */}
          <section className="space-y-4">
            <div className="border-b border-[#DCD7CF] dark:border-[#40515A] pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  Verified Guest Reviews
                </h2>
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                  Authentic feedback from verified guests with completed stays.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">
                {reviewCount} {reviewCount === 1 ? 'Review' : 'Reviews'}
              </span>
            </div>

            {reviews.length === 0 ? (
              <Card className="p-8 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
                <MessageSquare className="w-8 h-8 text-[#B77952] mx-auto opacity-70" />
                <h3 className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                  No Verified Guest Reviews Yet
                </h3>
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-sm mx-auto">
                  Reviews are exclusively collected from guests after a completed check-out. Book a stay and share your experience!
                </p>
              </Card>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <Card key={rev.id} className="p-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{rev.user?.name || 'Verified Guest'}</span>
                      <div className="flex items-center gap-1 text-[#F59E0B]">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        <span className="font-bold text-xs">{rev.rating}/5</span>
                      </div>
                    </div>
                    {rev.title && <h4 className="font-semibold text-xs text-[#1F3442] dark:text-[#F7F5F0]">{rev.title}</h4>}
                    <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">{rev.body}</p>
                    <span className="text-[10px] text-[#38444B]/70 dark:text-[#CDD5D8]/70 block">
                      {formatDate(rev.createdAt)} • Verified Stay
                    </span>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column (4 cols): Quick Facts, Contact, Policies, Rules */}
        <div className="lg:col-span-4 space-y-6 sticky top-24">
          {/* Check-In / Check-Out Timings */}
          <Card className="p-5 space-y-3 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
            <div className="flex items-center gap-2 text-[#1F3442] dark:text-[#F7F5F0] font-bold text-sm">
              <Clock className="w-4 h-4 text-[#B77952]" />
              <span>Stay Timings</span>
            </div>
            <div className="space-y-2 text-xs text-[#38444B] dark:text-[#CDD5D8] pt-1">
              <div className="flex justify-between items-center py-1.5 border-b border-[#DCD7CF]/60 dark:border-[#40515A]/60">
                <span>Standard Check-In:</span>
                <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-[#F0EBE4] dark:bg-[#243640] px-2 py-0.5 rounded">
                  {lodge.checkInTime || '14:00'}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5">
                <span>Standard Check-Out:</span>
                <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-[#F0EBE4] dark:bg-[#243640] px-2 py-0.5 rounded">
                  {lodge.checkOutTime || '11:00'}
                </span>
              </div>
            </div>
          </Card>

          {/* Contact Details */}
          <Card className="p-5 space-y-3 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
            <h3 className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
              Direct Lodge Contact
            </h3>
            <div className="space-y-2.5 text-xs text-[#38444B] dark:text-[#CDD5D8]">
              {lodge.phone && (
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#B77952] shrink-0" />
                  <a href={`tel:${lodge.phone}`} className="hover:underline">{lodge.phone}</a>
                </p>
              )}
              {lodge.email && (
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#B77952] shrink-0" />
                  <a href={`mailto:${lodge.email}`} className="hover:underline">{lodge.email}</a>
                </p>
              )}
              <div className="pt-2 border-t border-[#DCD7CF]/60 dark:border-[#40515A]/60">
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B77952] dark:text-[#D79B72] hover:underline"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </Card>

          {/* House Rules */}
          <div id="house-rules" className="scroll-mt-24">
            <Card className="p-5 space-y-3 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
              <div className="flex items-center gap-2 text-[#1F3442] dark:text-[#F7F5F0] font-bold text-sm">
                <FileText className="w-4 h-4 text-[#B77952]" />
                <span>House Rules</span>
              </div>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed whitespace-pre-line">
                {lodge.houseRules ||
                  '1. Government photo ID required at check-in.\n2. Quiet hours between 10:00 PM and 7:00 AM.\n3. Designated outdoor smoking only.'}
              </p>
            </Card>
          </div>

          {/* Cancellation Policy Card */}
          {sortedCancellationRules.length > 0 && (
            <Card className="p-5 space-y-3 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
              <h3 className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                Cancellation Policy Tiers
              </h3>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Refund eligibility computed automatically prior to check-in.
              </p>
              <div className="space-y-1.5 text-xs">
                {sortedCancellationRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex justify-between items-center p-2 rounded-lg bg-[#F0EBE4] dark:bg-[#243640] border border-[#DCD7CF]/60 dark:border-[#40515A]/60"
                  >
                    <span className="text-[#38444B] dark:text-[#CDD5D8] font-medium">
                      {formatHoursDuration(rule.minHoursBeforeCheckIn)}
                    </span>
                    <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                      {rule.refundPercentage}% Refund
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Bottom Action Card */}
          <Card className="p-5 text-center bg-gradient-to-br from-[#1F3442] to-[#15232d] text-white rounded-2xl shadow-md space-y-3">
            <Sparkles className="w-6 h-6 text-[#D79B72] mx-auto" />
            <h3 className="font-bold text-sm">Ready to Reserve a Room?</h3>
            <p className="text-xs text-[#F7F5F0]/80">
              Check real-time physical availability for your preferred stay dates.
            </p>
            <Link to="/rooms" className="block w-full">
              <Button type="button" variant="accent" className="w-full text-xs py-2.5 font-bold">
                Browse Available Rooms
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}

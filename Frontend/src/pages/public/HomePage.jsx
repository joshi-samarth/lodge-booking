import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, BedDouble, Clock, FileText, Mail, MapPin, Phone, Users } from 'lucide-react';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { imageApi } from '../../api/image.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatClockTime } from '../../utils/formatDateTime.js';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer.js';
import { getAmenityIconComponent } from '../../utils/amenityIcons.js';
import { getRoomCapacity } from '../../utils/bookingFlow.js';
import Skeleton from '../../components/ui/Skeleton.jsx';
import BookingSearch from '../../components/booking/BookingSearch.jsx';

function SectionHeading({ title, subtitle, action }) {
  return (
    <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-foreground-secondary">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export default function HomePage() {
  const { data: lodge, isLoading: isLodgeLoading } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => (await lodgeApi.getAllLodges())?.data?.[0] || null,
  });
  const lodgeId = lodge?.id;

  const { data: amenitiesData } = useQuery({
    queryKey: ['public-lodge-amenities', lodgeId],
    queryFn: () => lodgeApi.getLodgeAmenities(lodgeId),
    enabled: Boolean(lodgeId),
  });
  const amenities = amenitiesData?.data || [];

  const { data: imagesData } = useQuery({
    queryKey: ['public-lodge-images', lodgeId],
    queryFn: () => imageApi.getLodgeImages(lodgeId),
    enabled: Boolean(lodgeId),
  });
  const images = imagesData?.data || [];
  const heroImage = images.find((img) => img.isPrimary) || images[0];
  const galleryImages = images.filter((img) => img.id !== heroImage?.id).slice(0, 5);

  const { data: roomsData, isLoading: isRoomsLoading } = useQuery({
    queryKey: ['public-featured-rooms', lodgeId],
    queryFn: () => roomApi.getRooms({ lodgeId, limit: 3 }),
    enabled: Boolean(lodgeId),
  });
  const featuredRooms = (roomsData?.data || []).slice(0, 3);

  const { data: cancellationData } = useQuery({
    queryKey: ['public-cancellation-rules', lodgeId],
    queryFn: () => cancellationRuleApi.getCancellationRules(lodgeId),
    enabled: Boolean(lodgeId),
  });
  const cancellationRules = [...(cancellationData?.data || [])].sort(
    (a, b) => b.minHoursBeforeCheckIn - a.minHoursBeforeCheckIn
  );

  if (isLodgeLoading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-10 sm:px-6 lg:px-8" aria-busy="true">
        <Skeleton variant="rect" className="h-72" />
        <Skeleton variant="rect" className="h-24" />
      </div>
    );
  }

  const address = [lodge?.addressLine, lodge?.city, lodge?.state, [lodge?.country, lodge?.pincode].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  const brand = lodge?.name || 'City Lodge';

  // Embedded map: exact coordinates when the lodge has them, otherwise its address
  const mapQuery = lodge?.latitude && lodge?.longitude ? `${lodge.latitude},${lodge.longitude}` : address;
  const mapEmbedUrl = mapQuery
    ? `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&ie=UTF8&output=embed`
    : '';

  return (
    <div className="pb-8">
      {/* Hero: image, name, description, then the search card straight away */}
      <section className="relative">
        <div className="relative h-[19rem] overflow-hidden bg-navy sm:h-[26rem] lg:h-[30rem]">
          {heroImage?.url && (
            <img
              src={getOptimizedImageUrl(heroImage.url, { width: 1800 })}
              alt={`${brand} exterior`}
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-navy-dark/60" />
          <div className="relative mx-auto flex h-full max-w-7xl flex-col justify-center px-4 pb-16 sm:px-6 lg:px-8">
            <div className="max-w-2xl space-y-3">
              {lodge?.city && (
                <p className="text-xs font-semibold uppercase tracking-widest text-copper-light">
                  {lodge.city}
                  {lodge.state ? `, ${lodge.state}` : ''}
                </p>
              )}
              <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">{brand}</h1>
              {lodge?.description && (
                <p className="line-clamp-3 text-base leading-relaxed text-ivory/90 sm:text-lg">{lodge.description}</p>
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10 mx-auto -mt-14 max-w-5xl px-4 sm:-mt-12 sm:px-6 lg:px-8">
          <BookingSearch submitLabel="View rooms" />
        </div>
      </section>

      <div className="mx-auto mt-14 max-w-7xl space-y-16 px-4 sm:px-6 lg:px-8">
        {/* Featured rooms */}
        <section aria-labelledby="featured-heading">
          <SectionHeading
            title="Featured rooms"
            subtitle="A selection of rooms you can book now."
            action={
              <Link
                to="/rooms"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                View all rooms <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />
          <span id="featured-heading" className="sr-only">
            Featured rooms
          </span>

          {isRoomsLoading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3" aria-busy="true">
              <Skeleton variant="card" count={3} />
            </div>
          ) : featuredRooms.length === 0 ? (
            <p className="rounded-xl border border-border bg-surface p-6 text-sm text-foreground-secondary">
              Rooms are being set up. Please check back soon.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {featuredRooms.map((room) => {
                const img = room.images?.find((i) => i.isPrimary) || room.images?.[0] || room.primaryImage;
                const capacity = getRoomCapacity(room);
                return (
                  <article key={room.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface">
                    <Link
                      to={`/rooms/${room.id}`}
                      className="block aspect-16/10 bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                      aria-label={`View ${room.name}`}
                    >
                      {img?.url ? (
                        <img
                          src={getOptimizedImageUrl(img.url, { width: 640 })}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-foreground-secondary">
                          <BedDouble className="h-7 w-7 opacity-60" aria-hidden="true" />
                        </div>
                      )}
                    </Link>
                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                          {room.roomType?.name ? `${room.roomType.name} · ` : ''}Room {room.roomNumber}
                        </p>
                        <h3 className="mt-0.5 text-base font-bold text-foreground">{room.name}</h3>
                        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground-secondary">
                          {capacity > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> Up to {capacity} guests
                            </span>
                          )}
                          {room.bedConfiguration && (
                            <span className="inline-flex items-center gap-1.5">
                              <BedDouble className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> {room.bedConfiguration}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
                        <p className="text-lg font-bold text-foreground">
                          {formatCurrency(room.pricePerNight)}
                          <span className="text-xs font-medium text-foreground-secondary"> / night</span>
                        </p>
                        <Link
                          to={`/rooms/${room.id}`}
                          className="inline-flex min-h-10 items-center rounded-lg border border-border px-4 text-sm font-semibold text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          Details
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Amenities */}
        {amenities.length > 0 && (
          <section aria-labelledby="amenities-heading">
            <SectionHeading title="Lodge amenities" subtitle="Available to every guest during the stay." />
            <h3 id="amenities-heading" className="sr-only">
              Amenities
            </h3>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {amenities.map((amenity) => {
                const Icon = getAmenityIconComponent(amenity.icon, amenity.name);
                return (
                  <li
                    key={amenity.id}
                    className="flex min-h-12 items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-3 text-sm font-medium text-foreground"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                    <span className="min-w-0 break-words">{amenity.name}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Gallery */}
        {galleryImages.length > 0 && (
          <section>
            <SectionHeading title="Gallery" />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {galleryImages.map((img, idx) => (
                <img
                  key={img.id}
                  src={getOptimizedImageUrl(img.url, { width: idx === 0 ? 1000 : 600 })}
                  alt={img.altText || `${brand} photo ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  className={`w-full rounded-xl object-cover ${
                    idx === 0 ? 'col-span-2 aspect-16/10 md:row-span-2 md:aspect-auto md:h-full' : 'aspect-4/3'
                  }`}
                />
              ))}
            </div>
          </section>
        )}

        {/* Location, contact, timings */}
        <section aria-labelledby="visit-heading">
          <SectionHeading title="Plan your visit" />
          <h3 id="visit-heading" className="sr-only">
            Location and contact
          </h3>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-5">
            <div className="space-y-3 rounded-xl border border-border bg-surface p-5 md:col-span-3">
              <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
                <MapPin className="h-4 w-4 text-accent" aria-hidden="true" /> Location
              </h3>
              {address && <p className="text-sm leading-relaxed text-foreground-secondary">{address}</p>}
              {mapEmbedUrl && (
                <div className="overflow-hidden rounded-lg border border-border">
                  <iframe
                    title={`Map showing the location of ${brand}`}
                    src={mapEmbedUrl}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="h-56 w-full border-0 sm:h-64 md:h-72"
                  />
                </div>
              )}
              {(lodge?.phone || lodge?.email) && (
                <ul className="space-y-1 border-t border-border pt-3 text-sm text-foreground-secondary">
                  {lodge?.phone && (
                    <li className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-accent" aria-hidden="true" />
                      <a href={`tel:${lodge.phone}`} className="hover:text-foreground">
                        {lodge.phone}
                      </a>
                    </li>
                  )}
                  {lodge?.email && (
                    <li className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-accent" aria-hidden="true" />
                      <a href={`mailto:${lodge.email}`} className="break-all hover:text-foreground">
                        {lodge.email}
                      </a>
                    </li>
                  )}
                </ul>
              )}
            </div>

            {/* Right side: the two short cards stack so they fill the height of the location card */}
            <div className="flex flex-col gap-5 md:col-span-2">
            <div className="space-y-3 rounded-xl border border-border bg-surface p-5">
              <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
                <Clock className="h-4 w-4 text-accent" aria-hidden="true" /> Check-in and check-out
              </h3>
              <dl className="divide-y divide-border text-sm">
                {lodge?.checkInTime && (
                  <div className="flex justify-between py-2">
                    <dt className="text-foreground-secondary">Check-in</dt>
                    <dd className="font-semibold text-foreground">{formatClockTime(lodge.checkInTime)}</dd>
                  </div>
                )}
                {lodge?.checkOutTime && (
                  <div className="flex justify-between py-2">
                    <dt className="text-foreground-secondary">Check-out</dt>
                    <dd className="font-semibold text-foreground">{formatClockTime(lodge.checkOutTime)}</dd>
                  </div>
                )}
              </dl>
            </div>

            {lodge?.houseRules && (
              <div className="flex-1 space-y-3 rounded-xl border border-border bg-surface p-5">
                <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <FileText className="h-4 w-4 text-accent" aria-hidden="true" /> House rules
                </h3>
                <p className="whitespace-pre-line text-sm leading-relaxed text-foreground-secondary">
                  {lodge.houseRules}
                </p>
              </div>
            )}
            </div>
          </div>
        </section>

        {/* Cancellation policy */}
        {cancellationRules.length > 0 && (
          <section>
            <SectionHeading title="Cancellation policy" subtitle="Refunds depend on how far ahead of check-in you cancel." />
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {cancellationRules.map((rule) => (
                <li key={rule.id} className="rounded-xl border border-border bg-surface p-4">
                  <p className="text-sm text-foreground-secondary">{formatHoursDuration(rule.minHoursBeforeCheckIn)}</p>
                  <p className="mt-1 text-lg font-bold text-foreground">
                    {rule.refundPercentage === 0 ? 'No refund' : `${rule.refundPercentage}% refund`}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

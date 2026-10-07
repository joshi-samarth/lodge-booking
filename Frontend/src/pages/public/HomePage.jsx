import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { imageApi } from '../../api/image.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import Button from '../../components/ui/Button.jsx';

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

  // 4. Fetch Cancellation Rules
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
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="inline-block animate-spin rounded-full h-10 w-10 border-4 border-purple-600 border-t-transparent mb-4" />
        <p className="text-base font-semibold text-slate-600">Welcome! Loading lodge details...</p>
      </div>
    );
  }

  if (!lodge) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-800">Welcome to Lodge Booking</h1>
        <p className="text-slate-500">No lodge property information has been initialized yet.</p>
        <Link to="/rooms">
          <Button type="button">Browse Rooms</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-12">
      {/* Hero Banner Section */}
      <section className="relative bg-slate-900 text-white overflow-hidden py-16 md:py-24">
        {primaryImage && (
          <div className="absolute inset-0 z-0 opacity-25">
            <img
              src={primaryImage.url}
              alt={lodge.name}
              className="w-full h-full object-cover filter blur-xs"
            />
          </div>
        )}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-purple-600/80 text-purple-200 border border-purple-400/40">
            Welcome to {lodge.city || 'Our Lodge'}
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white max-w-3xl mx-auto leading-tight">
            {lodge.name}
          </h1>
          <p className="text-slate-300 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
            {lodge.description || 'Experience restful lodging with comfortable physical rooms, top amenities, and dedicated hospitality.'}
          </p>
          <div className="pt-2">
            <Link to="/rooms">
              <Button type="button" className="text-sm py-3 px-8 shadow-lg shadow-purple-600/40">
                Browse Rooms &amp; View Rates →
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Quick Details & Policies Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Location & Address */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              📍
            </div>
            <h3 className="font-bold text-slate-900 text-base">Location &amp; Address</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {lodge.addressLine && `${lodge.addressLine}, `}
              {lodge.city && `${lodge.city}, `}
              {lodge.state && `${lodge.state}, `}
              {lodge.country} {lodge.pincode}
            </p>
            {(lodge.phone || lodge.email) && (
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                {lodge.phone && <p>📞 Phone: {lodge.phone}</p>}
                {lodge.email && <p>✉️ Email: {lodge.email}</p>}
              </div>
            )}
            {lodge.googleMapsUrl ? (
              <div className="pt-3 border-t border-slate-100">
                <a
                  href={lodge.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors gap-1.5"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  Get Directions
                </a>
              </div>
            ) : null}
          </div>

          {/* Timings */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              ⏰
            </div>
            <h3 className="font-bold text-slate-900 text-base">Stay Timings</h3>
            <div className="text-xs text-slate-600 space-y-2">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="font-medium text-slate-500">Check-In Time:</span>
                <span className="font-bold text-slate-900">{lodge.checkInTime || '14:00'}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="font-medium text-slate-500">Check-Out Time:</span>
                <span className="font-bold text-slate-900">{lodge.checkOutTime || '11:00'}</span>
              </div>
            </div>
          </div>

          {/* House Rules */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              📜
            </div>
            <h3 className="font-bold text-slate-900 text-base">House Rules &amp; Policies</h3>
            <p className="text-xs text-slate-600 leading-relaxed line-clamp-4">
              {lodge.houseRules || 'Standard guest guidelines apply. Valid ID required at check-in.'}
            </p>
          </div>
        </div>

        {/* Lodge Amenities */}
        {amenities.length > 0 && (
          <div className="bg-white p-8 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Property-Wide Amenities</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {amenities.map((amenity) => (
                <div
                  key={amenity.id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-purple-50/60 border border-purple-100 text-purple-900 text-xs font-semibold"
                >
                  <span className="text-base">✨</span>
                  <span>{amenity.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Property Gallery Preview */}
        {images.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Property Photos</h2>
              <span className="text-xs text-slate-500">{images.length} Photos</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {images.slice(0, 4).map((img, idx) => (
                <div
                  key={img.id}
                  className="aspect-4/3 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100"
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
          <div className="bg-white p-8 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Cancellation Policy</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {sortedCancellationRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                >
                  <p className="font-bold text-purple-700">
                    {formatHoursDuration(rule.minHoursBeforeCheckIn)}
                  </p>
                  <p className="text-slate-600 font-semibold text-sm">
                    {rule.refundPercentage}% Refund
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

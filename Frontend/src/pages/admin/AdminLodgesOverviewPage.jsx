import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import AuthLoadingSpinner from '../../components/ui/AuthLoadingSpinner.jsx';
import {
  Hotel,
  Plus,
  MapPin,
  Phone,
  Mail,
  Clock,
  Layers,
  BedDouble,
  Camera,
  Pencil,
  ShieldCheck,
} from 'lucide-react';

export default function AdminLodgesOverviewPage() {
  const navigate = useNavigate();

  const { data: lodgesData, isLoading, isError, error } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getAllLodges(),
  });

  const lodges = lodgesData?.data || [];
  const hasLodge = lodges.length > 0;

  if (isLoading) {
    return <AuthLoadingSpinner />;
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-forest-950 dark:text-[#F4F1EA] tracking-tight">Property Management</h1>
          <p className="text-muted dark:text-[#B8C4BB] text-xs mt-1">
            Overview of lodge properties, room inventory metrics, and master amenities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {hasLodge && (
            <span className="text-[11px] font-semibold px-3 py-1.5 rounded-full bg-forest-950/5 dark:bg-[#151D1A] text-forest-800 dark:text-[#6EAA8D] border border-sand dark:border-[#394940] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-forest-700 dark:text-[#6EAA8D]" />
              Single Property
            </span>
          )}
          <Button
            type="button"
            variant={hasLodge ? "outline" : "primary"}
            disabled={hasLodge}
            onClick={() => {
              if (!hasLodge) navigate('/admin/lodges/new');
            }}
            title={hasLodge ? "Single-property architecture: This system supports one active lodge. Use Edit Lodge Details to update this property." : "Add a new lodge property"}
            className={`inline-flex items-center gap-1.5 ${
              hasLodge
                ? 'opacity-60 cursor-not-allowed border-sand dark:border-[#394940] text-muted dark:text-[#B8C4BB]'
                : 'bg-[#23473D] text-white hover:bg-[#1a362e] dark:bg-[#6EAA8D] dark:text-[#101A16] dark:hover:bg-[#5b957b]'
            }`}
          >
            <Plus className="w-4 h-4" />
            Add Lodge
          </Button>
        </div>
      </div>

      {isError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs">
          {error?.response?.data?.message || error?.message || 'Failed to load lodges.'}
        </div>
      )}

      {/* Empty State */}
      {!hasLodge ? (
        <Card className="p-12 text-center border-sand dark:border-[#394940] bg-white dark:bg-[#202B26] max-w-xl mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-forest-950/5 dark:bg-[#151D1A] text-forest-800 dark:text-[#6EAA8D] flex items-center justify-center mx-auto mb-4">
            <Hotel className="w-8 h-8" />
          </div>
          <h2 className="font-serif text-xl font-bold text-forest-950 dark:text-[#F4F1EA] mb-2">No Lodge Configured Yet</h2>
          <p className="text-muted dark:text-[#B8C4BB] text-xs leading-relaxed max-w-md mx-auto mb-6">
            Get started by creating your primary lodge property. You will configure location, contact info, check-in policies, common amenities, and gallery photos.
          </p>
          <Button
            type="button"
            variant="primary"
            onClick={() => navigate('/admin/lodges/new')}
            className="inline-flex items-center gap-2 bg-[#23473D] text-white hover:bg-[#1a362e] dark:bg-[#6EAA8D] dark:text-[#101A16] dark:hover:bg-[#5b957b]"
          >
            <Plus className="w-4 h-4" />
            Add Your First Lodge
          </Button>
        </Card>
      ) : (
        /* Lodges Cards Grid */
        <div className="grid grid-cols-1 gap-6">
          {lodges.map((lodge) => {
            const primaryImage =
              lodge.images?.find((img) => img.isPrimary) || lodge.images?.[0];
            const roomTypesCount =
              lodge._count?.roomTypes ?? lodge.roomTypes?.length ?? 0;
            const roomsCount = lodge._count?.rooms ?? lodge.rooms?.length ?? 0;
            const commonAmenities = lodge.amenities || [];

            return (
              <Card
                key={lodge.id}
                className="overflow-hidden border-sand dark:border-[#394940] hover:border-forest-700/40 dark:hover:border-[#6EAA8D]/40 transition-all bg-white dark:bg-[#202B26]"
              >
                <div className="flex flex-col lg:flex-row">
                  {/* Left: Lodge Cover Image */}
                  <div className="lg:w-80 h-56 lg:h-auto bg-sand/20 dark:bg-[#151D1A] relative flex-shrink-0">
                    {primaryImage ? (
                      <img
                        src={primaryImage.url}
                        alt={lodge.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-muted dark:text-[#B8C4BB] p-6 text-center">
                        <Hotel className="w-10 h-10 mb-2 text-forest-800/40 dark:text-[#6EAA8D]/40" />
                        <span className="text-xs">No cover image uploaded</span>
                      </div>
                    )}
                    <div className="absolute top-3 left-3">
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded bg-forest-950/90 dark:bg-[#101A16]/90 text-ivory dark:text-[#F4F1EA] uppercase tracking-wider backdrop-blur-xs">
                        Primary Property
                      </span>
                    </div>
                  </div>

                  {/* Right: Content & Operations */}
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-6">
                    <div className="space-y-4">
                      {/* Name & Status */}
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <h2 className="font-serif text-2xl font-bold text-forest-950 dark:text-[#F4F1EA] tracking-tight">
                            {lodge.name}
                          </h2>
                          <div className="flex items-center gap-1.5 text-xs text-muted dark:text-[#B8C4BB] mt-1">
                            <MapPin className="w-3.5 h-3.5 text-forest-700 dark:text-[#6EAA8D] flex-shrink-0" />
                            <span>
                              {lodge.addressLine}, {lodge.city}, {lodge.state} {lodge.pincode},{' '}
                              {lodge.country}
                            </span>
                          </div>
                        </div>
                        <span className="self-start sm:self-auto text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 uppercase tracking-wide">
                          Operational
                        </span>
                      </div>

                      {/* Description */}
                      {lodge.description && (
                        <p className="text-xs text-charcoal/80 dark:text-[#B8C4BB] line-clamp-2 leading-relaxed">
                          {lodge.description}
                        </p>
                      )}

                      {/* Metrics & Policies Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-sand/60 dark:border-[#394940]">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-forest-950/5 dark:bg-[#151D1A] text-forest-800 dark:text-[#6EAA8D] flex items-center justify-center flex-shrink-0">
                            <Layers className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold text-muted dark:text-[#B8C4BB]/80 tracking-wider">Categories</p>
                            <p className="text-sm font-bold text-forest-950 dark:text-[#F4F1EA]">{roomTypesCount} Room Types</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-forest-950/5 dark:bg-[#151D1A] text-forest-800 dark:text-[#6EAA8D] flex items-center justify-center flex-shrink-0">
                            <BedDouble className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold text-muted dark:text-[#B8C4BB]/80 tracking-wider">Inventory</p>
                            <p className="text-sm font-bold text-forest-950 dark:text-[#F4F1EA]">{roomsCount} Physical Rooms</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-forest-950/5 dark:bg-[#151D1A] text-forest-800 dark:text-[#6EAA8D] flex items-center justify-center flex-shrink-0">
                            <Clock className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold text-muted dark:text-[#B8C4BB]/80 tracking-wider">Check-In</p>
                            <p className="text-sm font-bold text-forest-950 dark:text-[#F4F1EA]">{lodge.checkInTime || '14:00'}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-forest-950/5 dark:bg-[#151D1A] text-forest-800 dark:text-[#6EAA8D] flex items-center justify-center flex-shrink-0">
                            <Clock className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-[10px] uppercase font-bold text-muted dark:text-[#B8C4BB]/80 tracking-wider">Check-Out</p>
                            <p className="text-sm font-bold text-forest-950 dark:text-[#F4F1EA]">{lodge.checkOutTime || '11:00'}</p>
                          </div>
                        </div>
                      </div>

                      {/* Contact & Amenities row */}
                      <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
                        <div className="flex flex-wrap items-center gap-4 text-muted dark:text-[#B8C4BB]">
                          {lodge.phone && (
                            <div className="flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-forest-700 dark:text-[#6EAA8D]" />
                              <span>{lodge.phone}</span>
                            </div>
                          )}
                          {lodge.email && (
                            <div className="flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 text-forest-700 dark:text-[#6EAA8D]" />
                              <span>{lodge.email}</span>
                            </div>
                          )}
                        </div>

                        {commonAmenities.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-semibold text-muted dark:text-[#B8C4BB] mr-1">Common Amenities:</span>
                            {commonAmenities.slice(0, 4).map((ca) => (
                              <span
                                key={ca.id || ca.amenityId}
                                className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-sand/30 dark:bg-[#151D1A] text-charcoal dark:text-[#F4F1EA] border border-sand dark:border-[#394940]"
                              >
                                {ca.amenity?.name || 'Amenity'}
                              </span>
                            ))}
                            {commonAmenities.length > 4 && (
                              <span className="text-[10px] text-muted dark:text-[#B8C4BB] font-medium">
                                +{commonAmenities.length - 4} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-sand/60 dark:border-[#394940]">
                      <Link to="/admin/lodge/images">
                        <Button type="button" variant="outline" className="text-xs py-2 px-3 inline-flex items-center gap-1.5 border-sand dark:border-[#394940] dark:text-[#F4F1EA] dark:hover:bg-[#29362F]">
                          <Camera className="w-3.5 h-3.5" />
                          Manage Photos ({lodge.images?.length || 0})
                        </Button>
                      </Link>

                      <Link to="/admin/rooms">
                        <Button type="button" variant="outline" className="text-xs py-2 px-3 inline-flex items-center gap-1.5 border-sand dark:border-[#394940] dark:text-[#F4F1EA] dark:hover:bg-[#29362F]">
                          <BedDouble className="w-3.5 h-3.5" />
                          Manage Rooms
                        </Button>
                      </Link>

                      <Link to="/admin/lodge">
                        <Button type="button" variant="primary" className="text-xs py-2 px-3.5 inline-flex items-center gap-1.5 bg-[#23473D] text-white hover:bg-[#1a362e] dark:bg-[#6EAA8D] dark:text-[#101A16] dark:hover:bg-[#5b957b]">
                          <Pencil className="w-3.5 h-3.5" />
                          Edit Lodge Details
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

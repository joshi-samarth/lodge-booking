import { BedDouble, Info, Wrench, ShieldAlert } from 'lucide-react';
import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';
import Skeleton from '../ui/Skeleton.jsx';

export default function OccupancyVisualizer({ overview, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-sand p-6 shadow-xs space-y-5">
        <Skeleton className="h-5 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      </div>
    );
  }

  const occupancy = overview?.occupancy || {};
  const kpi = overview?.kpi || {};
  const occupancyRate = occupancy.occupancyPercentage;
  const isAvailable = occupancyRate !== null && occupancyRate !== undefined;

  const occupiedNights = occupancy.occupiedRoomNights ?? 0;
  const sellableNights = occupancy.sellableRoomNights ?? 0;
  const blockedNights = occupancy.maintenanceBlockedRoomNights ?? 0;
  const totalRooms = occupancy.totalPhysicalRooms ?? 0;
  const adr = kpi.averageDailyRate ?? null;

  return (
    <div className="bg-white rounded-xl border border-sand p-6 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sand pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-forest/10 text-forest border border-forest/20">
            <BedDouble className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-forest-950">Room Inventory & Stay Occupancy</h3>
            <p className="text-xs text-muted">
              Hospitality night-interval analysis [checkIn, checkOut) for the selected stay window.
            </p>
          </div>
        </div>

        {/* Big percentage indicator */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[11px] font-bold text-muted uppercase tracking-wider">Overall Occupancy</div>
            <div className="text-2xl font-serif font-bold text-forest-950">
              {formatPercent(occupancyRate)}
            </div>
          </div>
        </div>
      </div>

      {/* Visual Capacity Progress Bar */}
      <div className="space-y-2">
        <div className="flex justify-between text-xs text-charcoal font-medium">
          <span>
            Occupied: <strong className="text-forest">{occupiedNights}</strong> room-nights
          </span>
          <span>
            Capacity: <strong>{sellableNights}</strong> sellable nights ({totalRooms} physical rooms)
          </span>
        </div>
        <div className="w-full h-3.5 bg-sand/60 rounded-full overflow-hidden flex border border-sand">
          <div
            className="bg-forest transition-all duration-500 rounded-l-full"
            style={{ width: `${isAvailable ? Math.min(100, Math.max(0, occupancyRate)) : 0}%` }}
            title={`Occupied: ${occupiedNights} nights`}
          />
          {blockedNights > 0 && sellableNights > 0 && (
            <div
              className="bg-amber-500/80 transition-all duration-500"
              style={{
                width: `${Math.min(
                  100,
                  (blockedNights / (sellableNights + blockedNights)) * 100
                )}%`,
              }}
              title={`Maintenance: ${blockedNights} nights`}
            />
          )}
        </div>
      </div>

      {/* 4-Stat Metric Breakdown */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-1">
        <div className="p-3.5 rounded-lg bg-[#FAF8F4] border border-sand/70 space-y-1">
          <span className="text-[10px] font-bold uppercase text-muted tracking-wider">Sellable Capacity</span>
          <div className="text-lg font-serif font-bold text-forest-950">{sellableNights}</div>
          <span className="text-[11px] text-muted">available room-nights</span>
        </div>

        <div className="p-3.5 rounded-lg bg-[#FAF8F4] border border-sand/70 space-y-1">
          <span className="text-[10px] font-bold uppercase text-muted tracking-wider">Occupied Nights</span>
          <div className="text-lg font-serif font-bold text-forest">{occupiedNights}</div>
          <span className="text-[11px] text-muted">confirmed guest stays</span>
        </div>

        <div className="p-3.5 rounded-lg bg-[#FAF8F4] border border-sand/70 space-y-1">
          <span className="text-[10px] font-bold uppercase text-muted tracking-wider flex items-center gap-1">
            <Wrench className="w-3 h-3 text-amber-600" /> Maintenance
          </span>
          <div className="text-lg font-serif font-bold text-amber-900">{blockedNights}</div>
          <span className="text-[11px] text-muted">blocked room-nights</span>
        </div>

        <div className="p-3.5 rounded-lg bg-[#FAF8F4] border border-sand/70 space-y-1">
          <span className="text-[10px] font-bold uppercase text-muted tracking-wider">Average Daily Rate</span>
          <div className="text-lg font-serif font-bold text-forest-950">
            {adr !== null ? formatCurrencyINR(adr) : 'N/A'}
          </div>
          <span className="text-[11px] text-muted">ADR per occupied night</span>
        </div>
      </div>

      {/* Explanatory Definition & Inventory Limitation Disclosure */}
      <div className="flex flex-col sm:flex-row gap-3 p-3.5 rounded-lg bg-[#FAF8F4] border border-sand/80 text-xs text-muted">
        <div className="flex items-start gap-2 sm:w-1/2">
          <Info className="w-4 h-4 text-gold-600 shrink-0 mt-0.5" />
          <p>
            <strong>Definition:</strong> Occupancy is calculated as occupied room-nights divided by available sellable room-nights over the stay interval.
          </p>
        </div>
        <div className="flex items-start gap-2 sm:w-1/2 sm:border-l sm:border-sand sm:pl-3">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Inventory Disclosure:</strong> Capacity reflects currently active rooms ({totalRooms} units). Historical room deactivations are not retroactively modeled.
          </p>
        </div>
      </div>
    </div>
  );
}

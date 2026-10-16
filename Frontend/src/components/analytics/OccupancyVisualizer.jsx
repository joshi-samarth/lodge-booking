import { BedDouble, Info, Wrench, ShieldAlert } from 'lucide-react';
import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';
import Skeleton from '../ui/Skeleton.jsx';

export default function OccupancyVisualizer({ overview, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-6 shadow-xs space-y-5">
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
    <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-6 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-[#B77952]/10 text-[#B77952] border border-[#B77952]/20">
            <BedDouble className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">Room Inventory & Stay Occupancy</h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
              Hospitality night-interval analysis [checkIn, checkOut) for the selected stay window.
            </p>
          </div>
        </div>

        {/* Big percentage indicator */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[11px] font-bold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">Overall Occupancy</div>
            <div className="text-2xl font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              {formatPercent(occupancyRate)}
            </div>
          </div>
        </div>
      </div>

      {/* Visual Capacity Progress Bar */}
      <div className="space-y-2">
        <div className="flex justify-between text-xs text-[#1F3442] dark:text-[#F7F5F0] font-medium">
          <span>
            Occupied: <strong className="text-[#1EAA64]">{occupiedNights}</strong> room-nights
          </span>
          <span>
            Capacity: <strong>{sellableNights}</strong> sellable nights ({totalRooms} physical rooms)
          </span>
        </div>
        <div className="w-full h-3.5 bg-[#FAF8F4] dark:bg-[#101A20] rounded-full overflow-hidden flex border border-[#DCD7CF] dark:border-[#40515A]">
          <div
            className="bg-[#B77952] dark:bg-[#D79B72] transition-all duration-500 rounded-l-full"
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
        <div className="p-3.5 rounded-lg bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
          <span className="text-[10px] font-bold uppercase text-[#38444B] dark:text-[#CDD5D8] tracking-wider">Sellable Capacity</span>
          <div className="text-lg font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">{sellableNights}</div>
          <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">available room-nights</span>
        </div>

        <div className="p-3.5 rounded-lg bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
          <span className="text-[10px] font-bold uppercase text-[#38444B] dark:text-[#CDD5D8] tracking-wider">Occupied Nights</span>
          <div className="text-lg font-serif font-bold text-[#1EAA64]">{occupiedNights}</div>
          <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">confirmed guest stays</span>
        </div>

        <div className="p-3.5 rounded-lg bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
          <span className="text-[10px] font-bold uppercase text-[#38444B] dark:text-[#CDD5D8] tracking-wider flex items-center gap-1">
            <Wrench className="w-3 h-3 text-amber-500" /> Maintenance
          </span>
          <div className="text-lg font-serif font-bold text-amber-600 dark:text-amber-400">{blockedNights}</div>
          <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">blocked room-nights</span>
        </div>

        <div className="p-3.5 rounded-lg bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
          <span className="text-[10px] font-bold uppercase text-[#38444B] dark:text-[#CDD5D8] tracking-wider">Average Daily Rate</span>
          <div className="text-lg font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {adr !== null ? formatCurrencyINR(adr) : 'N/A'}
          </div>
          <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">ADR per occupied night</span>
        </div>
      </div>

      {/* Explanatory Definition & Inventory Limitation Disclosure */}
      <div className="flex flex-col sm:flex-row gap-3 p-3.5 rounded-lg bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-xs text-[#38444B] dark:text-[#CDD5D8]">
        <div className="flex items-start gap-2 sm:w-1/2">
          <Info className="w-4 h-4 text-[#B77952] shrink-0 mt-0.5" />
          <p>
            <strong>Definition:</strong> Occupancy is calculated as occupied room-nights divided by available sellable room-nights over the stay interval.
          </p>
        </div>
        <div className="flex items-start gap-2 sm:w-1/2 sm:border-l sm:border-[#DCD7CF] dark:sm:border-[#40515A] sm:pl-3">
          <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <p>
            <strong>Inventory Disclosure:</strong> Capacity reflects currently active rooms ({totalRooms} units). Historical room deactivations are not retroactively modeled.
          </p>
        </div>
      </div>
    </div>
  );
}

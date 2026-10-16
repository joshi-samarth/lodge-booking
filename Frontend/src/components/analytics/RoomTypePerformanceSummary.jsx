import { Bed, Layers } from 'lucide-react';
import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';
import Skeleton from '../ui/Skeleton.jsx';

export default function RoomTypePerformanceSummary({ performance, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  const roomTypes = performance?.roomTypes || [];

  return (
    <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-6 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-[#B77952]/10 text-[#B77952] border border-[#B77952]/20">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">Room Type Performance</h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
              Capacity utilization, guest occupancy, and allocated room rate per category.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8] bg-[#FAF8F4] dark:bg-[#101A20] px-3 py-1 rounded-full border border-[#DCD7CF] dark:border-[#40515A]">
          {roomTypes.length} {roomTypes.length === 1 ? 'Category' : 'Categories'}
        </span>
      </div>

      {roomTypes.length === 0 ? (
        <div className="text-center p-8 text-[#38444B] dark:text-[#CDD5D8] bg-[#FAF8F4]/50 dark:bg-[#101A20]/50 rounded-lg border border-dashed border-[#DCD7CF] dark:border-[#40515A]">
          <Bed className="w-8 h-8 text-[#B77952] mx-auto mb-2 opacity-60" />
          <p className="text-sm font-medium text-[#1F3442] dark:text-[#F7F5F0]">No room categories registered</p>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">Configure room types in the property management section.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {roomTypes.map((rt) => {
            const occRate = rt.occupancyPercentage;
            const hasCapacity = rt.sellableRoomNights > 0;
            const barWidth = hasCapacity && occRate !== null ? Math.min(100, Math.max(0, occRate)) : 0;

            return (
              <div
                key={rt.roomTypeId}
                className="p-4 rounded-xl bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] hover:border-[#B77952]/40 transition-all space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <h4 className="font-serif font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">{rt.roomTypeName}</h4>
                    <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                      {rt.physicalRoomCount} physical {rt.physicalRoomCount === 1 ? 'room' : 'rooms'} &bull;{' '}
                      {rt.occupiedRoomNights} of {rt.sellableRoomNights} nights occupied
                      {rt.maintenanceBlockedRoomNights > 0 && (
                        <span className="text-amber-600 dark:text-amber-400 ml-1">
                          ({rt.maintenanceBlockedRoomNights} under maintenance)
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-right">
                    <div>
                      <div className="text-xs text-[#38444B] dark:text-[#CDD5D8]">Revenue</div>
                      <div className="text-xs font-serif font-bold text-[#1EAA64]">
                        {formatCurrencyINR(rt.allocatedRevenue)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#38444B] dark:text-[#CDD5D8]">ADR</div>
                      <div className="text-xs font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                        {rt.averageDailyRate !== null ? formatCurrencyINR(rt.averageDailyRate) : 'N/A'}
                      </div>
                    </div>
                    <div className="min-w-[60px] pl-2 border-l border-[#DCD7CF] dark:border-[#40515A]">
                      <div className="text-xs text-[#38444B] dark:text-[#CDD5D8]">Occupancy</div>
                      <div className="text-sm font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                        {formatPercent(occRate)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Occupancy bar */}
                <div className="w-full h-2 bg-[#DCD7CF] dark:bg-[#243640] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#B77952] dark:bg-[#D79B72] rounded-full transition-all duration-500"
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

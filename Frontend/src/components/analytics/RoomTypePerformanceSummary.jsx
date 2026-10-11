import { Bed, Layers } from 'lucide-react';
import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';
import Skeleton from '../ui/Skeleton.jsx';

export default function RoomTypePerformanceSummary({ performance, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-sand p-6 shadow-xs space-y-4">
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
    <div className="bg-white rounded-xl border border-sand p-6 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sand pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-gold-50 text-gold-700 border border-gold-200">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-forest-950">Room Type Performance</h3>
            <p className="text-xs text-muted">
              Capacity utilization, guest occupancy, and allocated room rate per category.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-muted bg-[#FAF8F4] px-3 py-1 rounded-full border border-sand">
          {roomTypes.length} {roomTypes.length === 1 ? 'Category' : 'Categories'}
        </span>
      </div>

      {roomTypes.length === 0 ? (
        <div className="text-center p-8 text-muted bg-[#FAF8F4]/50 rounded-lg border border-dashed border-sand">
          <Bed className="w-8 h-8 text-sand-500 mx-auto mb-2 opacity-60" />
          <p className="text-sm font-medium text-forest-950">No room categories registered</p>
          <p className="text-xs text-muted mt-1">Configure room types in the property management section.</p>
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
                className="p-4 rounded-xl bg-[#FAF8F4] border border-sand/80 hover:border-gold-300 transition-all space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <h4 className="font-serif font-bold text-sm text-forest-950">{rt.roomTypeName}</h4>
                    <p className="text-[11px] text-muted">
                      {rt.physicalRoomCount} physical {rt.physicalRoomCount === 1 ? 'room' : 'rooms'} &bull;{' '}
                      {rt.occupiedRoomNights} of {rt.sellableRoomNights} nights occupied
                      {rt.maintenanceBlockedRoomNights > 0 && (
                        <span className="text-amber-700 ml-1">
                          ({rt.maintenanceBlockedRoomNights} under maintenance)
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-right">
                    <div>
                      <div className="text-xs text-muted">Revenue</div>
                      <div className="text-xs font-serif font-bold text-forest">
                        {formatCurrencyINR(rt.allocatedRevenue)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-muted">ADR</div>
                      <div className="text-xs font-serif font-bold text-charcoal">
                        {rt.averageDailyRate !== null ? formatCurrencyINR(rt.averageDailyRate) : 'N/A'}
                      </div>
                    </div>
                    <div className="min-w-[60px] pl-2 border-l border-sand">
                      <div className="text-xs text-muted">Occupancy</div>
                      <div className="text-sm font-serif font-bold text-forest-950">
                        {formatPercent(occRate)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Occupancy bar */}
                <div className="w-full h-2 bg-sand/60 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-forest rounded-full transition-all duration-500"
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

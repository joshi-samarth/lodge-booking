import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';

export default function RoomPerformanceTable({ report, isLoading, currentView }) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-sand shadow-xs p-6 space-y-4">
        <div className="h-5 bg-sand/30 rounded w-1/4 animate-pulse" />
        <div className="space-y-2">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-10 bg-sand/20 rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const summary = report?.summary || {};
  const roomTypes = report?.roomTypes || [];
  const rooms = report?.rooms || [];

  const showRoomTypes = currentView === 'all' || currentView === 'room-types';
  const showRooms = currentView === 'all' || currentView === 'rooms';

  return (
    <div className="space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Physical Rooms</p>
          <p className="text-lg font-bold text-charcoal mt-1">{summary.totalPhysicalRooms ?? 0}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Sellable Nights</p>
          <p className="text-lg font-bold text-charcoal mt-1">{summary.sellableRoomNights ?? 0}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Occupied Nights</p>
          <p className="text-lg font-bold text-forest mt-1">{summary.occupiedRoomNights ?? 0}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Occupancy Rate</p>
          <p className="text-lg font-bold text-forest mt-1">
            {formatPercent(summary.occupancyPercentage)}
          </p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Avg Daily Rate (ADR)</p>
          <p className="text-lg font-bold text-charcoal mt-1">
            {summary.averageDailyRate !== null ? formatCurrencyINR(summary.averageDailyRate, true) : 'N/A'}
          </p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Allocated Revenue</p>
          <p className="text-lg font-bold text-gold-600 mt-1">
            {formatCurrencyINR(summary.totalAllocatedRevenue, true)}
          </p>
        </div>
      </div>

      {/* Room Types Performance Table */}
      {showRoomTypes && (
        <div className="bg-white rounded-xl border border-sand shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-sand/80 bg-[#FAF8F4] flex items-center justify-between">
            <div>
              <h3 className="font-serif font-bold text-charcoal text-base">Room-Type Performance</h3>
              <p className="text-xs text-muted mt-0.5">Aggregated metrics by categorized accommodation type</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-sand/40 text-charcoal">
              {roomTypes.length} Types
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-sand bg-[#FAF8F4]/80 text-muted uppercase tracking-wider text-[11px]">
                  <th scope="col" className="py-3 px-4 font-semibold text-charcoal">Room Type</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Physical Rooms</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Sellable Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Blocked Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Occupied Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Occupancy %</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Allocated Revenue</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">ADR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/40">
                {roomTypes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted italic text-xs">
                      No room types found for this period.
                    </td>
                  </tr>
                ) : (
                  roomTypes.map((rt) => (
                    <tr key={rt.roomTypeId} className="hover:bg-sand/10 transition-colors">
                      <td className="py-3 px-4 font-medium text-charcoal">{rt.roomTypeName}</td>
                      <td className="py-3 px-4 text-right text-muted">{rt.physicalRoomCount}</td>
                      <td className="py-3 px-4 text-right text-charcoal">{rt.sellableRoomNights}</td>
                      <td className="py-3 px-4 text-right text-muted">{rt.maintenanceBlockedRoomNights}</td>
                      <td className="py-3 px-4 text-right font-medium text-forest">{rt.occupiedRoomNights}</td>
                      <td className="py-3 px-4 text-right font-semibold text-forest">
                        {formatPercent(rt.occupancyPercentage)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-charcoal">
                        {formatCurrencyINR(rt.allocatedRevenue, true)}
                      </td>
                      <td className="py-3 px-4 text-right text-muted">
                        {rt.averageDailyRate !== null ? formatCurrencyINR(rt.averageDailyRate, true) : 'N/A'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Physical Rooms Performance Table */}
      {showRooms && (
        <div className="bg-white rounded-xl border border-sand shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-sand/80 bg-[#FAF8F4] flex items-center justify-between">
            <div>
              <h3 className="font-serif font-bold text-charcoal text-base">Physical Room Performance</h3>
              <p className="text-xs text-muted mt-0.5">Individual room inventory, maintenance and stay metrics</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-sand/40 text-charcoal">
              {rooms.length} Rooms
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-sand bg-[#FAF8F4]/80 text-muted uppercase tracking-wider text-[11px]">
                  <th scope="col" className="py-3 px-4 font-semibold text-charcoal">Room</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-charcoal">Room Type</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Price/Night</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Sellable Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Blocked Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Occupied Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Occupancy %</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">Allocated Revenue</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right">ADR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/40">
                {rooms.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-muted italic text-xs">
                      No physical rooms found for this period.
                    </td>
                  </tr>
                ) : (
                  rooms.map((r) => (
                    <tr key={r.roomId} className="hover:bg-sand/10 transition-colors">
                      <td className="py-3 px-4 font-medium text-charcoal">
                        <span className="font-semibold text-forest">#{r.roomNumber}</span>
                        {r.roomName && <span className="ml-1 text-muted">({r.roomName})</span>}
                      </td>
                      <td className="py-3 px-4 text-muted">{r.roomTypeName}</td>
                      <td className="py-3 px-4 text-right text-muted">{formatCurrencyINR(r.pricePerNight)}</td>
                      <td className="py-3 px-4 text-right text-charcoal">{r.sellableRoomNights}</td>
                      <td className="py-3 px-4 text-right text-muted">{r.maintenanceBlockedRoomNights}</td>
                      <td className="py-3 px-4 text-right font-medium text-forest">{r.occupiedRoomNights}</td>
                      <td className="py-3 px-4 text-right font-semibold text-forest">
                        {formatPercent(r.occupancyPercentage)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-charcoal">
                        {formatCurrencyINR(r.allocatedRevenue, true)}
                      </td>
                      <td className="py-3 px-4 text-right text-muted">
                        {r.averageDailyRate !== null ? formatCurrencyINR(r.averageDailyRate, true) : 'N/A'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

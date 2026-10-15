import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';

export default function RoomPerformanceTable({ report, isLoading, currentView }) {
  if (isLoading) {
    return (
      <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs p-6 space-y-4">
        <div className="h-5 bg-[#DCD7CF]/30 dark:bg-[#40515A]/40 rounded w-1/4 animate-pulse" />
        <div className="space-y-2">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-10 bg-[#DCD7CF]/20 dark:bg-[#40515A]/30 rounded animate-pulse" />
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
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Physical Rooms</p>
          <p className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-1">{summary.totalPhysicalRooms ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Sellable Nights</p>
          <p className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-1">{summary.sellableRoomNights ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Occupied Nights</p>
          <p className="text-lg font-bold text-[#1EAA64] mt-1">{summary.occupiedRoomNights ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Occupancy Rate</p>
          <p className="text-lg font-bold text-[#1EAA64] mt-1">
            {formatPercent(summary.occupancyPercentage)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Avg Daily Rate (ADR)</p>
          <p className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-1">
            {summary.averageDailyRate !== null ? formatCurrencyINR(summary.averageDailyRate, true) : 'N/A'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Allocated Revenue</p>
          <p className="text-lg font-bold text-[#B77952] dark:text-[#D79B72] mt-1">
            {formatCurrencyINR(summary.totalAllocatedRevenue, true)}
          </p>
        </div>
      </div>

      {/* Room Types Performance Table */}
      {showRoomTypes && (
        <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] flex items-center justify-between">
            <div>
              <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">Room-Type Performance</h3>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">Aggregated metrics by categorized accommodation type</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0]">
              {roomTypes.length} Types
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider text-[11px]">
                  <th scope="col" className="py-3 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Room Type</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Physical Rooms</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Sellable Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Blocked Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Occupied Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Occupancy %</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Allocated Revenue</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">ADR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
                {roomTypes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-[#38444B] dark:text-[#CDD5D8] italic text-xs">
                      No room types found for this period.
                    </td>
                  </tr>
                ) : (
                  roomTypes.map((rt) => (
                    <tr key={rt.roomTypeId} className="hover:bg-[#F0EBE4]/50 dark:hover:bg-[#243640]/50 transition-colors">
                      <td className="py-3 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">{rt.roomTypeName}</td>
                      <td className="py-3 px-4 text-right text-[#38444B] dark:text-[#CDD5D8]">{rt.physicalRoomCount}</td>
                      <td className="py-3 px-4 text-right text-[#1F3442] dark:text-[#F7F5F0]">{rt.sellableRoomNights}</td>
                      <td className="py-3 px-4 text-right text-[#38444B] dark:text-[#CDD5D8]">{rt.maintenanceBlockedRoomNights}</td>
                      <td className="py-3 px-4 text-right font-medium text-[#1EAA64]">{rt.occupiedRoomNights}</td>
                      <td className="py-3 px-4 text-right font-semibold text-[#1EAA64]">
                        {formatPercent(rt.occupancyPercentage)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                        {formatCurrencyINR(rt.allocatedRevenue, true)}
                      </td>
                      <td className="py-3 px-4 text-right text-[#38444B] dark:text-[#CDD5D8]">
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
        <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] flex items-center justify-between">
            <div>
              <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">Physical Room Performance</h3>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">Individual room inventory, maintenance and stay metrics</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0]">
              {rooms.length} Rooms
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider text-[11px]">
                  <th scope="col" className="py-3 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Room</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Room Type</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Price/Night</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Sellable Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Blocked Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Occupied Nights</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Occupancy %</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Allocated Revenue</th>
                  <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">ADR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
                {rooms.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-[#38444B] dark:text-[#CDD5D8] italic text-xs">
                      No physical rooms found for this period.
                    </td>
                  </tr>
                ) : (
                  rooms.map((r) => (
                    <tr key={r.roomId} className="hover:bg-[#F0EBE4]/50 dark:hover:bg-[#243640]/50 transition-colors">
                      <td className="py-3 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                        <span className="font-semibold text-[#B77952] dark:text-[#D79B72]">#{r.roomNumber}</span>
                        {r.roomName && <span className="ml-1 text-[#38444B] dark:text-[#CDD5D8]">({r.roomName})</span>}
                      </td>
                      <td className="py-3 px-4 text-[#38444B] dark:text-[#CDD5D8]">{r.roomTypeName}</td>
                      <td className="py-3 px-4 text-right text-[#38444B] dark:text-[#CDD5D8]">{formatCurrencyINR(r.pricePerNight)}</td>
                      <td className="py-3 px-4 text-right text-[#1F3442] dark:text-[#F7F5F0]">{r.sellableRoomNights}</td>
                      <td className="py-3 px-4 text-right text-[#38444B] dark:text-[#CDD5D8]">{r.maintenanceBlockedRoomNights}</td>
                      <td className="py-3 px-4 text-right font-medium text-[#1EAA64]">{r.occupiedRoomNights}</td>
                      <td className="py-3 px-4 text-right font-semibold text-[#1EAA64]">
                        {formatPercent(r.occupancyPercentage)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                        {formatCurrencyINR(r.allocatedRevenue, true)}
                      </td>
                      <td className="py-3 px-4 text-right text-[#38444B] dark:text-[#CDD5D8]">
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

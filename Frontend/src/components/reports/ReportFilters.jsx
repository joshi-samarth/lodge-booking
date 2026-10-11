import { useState } from 'react';
import { Download, Calendar, Filter, Loader2, ArrowUpDown } from 'lucide-react';
import Button from '../ui/Button.jsx';
import { getReportingPeriodDates, validateReportingDates } from '../../utils/analyticsFormatters.js';

const PRESETS = [
  { id: 'last-7-days', label: 'Last 7 Days' },
  { id: 'last-30-days', label: 'Last 30 Days' },
  { id: 'this-month', label: 'This Month' },
  { id: 'last-90-days', label: 'Last 90 Days' },
  { id: 'custom', label: 'Custom Range' },
];

export default function ReportFilters({
  activeTab,
  startDate,
  endDate,
  onDateChange,
  granularity,
  onGranularityChange,
  roomView,
  onRoomViewChange,
  roomSortBy,
  onRoomSortByChange,
  roomSortOrder,
  onRoomSortOrderChange,
  onExportCsv,
  isExporting,
}) {
  const [selectedPreset, setSelectedPreset] = useState('last-30-days');
  const [customStart, setCustomStart] = useState(startDate);
  const [customEnd, setCustomEnd] = useState(endDate);
  const [dateError, setDateError] = useState(null);

  const [prevProps, setPrevProps] = useState({ startDate, endDate });
  if (prevProps.startDate !== startDate || prevProps.endDate !== endDate) {
    setPrevProps({ startDate, endDate });
    setCustomStart(startDate);
    setCustomEnd(endDate);
  }

  const handlePresetSelect = (presetId) => {
    setSelectedPreset(presetId);
    setDateError(null);

    if (presetId === 'custom') {
      return;
    }

    const { startDate: newStart, endDate: newEnd } = getReportingPeriodDates(presetId);
    setCustomStart(newStart);
    setCustomEnd(newEnd);
    onDateChange(newStart, newEnd);
  };

  const handleApplyCustomDates = (e) => {
    e.preventDefault();
    const validation = validateReportingDates(customStart, customEnd);
    if (!validation.isValid) {
      setDateError(validation.error);
      return;
    }

    setDateError(null);
    setSelectedPreset('custom');
    onDateChange(customStart, customEnd);
  };

  const showGranularity = activeTab !== 'room-performance';
  const showRoomControls = activeTab === 'room-performance';

  return (
    <div className="bg-white border-x border-b border-sand/80 px-4 sm:px-6 py-4 rounded-b-xl shadow-xs space-y-4">
      {/* Top Filter Bar: Presets & CSV Export */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Date Presets */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5 mr-1">
            <Calendar className="w-3.5 h-3.5 text-forest" />
            Period:
          </span>
          {PRESETS.map((p) => {
            const isSelected = selectedPreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetSelect(p.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  isSelected
                    ? 'bg-forest text-ivory shadow-xs font-semibold'
                    : 'bg-[#FAF8F4] text-charcoal border border-sand/70 hover:bg-sand/30 hover:border-sand'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Action Button: Download CSV */}
        <div className="flex items-center gap-3 self-end lg:self-auto">
          <Button
            type="button"
            variant="primary"
            onClick={onExportCsv}
            disabled={isExporting || Boolean(dateError)}
            aria-label="Download CSV report"
            className="text-xs py-2 px-4 bg-forest hover:bg-[#1a352d] text-ivory flex items-center gap-2 shadow-xs"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Exporting CSV...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-gold-400" />
                <span>Download CSV</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Secondary Controls: Custom Date Inputs & Granularity / Room Controls */}
      <div className="pt-3 border-t border-sand/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Custom Date Form */}
        <form onSubmit={handleApplyCustomDates} className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="report-start-date" className="text-xs font-medium text-charcoal">
              From:
            </label>
            <input
              id="report-start-date"
              type="date"
              value={customStart}
              onChange={(e) => {
                setCustomStart(e.target.value);
                setSelectedPreset('custom');
                setDateError(null);
              }}
              className="px-2.5 py-1 text-xs border border-sand rounded-md bg-[#FAF8F4] text-charcoal focus:outline-none focus:ring-1 focus:ring-forest"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="report-end-date" className="text-xs font-medium text-charcoal">
              To:
            </label>
            <input
              id="report-end-date"
              type="date"
              value={customEnd}
              onChange={(e) => {
                setCustomEnd(e.target.value);
                setSelectedPreset('custom');
                setDateError(null);
              }}
              className="px-2.5 py-1 text-xs border border-sand rounded-md bg-[#FAF8F4] text-charcoal focus:outline-none focus:ring-1 focus:ring-forest"
            />
          </div>

          <Button
            type="submit"
            variant="outline"
            className="text-xs py-1 px-3 border-sand hover:bg-sand/20 text-charcoal"
          >
            Apply
          </Button>

          <span className="text-[11px] text-muted italic">
            (Asia/Kolkata Lodge Timezone)
          </span>
        </form>

        {/* Trend Granularity Selection (only when supported) */}
        {showGranularity && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted flex items-center gap-1">
              <Filter className="w-3 h-3 text-forest" />
              Grouping:
            </span>
            <div className="inline-flex rounded-md shadow-2xs border border-sand/80 bg-[#FAF8F4] p-0.5" role="group">
              {[
                { id: 'day', label: 'Daily' },
                { id: 'week', label: 'Weekly' },
                { id: 'month', label: 'Monthly' },
              ].map((g) => {
                const isActive = granularity === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onGranularityChange(g.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                      isActive
                        ? 'bg-forest text-ivory font-semibold shadow-xs'
                        : 'text-charcoal hover:bg-sand/30'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Room Performance View & Sorting Controls */}
        {showRoomControls && (
          <div className="flex flex-wrap items-center gap-3">
            {/* View Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-muted">View:</span>
              <select
                id="room-view-select"
                aria-label="Room Performance View"
                value={roomView}
                onChange={(e) => onRoomViewChange(e.target.value)}
                className="px-2.5 py-1 text-xs border border-sand rounded-md bg-[#FAF8F4] text-charcoal focus:outline-none focus:ring-1 focus:ring-forest"
              >
                <option value="all">All (Types & Rooms)</option>
                <option value="room-types">Room Types Only</option>
                <option value="rooms">Physical Rooms Only</option>
              </select>
            </div>

            {/* Sort Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-muted flex items-center gap-0.5">
                <ArrowUpDown className="w-3 h-3" />
                Sort:
              </span>
              <select
                id="room-sort-select"
                aria-label="Room Sort Field"
                value={roomSortBy}
                onChange={(e) => onRoomSortByChange(e.target.value)}
                className="px-2 py-1 text-xs border border-sand rounded-md bg-[#FAF8F4] text-charcoal focus:outline-none focus:ring-1 focus:ring-forest"
              >
                <option value="occupancy">Occupancy Rate</option>
                <option value="roomNumber">Room Number</option>
                <option value="name">Room Name</option>
                <option value="revenue">Allocated Revenue</option>
              </select>

              <button
                type="button"
                onClick={() => onRoomSortOrderChange(roomSortOrder === 'asc' ? 'desc' : 'asc')}
                aria-label={`Toggle sort order, currently ${roomSortOrder === 'asc' ? 'ascending' : 'descending'}`}
                className="px-2 py-1 text-xs font-semibold border border-sand rounded-md bg-[#FAF8F4] hover:bg-sand/30 text-charcoal uppercase"
              >
                {roomSortOrder}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Validation Error Banner */}
      {dateError && (
        <div
          role="alert"
          className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2"
        >
          <span className="font-semibold">Filter Error:</span>
          <span>{dateError}</span>
        </div>
      )}
    </div>
  );
}

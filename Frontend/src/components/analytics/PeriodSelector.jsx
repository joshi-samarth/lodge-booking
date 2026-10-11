import { Calendar, Clock } from 'lucide-react';

const PRESETS = [
  { id: 'last-7-days', label: 'Last 7 Days' },
  { id: 'last-30-days', label: 'Last 30 Days' },
  { id: 'this-month', label: 'This Month' },
  { id: 'last-90-days', label: 'Last 90 Days' },
];

const GRANULARITIES = [
  { id: 'day', label: 'Daily' },
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
];

export default function PeriodSelector({
  activePreset,
  onSelectPreset,
  granularity,
  onSelectGranularity,
  startDate,
  endDate,
  timeZone = 'Asia/Kolkata',
}) {
  return (
    <div className="bg-white rounded-xl border border-sand p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Preset Range Pills */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Reporting period selector">
          <span className="text-xs font-semibold text-forest-950 uppercase tracking-wider mr-1 hidden sm:inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-gold-600" aria-hidden="true" />
            Period:
          </span>
          {PRESETS.map((p) => {
            const isActive = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-gold-500 focus:ring-offset-1 ${
                  isActive
                    ? 'bg-forest text-ivory shadow-xs font-semibold'
                    : 'bg-sand/40 text-charcoal/80 hover:bg-sand/70 hover:text-charcoal'
                }`}
                aria-pressed={isActive}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Granularity & Active Interval Label */}
        <div className="flex flex-wrap items-center gap-3">
          {onSelectGranularity && (
            <div className="flex items-center bg-sand/30 p-1 rounded-lg border border-sand/60">
              <span className="text-[11px] font-medium text-muted px-2 hidden sm:inline">Interval:</span>
              {GRANULARITIES.map((g) => {
                const isActive = granularity === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGranularity(g.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-white text-forest shadow-xs font-semibold'
                        : 'text-muted hover:text-charcoal'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Explicit Date Interval & Timezone Indicator */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF8F4] border border-sand text-xs text-charcoal font-medium">
            <Clock className="w-3.5 h-3.5 text-gold-600" aria-hidden="true" />
            <span>
              {startDate} <span className="text-muted">to</span> {endDate}
            </span>
            <span className="text-[10px] text-muted font-normal bg-sand/50 px-1.5 py-0.5 rounded">
              {timeZone}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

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
    <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Preset Range Pills */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Reporting period selector">
          <span className="text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider mr-1 hidden sm:inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#B77952]" aria-hidden="true" />
            Period:
          </span>
          {PRESETS.map((p) => {
            const isActive = activePreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-[#B77952] focus:ring-offset-1 cursor-pointer ${
                  isActive
                    ? 'bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] shadow-xs font-semibold'
                    : 'bg-[#FAF8F4] dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] border border-[#DCD7CF] dark:border-[#40515A] hover:bg-[#F0EBE4] dark:hover:bg-[#243640]'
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
            <div className="flex items-center bg-[#FAF8F4] dark:bg-[#101A20] p-1 rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
              <span className="text-[11px] font-medium text-[#38444B] dark:text-[#CDD5D8] px-2 hidden sm:inline">Interval:</span>
              {GRANULARITIES.map((g) => {
                const isActive = granularity === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGranularity(g.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] shadow-xs font-semibold'
                        : 'text-[#38444B] dark:text-[#CDD5D8] hover:bg-[#F0EBE4] dark:hover:bg-[#243640]'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Explicit Date Interval & Timezone Indicator */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-xs text-[#1F3442] dark:text-[#F7F5F0] font-medium">
            <Clock className="w-3.5 h-3.5 text-[#B77952]" aria-hidden="true" />
            <span>
              {startDate} <span className="text-[#38444B] dark:text-[#CDD5D8]">to</span> {endDate}
            </span>
            <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] font-normal bg-[#DCD7CF]/50 dark:bg-[#243640] px-1.5 py-0.5 rounded">
              {timeZone}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

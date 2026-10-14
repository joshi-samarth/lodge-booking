import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { formatChartDateLabel } from '../../utils/analyticsFormatters.js';
import Skeleton from '../ui/Skeleton.jsx';

function CustomBookingTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#1F3442] text-ivory text-xs rounded-xl p-3 shadow-xl border border-[#40515A] space-y-1.5 min-w-[190px]">
        <div className="font-semibold text-copper-light border-b border-[#40515A] pb-1">
          {label}
        </div>
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-sand/80">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
              {entry.name}:
            </span>
            <span className="font-semibold text-white">{entry.value}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
}

export default function BookingTrendsChart({ trends, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-white dark:bg-navy-800 rounded-xl border border-border dark:border-navy-700 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-24" />
        </div>
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    );
  }

  const rawData = trends?.data || [];
  const chartData = rawData.map((d) => ({
    period: d.period,
    label: formatChartDateLabel(d.period),
    created: d.bookingsCreated?.total || 0,
    confirmed: d.transitions?.confirmedInPeriod || 0,
    cancelled: d.transitions?.cancelledInPeriod || 0,
  }));

  const hasData = chartData.length > 0;
  const allZeroes = hasData && chartData.every((d) => d.created === 0 && d.confirmed === 0 && d.cancelled === 0);

  return (
    <div className="bg-white dark:bg-navy-800 rounded-xl border border-border dark:border-navy-700 p-6 shadow-xs space-y-4 flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border dark:border-navy-700 pb-4">
        <div>
          <h3 className="text-lg font-bold text-navy dark:text-ivory">Booking Activity & Trends</h3>
          <p className="text-xs text-slate dark:text-slate-light">
            Bookings created vs. actual confirmation and cancellation events occurring in each period.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 text-slate dark:text-slate-light">
            Total Created: <strong className="text-navy dark:text-ivory font-bold">{trends?.totals?.bookingsCreated?.total ?? 0}</strong>
          </span>
          <span className="inline-flex items-center gap-1 text-slate dark:text-slate-light">
            Confirmed: <strong className="text-success font-bold">{trends?.totals?.transitions?.confirmedInPeriod ?? 0}</strong>
          </span>
        </div>
      </div>

      {!hasData ? (
        <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-slate dark:text-slate-light">
          <p className="text-sm font-medium">No booking activity recorded for this period.</p>
          <p className="text-xs opacity-70 mt-1">Try expanding the date interval.</p>
        </div>
      ) : allZeroes ? (
        <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-slate dark:text-slate-light bg-sand-light/50 dark:bg-navy-850 rounded-lg border border-dashed border-border dark:border-navy-700">
          <p className="text-sm font-medium text-navy dark:text-ivory">No booking creation or transition events in this period</p>
          <p className="text-xs text-slate dark:text-slate-light mt-1">Zero reservations created, confirmed, or cancelled.</p>
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#DCD7CF" opacity={0.4} />
              <XAxis
                dataKey="label"
                stroke="#38444B"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#DCD7CF' }}
              />
              <YAxis
                stroke="#38444B"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#DCD7CF' }}
                allowDecimals={false}
              />
              <Tooltip content={<CustomBookingTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
              />
              <Bar
                dataKey="created"
                name="Bookings Created"
                fill="#1F3442"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="confirmed"
                name="Confirmed in Period"
                fill="#1EAA64"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="cancelled"
                name="Cancelled in Period"
                fill="#DC2626"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

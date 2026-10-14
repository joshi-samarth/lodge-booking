import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { formatCurrencyINR, formatChartDateLabel } from '../../utils/analyticsFormatters.js';
import Skeleton from '../ui/Skeleton.jsx';

function CustomRevenueTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#1F3442] text-ivory text-xs rounded-xl p-3 shadow-xl border border-[#40515A] space-y-1.5 min-w-[180px]">
        <div className="font-semibold text-copper-light border-b border-[#40515A] pb-1">
          {label}
        </div>
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-sand/80">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
              {entry.name}:
            </span>
            <span className="font-semibold text-white">
              {formatCurrencyINR(entry.value, true)}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
}

export default function RevenueTrendsChart({ trends, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-sand p-6 shadow-xs space-y-4">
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
    capturedAmount: d.capturedAmount || 0,
    refundedAmount: d.refundedAmount || 0,
    netCollectedAmount: d.netCollectedAmount || 0,
  }));

  const hasData = chartData.length > 0;
  const allZeroes = hasData && chartData.every((d) => d.capturedAmount === 0 && d.refundedAmount === 0);

  return (
    <div className="bg-white dark:bg-navy-800 rounded-xl border border-border dark:border-navy-700 p-6 shadow-xs space-y-4 flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border dark:border-navy-700 pb-4">
        <div>
          <h3 className="text-lg font-bold text-navy dark:text-ivory">Revenue Trends</h3>
          <p className="text-xs text-slate dark:text-slate-light">
            Captured payments, completed refunds, and net cash collected (cash basis).
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-navy dark:text-ivory">Net Total:</span>
          <span className="font-bold text-copper dark:text-copper-light px-2.5 py-1 rounded-md bg-copper/10 border border-copper/20">
            {formatCurrencyINR(trends?.totals?.netCollectedAmount)}
          </span>
        </div>
      </div>

      {!hasData ? (
        <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-slate dark:text-slate-light">
          <p className="text-sm font-medium">No revenue records found for this period.</p>
          <p className="text-xs opacity-70 mt-1">Try selecting a wider date range.</p>
        </div>
      ) : allZeroes ? (
        <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-slate dark:text-slate-light bg-sand-light/50 dark:bg-navy-850 rounded-lg border border-dashed border-border dark:border-navy-700">
          <p className="text-sm font-medium text-navy dark:text-ivory">No captured payments or refunds in this period</p>
          <p className="text-xs text-slate dark:text-slate-light mt-1">Net cash collection is ₹0.00 across all intervals.</p>
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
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
                tickFormatter={(val) => `₹${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
              />
              <Tooltip content={<CustomRevenueTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
              />
              <Bar
                dataKey="capturedAmount"
                name="Captured Payments"
                fill="#B77952"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                dataKey="refundedAmount"
                name="Completed Refunds"
                fill="#DC2626"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Line
                type="monotone"
                dataKey="netCollectedAmount"
                name="Net Collected"
                stroke="#1F3442"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#1F3442' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

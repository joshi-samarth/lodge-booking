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
      <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-6 shadow-xs space-y-4">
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
    <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-6 shadow-xs space-y-4 flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
        <div>
          <h3 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">Revenue Trends</h3>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
            Captured payments, completed refunds, and net cash collected (cash basis).
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Net Total:</span>
          <span className="font-bold text-[#B77952] dark:text-[#D79B72] px-2.5 py-1 rounded-md bg-[#B77952]/10 border border-[#B77952]/20">
            {formatCurrencyINR(trends?.totals?.netCollectedAmount)}
          </span>
        </div>
      </div>

      {!hasData ? (
        <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-[#38444B] dark:text-[#CDD5D8]">
          <p className="text-sm font-medium">No revenue records found for this period.</p>
          <p className="text-xs opacity-70 mt-1">Try selecting a wider date range.</p>
        </div>
      ) : allZeroes ? (
        <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-[#38444B] dark:text-[#CDD5D8] bg-[#FAF8F4] dark:bg-[#101A20] rounded-lg border border-dashed border-[#DCD7CF] dark:border-[#40515A]">
          <p className="text-sm font-medium text-[#1F3442] dark:text-[#F7F5F0]">No captured payments or refunds in this period</p>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">Net cash collection is ₹0.00 across all intervals.</p>
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#A0AAB0" opacity={0.25} />
              <XAxis
                dataKey="label"
                stroke="#8A99A2"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#40515A' }}
              />
              <YAxis
                stroke="#8A99A2"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#40515A' }}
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
                stroke="#1EAA64"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#1EAA64' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

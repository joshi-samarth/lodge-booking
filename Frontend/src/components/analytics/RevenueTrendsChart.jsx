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
      <div className="bg-[#142822] text-ivory text-xs rounded-xl p-3 shadow-xl border border-[#23473D] space-y-1.5 min-w-[180px]">
        <div className="font-semibold text-gold-400 border-b border-[#23473D] pb-1">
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
    <div className="bg-white rounded-xl border border-sand p-6 shadow-xs space-y-4 flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sand pb-4">
        <div>
          <h3 className="font-serif text-lg font-bold text-forest-950">Revenue Trends</h3>
          <p className="text-xs text-muted">
            Captured payments, completed refunds, and net cash collected (cash basis).
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-forest-950">Net Total:</span>
          <span className="font-serif font-bold text-forest px-2.5 py-1 rounded-md bg-forest/5 border border-forest/15">
            {formatCurrencyINR(trends?.totals?.netCollectedAmount)}
          </span>
        </div>
      </div>

      {!hasData ? (
        <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-muted">
          <p className="text-sm font-medium">No revenue records found for this period.</p>
          <p className="text-xs text-muted/70 mt-1">Try selecting a wider date range.</p>
        </div>
      ) : allZeroes ? (
        <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-muted bg-[#FAF8F4]/50 rounded-lg border border-dashed border-sand">
          <p className="text-sm font-medium text-forest-950">No captured payments or refunds in this period</p>
          <p className="text-xs text-muted mt-1">Net cash collection is ₹0.00 across all intervals.</p>
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDE6DB" />
              <XAxis
                dataKey="label"
                stroke="#717A74"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#EDE6DB' }}
              />
              <YAxis
                stroke="#717A74"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#EDE6DB' }}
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
                fill="#B78A50"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                dataKey="refundedAmount"
                name="Completed Refunds"
                fill="#C2410C"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Line
                type="monotone"
                dataKey="netCollectedAmount"
                name="Net Collected"
                stroke="#23473D"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#23473D' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

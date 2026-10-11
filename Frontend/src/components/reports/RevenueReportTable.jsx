import { formatCurrencyINR } from '../../utils/analyticsFormatters.js';

export default function RevenueReportTable({ report, isLoading }) {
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

  const rows = report?.data || [];
  const totals = report?.totals || {
    capturedAmount: 0,
    refundedAmount: 0,
    netCollectedAmount: 0,
    capturedPaymentsCount: 0,
    completedRefundsCount: 0,
  };

  return (
    <div className="bg-white rounded-xl border border-sand shadow-xs overflow-hidden">
      {/* Header Info */}
      <div className="p-4 sm:p-5 border-b border-sand/80 bg-[#FAF8F4] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-serif font-bold text-charcoal text-base">Detailed Revenue Report</h3>
          <p className="text-xs text-muted mt-0.5">
            Cash-basis transaction records captured and completed during the reporting period
          </p>
        </div>
        <div className="text-right">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Net Cash Movement:
          </span>
          <p className="text-sm font-bold text-forest">
            {formatCurrencyINR(totals.netCollectedAmount, true)}
          </p>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-sand bg-[#FAF8F4]/80 text-muted uppercase tracking-wider text-[11px]">
              <th scope="col" className="py-3 px-4 font-semibold text-charcoal">Reporting Period</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right">Captured Payments</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right">Completed Refunds</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right">Net Collected</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right">Payments Count</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right">Refunds Count</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand/40">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-muted italic text-xs">
                  No revenue transactions recorded for the selected period.
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr key={row.period || idx} className="hover:bg-sand/10 transition-colors">
                  <td className="py-3 px-4 font-medium text-charcoal">{row.label || row.period}</td>
                  <td className="py-3 px-4 text-right font-medium text-charcoal">
                    {formatCurrencyINR(row.capturedAmount, true)}
                  </td>
                  <td className="py-3 px-4 text-right text-red-700">
                    {row.refundedAmount > 0 ? `-${formatCurrencyINR(row.refundedAmount, true)}` : '₹0.00'}
                  </td>
                  <td className={`py-3 px-4 text-right font-semibold ${row.netCollectedAmount >= 0 ? 'text-forest' : 'text-red-700'}`}>
                    {formatCurrencyINR(row.netCollectedAmount, true)}
                  </td>
                  <td className="py-3 px-4 text-right text-muted">{row.capturedPaymentsCount}</td>
                  <td className="py-3 px-4 text-right text-muted">{row.completedRefundsCount}</td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-sand bg-[#FAF8F4] font-bold text-charcoal">
                <th scope="row" className="py-3.5 px-4 font-bold text-charcoal">
                  Total (Reporting Window)
                </th>
                <td className="py-3.5 px-4 text-right text-charcoal">
                  {formatCurrencyINR(totals.capturedAmount, true)}
                </td>
                <td className="py-3.5 px-4 text-right text-red-700">
                  {totals.refundedAmount > 0 ? `-${formatCurrencyINR(totals.refundedAmount, true)}` : '₹0.00'}
                </td>
                <td className={`py-3.5 px-4 text-right ${totals.netCollectedAmount >= 0 ? 'text-forest' : 'text-red-700'}`}>
                  {formatCurrencyINR(totals.netCollectedAmount, true)}
                </td>
                <td className="py-3.5 px-4 text-right text-charcoal">{totals.capturedPaymentsCount}</td>
                <td className="py-3.5 px-4 text-right text-charcoal">{totals.completedRefundsCount}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Disclaimers & Notes */}
      <div className="p-3.5 bg-[#FAF8F4]/50 border-t border-sand/60 text-[11px] text-muted flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1">
        <span>* Net Collected reflects gross captured payments minus completed refunds (cash-basis, not accrual accounting profit).</span>
        <span>Currency: INR (₹)</span>
      </div>
    </div>
  );
}

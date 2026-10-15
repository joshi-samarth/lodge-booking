import { formatCurrencyINR } from '../../utils/analyticsFormatters.js';

export default function RevenueReportTable({ report, isLoading }) {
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

  const rows = report?.data || [];
  const totals = report?.totals || {
    capturedAmount: 0,
    refundedAmount: 0,
    netCollectedAmount: 0,
    capturedPaymentsCount: 0,
    completedRefundsCount: 0,
  };

  return (
    <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
      {/* Header Info */}
      <div className="p-4 sm:p-5 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">Detailed Revenue Report</h3>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
            Cash-basis transaction records captured and completed during the reporting period
          </p>
        </div>
        <div className="text-right">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">
            Net Cash Movement:
          </span>
          <p className="text-sm font-bold text-[#1EAA64]">
            {formatCurrencyINR(totals.netCollectedAmount, true)}
          </p>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider text-[11px]">
              <th scope="col" className="py-3 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Reporting Period</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Captured Payments</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Completed Refunds</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Net Collected</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Payments Count</th>
              <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Refunds Count</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[#38444B] dark:text-[#CDD5D8] italic text-xs">
                  No revenue transactions recorded for the selected period.
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr key={row.period || idx} className="hover:bg-[#F0EBE4]/50 dark:hover:bg-[#243640]/50 transition-colors">
                  <td className="py-3 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">{row.label || row.period}</td>
                  <td className="py-3 px-4 text-right font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                    {formatCurrencyINR(row.capturedAmount, true)}
                  </td>
                  <td className="py-3 px-4 text-right text-red-600 dark:text-red-400 font-medium">
                    {row.refundedAmount > 0 ? `-${formatCurrencyINR(row.refundedAmount, true)}` : '₹0.00'}
                  </td>
                  <td className={`py-3 px-4 text-right font-semibold ${row.netCollectedAmount >= 0 ? 'text-[#1EAA64]' : 'text-red-600 dark:text-red-400'}`}>
                    {formatCurrencyINR(row.netCollectedAmount, true)}
                  </td>
                  <td className="py-3 px-4 text-right text-[#38444B] dark:text-[#CDD5D8]">{row.capturedPaymentsCount}</td>
                  <td className="py-3 px-4 text-right text-[#38444B] dark:text-[#CDD5D8]">{row.completedRefundsCount}</td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                <th scope="row" className="py-3.5 px-4 font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  Total (Reporting Window)
                </th>
                <td className="py-3.5 px-4 text-right text-[#1F3442] dark:text-[#F7F5F0]">
                  {formatCurrencyINR(totals.capturedAmount, true)}
                </td>
                <td className="py-3.5 px-4 text-right text-red-600 dark:text-red-400">
                  {totals.refundedAmount > 0 ? `-${formatCurrencyINR(totals.refundedAmount, true)}` : '₹0.00'}
                </td>
                <td className={`py-3.5 px-4 text-right ${totals.netCollectedAmount >= 0 ? 'text-[#1EAA64]' : 'text-red-600 dark:text-red-400'}`}>
                  {formatCurrencyINR(totals.netCollectedAmount, true)}
                </td>
                <td className="py-3.5 px-4 text-right text-[#1F3442] dark:text-[#F7F5F0]">{totals.capturedPaymentsCount}</td>
                <td className="py-3.5 px-4 text-right text-[#1F3442] dark:text-[#F7F5F0]">{totals.completedRefundsCount}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Disclaimers & Notes */}
      <div className="p-3.5 bg-[#FAF8F4]/80 dark:bg-[#101A20]/80 border-t border-[#DCD7CF] dark:border-[#40515A] text-[11px] text-[#38444B] dark:text-[#CDD5D8] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1">
        <span>* Net Collected reflects gross captured payments minus completed refunds (cash-basis, not accrual accounting profit).</span>
        <span>Currency: INR (₹)</span>
      </div>
    </div>
  );
}

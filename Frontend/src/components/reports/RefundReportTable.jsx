import { formatCurrencyINR } from '../../utils/analyticsFormatters.js';

export default function RefundReportTable({ report, isLoading }) {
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
  const completedSummary = summary.periodCompletedRefunds || { count: 0, amount: 0 };
  const statusBreakdown = summary.createdRefundsStatusBreakdown || {
    pending: { count: 0, amount: 0 },
    completed: { count: 0, amount: 0 },
    failed: { count: 0, amount: 0 },
    total: { count: 0, amount: 0 },
  };
  const reasons = report?.refundReasons || [];
  const rows = report?.data || [];

  return (
    <div className="space-y-6">
      {/* Top Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#1B2A32] p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Completed in Period</p>
          <p className="text-xl font-bold text-[#1EAA64] mt-1">{completedSummary.count ?? 0}</p>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">{formatCurrencyINR(completedSummary.amount, true)} total</p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">Pending / Processing</p>
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">{statusBreakdown.pending?.count ?? 0}</p>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">{formatCurrencyINR(statusBreakdown.pending?.amount, true)}</p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-300">Failed Refunds</p>
          <p className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1">{statusBreakdown.failed?.count ?? 0}</p>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">{formatCurrencyINR(statusBreakdown.failed?.amount, true)}</p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Refunds Initiated in Period</p>
          <p className="text-xl font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-1">{statusBreakdown.total?.count ?? 0}</p>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">{formatCurrencyINR(statusBreakdown.total?.amount, true)}</p>
        </div>
      </div>

      {/* Periodic Completed Refunds Trend Table */}
      <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">Completed Refunds Trend</h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">Verified completed refund transactions grouped by provider settlement</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider text-[11px]">
                <th scope="col" className="py-3 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Reporting Period</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Completed Count</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Completed Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-[#38444B] dark:text-[#CDD5D8] italic text-xs">
                    No completed refunds recorded for this period.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.period || idx} className="hover:bg-[#FAF8F4]/80 dark:hover:bg-[#243640]/50 transition-colors">
                    <td className="py-3 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">{row.label || row.period}</td>
                    <td className="py-3 px-4 text-right font-medium text-[#1EAA64]">{row.completedRefundsCount}</td>
                    <td className="py-3 px-4 text-right font-semibold text-[#1EAA64]">
                      {formatCurrencyINR(row.completedRefundsAmount, true)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  <th scope="row" className="py-3.5 px-4 font-bold text-[#1F3442] dark:text-[#F7F5F0]">Total Completed</th>
                  <td className="py-3.5 px-4 text-right text-[#1EAA64]">{completedSummary.count ?? 0}</td>
                  <td className="py-3.5 px-4 text-right text-[#1EAA64]">{formatCurrencyINR(completedSummary.amount, true)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Refund Reasons Table */}
      {reasons.length > 0 && (
        <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20]">
            <h4 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">Completed Refund Reasons</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider text-[11px]">
                  <th scope="col" className="py-2.5 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Reason</th>
                  <th scope="col" className="py-2.5 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Count</th>
                  <th scope="col" className="py-2.5 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
                {reasons.map((r, idx) => (
                  <tr key={idx} className="hover:bg-[#FAF8F4]/80 dark:hover:bg-[#243640]/50 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">{r.reason}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{r.count}</td>
                    <td className="py-2.5 px-4 text-right font-medium text-[#1EAA64]">
                      {formatCurrencyINR(r.totalAmount, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

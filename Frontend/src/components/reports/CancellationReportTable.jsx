import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';

export default function CancellationReportTable({ report, isLoading }) {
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
  const reasons = report?.cancellationReasons || [];
  const refundBreakdown = report?.refundBreakdown || {};
  const rows = report?.data || [];

  return (
    <div className="space-y-6">
      {/* Cancellation KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Cancellations Executed</p>
          <p className="text-lg font-bold text-red-600 dark:text-red-400 mt-1">{summary.totalCancelledBookings ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Bookings Created in Period</p>
          <p className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-1">{summary.totalBookingsCreated ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Cancellation Rate</p>
          <p className="text-lg font-bold text-red-600 dark:text-red-400 mt-1">
            {formatPercent(summary.cancellationRate)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Total Cancelled Value</p>
          <p className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-1">
            {formatCurrencyINR(summary.totalCancelledBookingAmount, true)}
          </p>
        </div>
        <div className="bg-white dark:bg-[#1B2A32] p-3.5 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">Completed Refunds</p>
          <p className="text-lg font-bold text-[#1EAA64] mt-1">
            {formatCurrencyINR(summary.completedRefundAmount, true)}
          </p>
        </div>
      </div>

      {/* Refund Eligibility & Status Breakdown */}
      <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs p-4 sm:p-5">
        <h4 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm mb-3">
          Refund Status on Cancelled Reservations
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-800">
            <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">Completed Refund</span>
            <p className="text-base font-bold text-emerald-900 dark:text-emerald-100 mt-1">
              {refundBreakdown.completedRefund?.count ?? 0}
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatCurrencyINR(refundBreakdown.completedRefund?.amount, true)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-800">
            <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 uppercase tracking-wider">Pending Refund</span>
            <p className="text-base font-bold text-amber-900 dark:text-amber-100 mt-1">
              {refundBreakdown.pendingRefund?.count ?? 0}
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
              {formatCurrencyINR(refundBreakdown.pendingRefund?.amount, true)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-800">
            <span className="text-[11px] font-semibold text-red-800 dark:text-red-300 uppercase tracking-wider">Failed Refund</span>
            <p className="text-base font-bold text-red-900 dark:text-red-100 mt-1">
              {refundBreakdown.failedRefund?.count ?? 0}
            </p>
            <p className="text-xs text-red-700 dark:text-red-400 mt-0.5">
              {formatCurrencyINR(refundBreakdown.failedRefund?.amount, true)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#F0EBE4] dark:bg-[#243640] border border-[#DCD7CF] dark:border-[#40515A]">
            <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">No Refund Issued</span>
            <p className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-1">
              {refundBreakdown.noRefund?.count ?? 0}
            </p>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
              {formatCurrencyINR(refundBreakdown.noRefund?.amount, true)}
            </p>
          </div>
        </div>
      </div>

      {/* Main Cancellation Periodic Trends Table */}
      <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">Cancellation Trends</h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">Reservations cancelled per reporting period</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider text-[11px]">
                <th scope="col" className="py-3 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Period</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Cancelled Count</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Cancelled Booking Total</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Refunded Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#38444B] dark:text-[#CDD5D8] italic text-xs">
                    No cancellations recorded for this period.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.period || idx} className="hover:bg-[#F0EBE4]/50 dark:hover:bg-[#243640]/50 transition-colors">
                    <td className="py-3 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">{row.label || row.period}</td>
                    <td className="py-3 px-4 text-right font-medium text-red-600 dark:text-red-400">{row.cancelledCount}</td>
                    <td className="py-3 px-4 text-right font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                      {formatCurrencyINR(row.cancelledTotalAmount, true)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-[#1EAA64]">
                      {formatCurrencyINR(row.refundedAmount, true)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cancellation Reasons Table */}
      {reasons.length > 0 && (
        <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20]">
            <h4 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">Documented Cancellation Reasons</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider text-[11px]">
                  <th scope="col" className="py-2.5 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Reason</th>
                  <th scope="col" className="py-2.5 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Count</th>
                  <th scope="col" className="py-2.5 px-4 font-semibold text-right text-[#1F3442] dark:text-[#F7F5F0]">Cancelled Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
                {reasons.map((r, idx) => (
                  <tr key={idx} className="hover:bg-[#F0EBE4]/50 dark:hover:bg-[#243640]/50 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">{r.reason}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{r.count}</td>
                    <td className="py-2.5 px-4 text-right font-medium text-[#1F3442] dark:text-[#F7F5F0]">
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

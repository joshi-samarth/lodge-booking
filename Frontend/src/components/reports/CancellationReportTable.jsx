import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';

export default function CancellationReportTable({ report, isLoading }) {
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

  const summary = report?.summary || {};
  const reasons = report?.cancellationReasons || [];
  const refundBreakdown = report?.refundBreakdown || {};
  const rows = report?.data || [];

  return (
    <div className="space-y-6">
      {/* Cancellation KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Cancellations Executed</p>
          <p className="text-lg font-bold text-red-700 mt-1">{summary.totalCancelledBookings ?? 0}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Bookings Created in Period</p>
          <p className="text-lg font-bold text-charcoal mt-1">{summary.totalBookingsCreated ?? 0}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Cancellation Rate</p>
          <p className="text-lg font-bold text-red-700 mt-1">
            {formatPercent(summary.cancellationRate)}
          </p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Total Cancelled Value</p>
          <p className="text-lg font-bold text-charcoal mt-1">
            {formatCurrencyINR(summary.totalCancelledBookingAmount, true)}
          </p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-sand shadow-2xs">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Completed Refunds</p>
          <p className="text-lg font-bold text-forest mt-1">
            {formatCurrencyINR(summary.completedRefundAmount, true)}
          </p>
        </div>
      </div>

      {/* Refund Eligibility & Status Breakdown */}
      <div className="bg-white rounded-xl border border-sand shadow-xs p-4 sm:p-5">
        <h4 className="font-serif font-bold text-charcoal text-sm mb-3">
          Refund Status on Cancelled Reservations
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
            <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider">Completed Refund</span>
            <p className="text-base font-bold text-emerald-900 mt-1">
              {refundBreakdown.completedRefund?.count ?? 0}
            </p>
            <p className="text-xs text-emerald-700 mt-0.5">
              {formatCurrencyINR(refundBreakdown.completedRefund?.amount, true)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-100">
            <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider">Pending Refund</span>
            <p className="text-base font-bold text-amber-900 mt-1">
              {refundBreakdown.pendingRefund?.count ?? 0}
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              {formatCurrencyINR(refundBreakdown.pendingRefund?.amount, true)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-red-50 border border-red-100">
            <span className="text-[11px] font-semibold text-red-800 uppercase tracking-wider">Failed Refund</span>
            <p className="text-base font-bold text-red-900 mt-1">
              {refundBreakdown.failedRefund?.count ?? 0}
            </p>
            <p className="text-xs text-red-700 mt-0.5">
              {formatCurrencyINR(refundBreakdown.failedRefund?.amount, true)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-sand/30 border border-sand">
            <span className="text-[11px] font-semibold text-muted uppercase tracking-wider">No Refund Issued</span>
            <p className="text-base font-bold text-charcoal mt-1">
              {refundBreakdown.noRefund?.count ?? 0}
            </p>
            <p className="text-xs text-muted mt-0.5">
              {formatCurrencyINR(refundBreakdown.noRefund?.amount, true)}
            </p>
          </div>
        </div>
      </div>

      {/* Main Cancellation Periodic Trends Table */}
      <div className="bg-white rounded-xl border border-sand shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-sand/80 bg-[#FAF8F4] flex items-center justify-between">
          <div>
            <h3 className="font-serif font-bold text-charcoal text-base">Cancellation Trends</h3>
            <p className="text-xs text-muted mt-0.5">Reservations cancelled per reporting period</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-sand bg-[#FAF8F4]/80 text-muted uppercase tracking-wider text-[11px]">
                <th scope="col" className="py-3 px-4 font-semibold text-charcoal">Period</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right">Cancelled Count</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right">Cancelled Booking Total</th>
                <th scope="col" className="py-3 px-4 font-semibold text-right">Refunded Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand/40">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted italic text-xs">
                    No cancellations recorded for this period.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.period || idx} className="hover:bg-sand/10 transition-colors">
                    <td className="py-3 px-4 font-medium text-charcoal">{row.label || row.period}</td>
                    <td className="py-3 px-4 text-right font-medium text-red-700">{row.cancelledCount}</td>
                    <td className="py-3 px-4 text-right font-medium text-charcoal">
                      {formatCurrencyINR(row.cancelledTotalAmount, true)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-forest">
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
        <div className="bg-white rounded-xl border border-sand shadow-xs overflow-hidden">
          <div className="p-4 border-b border-sand/80 bg-[#FAF8F4]">
            <h4 className="font-serif font-bold text-charcoal text-sm">Documented Cancellation Reasons</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-sand bg-[#FAF8F4]/80 text-muted uppercase tracking-wider text-[11px]">
                  <th scope="col" className="py-2.5 px-4 font-semibold text-charcoal">Reason</th>
                  <th scope="col" className="py-2.5 px-4 font-semibold text-right">Count</th>
                  <th scope="col" className="py-2.5 px-4 font-semibold text-right">Cancelled Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/40">
                {reasons.map((r, idx) => (
                  <tr key={idx} className="hover:bg-sand/10 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-charcoal">{r.reason}</td>
                    <td className="py-2.5 px-4 text-right font-semibold text-charcoal">{r.count}</td>
                    <td className="py-2.5 px-4 text-right font-medium text-charcoal">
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

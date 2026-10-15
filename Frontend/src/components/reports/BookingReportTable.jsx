export default function BookingReportTable({ report, isLoading }) {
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
    bookingsCreated: { total: 0, pending: 0, expired: 0, confirmed: 0, cancelled: 0, completed: 0 },
    transitions: { confirmedInPeriod: 0, cancelledInPeriod: 0 },
  };

  return (
    <div className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
      {/* Header Info */}
      <div className="p-4 sm:p-5 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">Booking & Transition Trends</h3>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
            Differentiates reservations created in the period from lifecycle state transitions executed in the period
          </p>
        </div>
        <div className="text-right">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8]">
            Total Reservations Created:
          </span>
          <p className="text-sm font-bold text-[#B77952] dark:text-[#D79B72]">
            {totals.bookingsCreated?.total || 0}
          </p>
        </div>
      </div>

      {/* Clarification Alert */}
      <div className="px-4 py-2.5 bg-[#F0EBE4]/60 dark:bg-[#243640]/60 border-b border-[#DCD7CF] dark:border-[#40515A] text-[11px] text-[#38444B] dark:text-[#CDD5D8] flex items-center justify-between">
        <span>
          <strong className="text-[#1F3442] dark:text-[#F7F5F0]">Created in Period:</strong> Current status of reservations generated in the timeframe.
          &nbsp;|&nbsp;
          <strong className="text-[#1F3442] dark:text-[#F7F5F0]">Lifecycle Transitions:</strong> Executed confirmation and cancellation events occurring in the timeframe.
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider text-[11px]">
              <th scope="col" rowSpan={2} className="py-3 px-4 font-semibold text-[#1F3442] dark:text-[#F7F5F0] border-r border-[#DCD7CF] dark:border-[#40515A] align-bottom">
                Reporting Period
              </th>
              <th scope="col" colSpan={6} className="py-2 px-4 font-semibold text-center text-[#1F3442] dark:text-[#F7F5F0] border-r border-[#DCD7CF] dark:border-[#40515A] bg-[#F0EBE4]/40 dark:bg-[#243640]/40">
                Reservations Created (Current Status)
              </th>
              <th scope="col" colSpan={2} className="py-2 px-4 font-semibold text-center text-[#B77952] dark:text-[#D79B72] bg-[#B77952]/5 dark:bg-[#B77952]/10">
                Lifecycle Events in Period
              </th>
            </tr>
            <tr className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] text-[10px] uppercase tracking-wider">
              <th scope="col" className="py-2 px-3 text-right font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Total</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-[#1EAA64]">Confirmed</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-[#1F3442] dark:text-[#F7F5F0]">Completed</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-amber-600 dark:text-amber-400">Pending</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-[#38444B] dark:text-[#CDD5D8]">Expired</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-red-600 dark:text-red-400 border-r border-[#DCD7CF] dark:border-[#40515A]">Cancelled</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-[#1EAA64] bg-[#B77952]/5 dark:bg-[#B77952]/10">Confirmed</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-red-600 dark:text-red-400 bg-[#B77952]/5 dark:bg-[#B77952]/10">Cancelled</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCD7CF]/50 dark:divide-[#40515A]/50">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-[#38444B] dark:text-[#CDD5D8] italic text-xs">
                  No booking events recorded for the selected period.
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => {
                const bc = row.bookingsCreated || {};
                const tr = row.transitions || {};
                return (
                  <tr key={row.period || idx} className="hover:bg-[#F0EBE4]/50 dark:hover:bg-[#243640]/50 transition-colors">
                    <td className="py-3 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0] border-r border-[#DCD7CF] dark:border-[#40515A]">
                      {row.label || row.period}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{bc.total || 0}</td>
                    <td className="py-3 px-3 text-right text-[#1EAA64] font-medium">{bc.confirmed || 0}</td>
                    <td className="py-3 px-3 text-right text-[#1F3442] dark:text-[#F7F5F0]">{bc.completed || 0}</td>
                    <td className="py-3 px-3 text-right text-amber-600 dark:text-amber-400">{bc.pending || 0}</td>
                    <td className="py-3 px-3 text-right text-[#38444B] dark:text-[#CDD5D8]">{bc.expired || 0}</td>
                    <td className="py-3 px-3 text-right text-red-600 dark:text-red-400 border-r border-[#DCD7CF] dark:border-[#40515A]">{bc.cancelled || 0}</td>
                    <td className="py-3 px-3 text-right text-[#1EAA64] font-semibold bg-[#B77952]/5 dark:bg-[#B77952]/10">{tr.confirmedInPeriod || 0}</td>
                    <td className="py-3 px-3 text-right text-red-600 dark:text-red-400 font-semibold bg-[#B77952]/5 dark:bg-[#B77952]/10">{tr.cancelledInPeriod || 0}</td>
                  </tr>
                );
              })
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                <th scope="row" className="py-3.5 px-4 font-bold text-[#1F3442] dark:text-[#F7F5F0] border-r border-[#DCD7CF] dark:border-[#40515A]">
                  Total
                </th>
                <td className="py-3.5 px-3 text-right text-[#1F3442] dark:text-[#F7F5F0]">{totals.bookingsCreated?.total || 0}</td>
                <td className="py-3.5 px-3 text-right text-[#1EAA64]">{totals.bookingsCreated?.confirmed || 0}</td>
                <td className="py-3.5 px-3 text-right text-[#1F3442] dark:text-[#F7F5F0]">{totals.bookingsCreated?.completed || 0}</td>
                <td className="py-3.5 px-3 text-right text-amber-600 dark:text-amber-400">{totals.bookingsCreated?.pending || 0}</td>
                <td className="py-3.5 px-3 text-right text-[#38444B] dark:text-[#CDD5D8]">{totals.bookingsCreated?.expired || 0}</td>
                <td className="py-3.5 px-3 text-right text-red-600 dark:text-red-400 border-r border-[#DCD7CF] dark:border-[#40515A]">{totals.bookingsCreated?.cancelled || 0}</td>
                <td className="py-3.5 px-3 text-right text-[#1EAA64] bg-[#B77952]/5 dark:bg-[#B77952]/10">{totals.transitions?.confirmedInPeriod || 0}</td>
                <td className="py-3.5 px-3 text-right text-red-600 dark:text-red-400 bg-[#B77952]/5 dark:bg-[#B77952]/10">{totals.transitions?.cancelledInPeriod || 0}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

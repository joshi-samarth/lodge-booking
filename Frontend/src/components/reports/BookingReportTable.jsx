export default function BookingReportTable({ report, isLoading }) {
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
    bookingsCreated: { total: 0, pending: 0, expired: 0, confirmed: 0, cancelled: 0, completed: 0 },
    transitions: { confirmedInPeriod: 0, cancelledInPeriod: 0 },
  };

  return (
    <div className="bg-white rounded-xl border border-sand shadow-xs overflow-hidden">
      {/* Header Info */}
      <div className="p-4 sm:p-5 border-b border-sand/80 bg-[#FAF8F4] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-serif font-bold text-charcoal text-base">Booking & Transition Trends</h3>
          <p className="text-xs text-muted mt-0.5">
            Differentiates reservations created in the period from lifecycle state transitions executed in the period
          </p>
        </div>
        <div className="text-right">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Total Reservations Created:
          </span>
          <p className="text-sm font-bold text-forest">
            {totals.bookingsCreated?.total || 0}
          </p>
        </div>
      </div>

      {/* Clarification Alert */}
      <div className="px-4 py-2.5 bg-sand/20 border-b border-sand/60 text-[11px] text-charcoal flex items-center justify-between">
        <span>
          <strong>Created in Period:</strong> Current status of reservations generated in the timeframe.
          &nbsp;|&nbsp;
          <strong>Lifecycle Transitions:</strong> Executed confirmation and cancellation events occurring in the timeframe.
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-sand bg-[#FAF8F4]/80 text-muted uppercase tracking-wider text-[11px]">
              <th scope="col" rowSpan={2} className="py-3 px-4 font-semibold text-charcoal border-r border-sand/60 align-bottom">
                Reporting Period
              </th>
              <th scope="col" colSpan={6} className="py-2 px-4 font-semibold text-center text-charcoal border-r border-sand/60 bg-sand/10">
                Reservations Created (Current Status)
              </th>
              <th scope="col" colSpan={2} className="py-2 px-4 font-semibold text-center text-forest bg-forest/5">
                Lifecycle Events in Period
              </th>
            </tr>
            <tr className="border-b border-sand bg-[#FAF8F4] text-muted text-[10px] uppercase tracking-wider">
              <th scope="col" className="py-2 px-3 text-right font-semibold text-charcoal">Total</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-forest">Confirmed</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-charcoal">Completed</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-amber-700">Pending</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-muted">Expired</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-red-700 border-r border-sand/60">Cancelled</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-forest bg-forest/5">Confirmed</th>
              <th scope="col" className="py-2 px-3 text-right font-semibold text-red-700 bg-forest/5">Cancelled</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand/40">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-muted italic text-xs">
                  No booking events recorded for the selected period.
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => {
                const bc = row.bookingsCreated || {};
                const tr = row.transitions || {};
                return (
                  <tr key={row.period || idx} className="hover:bg-sand/10 transition-colors">
                    <td className="py-3 px-4 font-medium text-charcoal border-r border-sand/40">
                      {row.label || row.period}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-charcoal">{bc.total || 0}</td>
                    <td className="py-3 px-3 text-right text-forest font-medium">{bc.confirmed || 0}</td>
                    <td className="py-3 px-3 text-right text-charcoal">{bc.completed || 0}</td>
                    <td className="py-3 px-3 text-right text-amber-700">{bc.pending || 0}</td>
                    <td className="py-3 px-3 text-right text-muted">{bc.expired || 0}</td>
                    <td className="py-3 px-3 text-right text-red-700 border-r border-sand/40">{bc.cancelled || 0}</td>
                    <td className="py-3 px-3 text-right text-forest font-semibold bg-forest/5">{tr.confirmedInPeriod || 0}</td>
                    <td className="py-3 px-3 text-right text-red-700 font-semibold bg-forest/5">{tr.cancelledInPeriod || 0}</td>
                  </tr>
                );
              })
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-sand bg-[#FAF8F4] font-bold text-charcoal">
                <th scope="row" className="py-3.5 px-4 font-bold text-charcoal border-r border-sand/60">
                  Total
                </th>
                <td className="py-3.5 px-3 text-right text-charcoal">{totals.bookingsCreated?.total || 0}</td>
                <td className="py-3.5 px-3 text-right text-forest">{totals.bookingsCreated?.confirmed || 0}</td>
                <td className="py-3.5 px-3 text-right text-charcoal">{totals.bookingsCreated?.completed || 0}</td>
                <td className="py-3.5 px-3 text-right text-amber-700">{totals.bookingsCreated?.pending || 0}</td>
                <td className="py-3.5 px-3 text-right text-muted">{totals.bookingsCreated?.expired || 0}</td>
                <td className="py-3.5 px-3 text-right text-red-700 border-r border-sand/60">{totals.bookingsCreated?.cancelled || 0}</td>
                <td className="py-3.5 px-3 text-right text-forest bg-forest/5">{totals.transitions?.confirmedInPeriod || 0}</td>
                <td className="py-3.5 px-3 text-right text-red-700 bg-forest/5">{totals.transitions?.cancelledInPeriod || 0}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

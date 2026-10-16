import {
  CalendarDays,
  CheckCircle2,
  TrendingUp,
  BedDouble,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { formatCurrencyINR, formatPercent } from '../../utils/analyticsFormatters.js';
import Skeleton from '../ui/Skeleton.jsx';

export default function KpiCardsGrid({ overview, isLoading }) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>
    );
  }

  const bookings = overview?.bookings || {};
  const revenue = overview?.revenue || {};
  const occupancy = overview?.occupancy || {};

  const cards = [
    {
      id: 'net-collected',
      title: 'Net Cash Collected',
      value: formatCurrencyINR(revenue.netCollected),
      icon: TrendingUp,
      accentColor: 'text-[#1EAA64] bg-[#1EAA64]/10 border-[#1EAA64]/20',
      subtitle: `Gross: ${formatCurrencyINR(revenue.grossCollectedPayments)}`,
      badge: 'Cash Basis',
      badgeClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    },
    {
      id: 'total-bookings',
      title: 'Total Bookings',
      value: bookings.totalBookings ?? 0,
      icon: CalendarDays,
      accentColor: 'text-[#B77952] bg-[#B77952]/10 border-[#B77952]/20',
      subtitle: `${bookings.conversionRate ?? 0}% confirmed rate`,
      badge: 'Created',
      badgeClass: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    },
    {
      id: 'confirmed-bookings',
      title: 'Confirmed Bookings',
      value: bookings.confirmedBookings ?? 0,
      icon: CheckCircle2,
      accentColor: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
      subtitle: `${bookings.statusBreakdown?.currentStatusOfCreated?.confirmed ?? 0} currently active`,
      badge: 'Authoritative',
      badgeClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    },
    {
      id: 'occupancy-rate',
      title: 'Occupancy Rate',
      value: formatPercent(occupancy.occupancyPercentage),
      icon: BedDouble,
      accentColor: 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800',
      subtitle: `${occupancy.occupiedRoomNights ?? 0} / ${occupancy.sellableRoomNights ?? 0} room-nights`,
      badge: 'Stay Window',
      badgeClass: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    },
    {
      id: 'completed-refunds',
      title: 'Completed Refunds',
      value: formatCurrencyINR(revenue.completedRefunds),
      icon: RotateCcw,
      accentColor: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
      subtitle: `${revenue.completedRefundsCount ?? 0} refunds completed`,
      badge: 'Verified',
      badgeClass: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    },
    {
      id: 'cancelled-bookings',
      title: 'Cancelled Bookings',
      value: bookings.cancelledBookings ?? 0,
      icon: XCircle,
      accentColor: 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800',
      subtitle: `${bookings.statusBreakdown?.currentStatusOfCreated?.cancelled ?? 0} created in period`,
      badge: 'Events',
      badgeClass: 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
      {cards.map((card) => {
        const IconComponent = card.icon;
        return (
          <div
            key={card.id}
            className="bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] p-5 flex flex-col justify-between shadow-xs hover:border-[#B77952]/40 transition-all"
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#38444B] dark:text-[#CDD5D8] line-clamp-1">
                {card.title}
              </span>
              <div className={`p-2 rounded-lg border ${card.accentColor} shrink-0`} aria-hidden="true">
                <IconComponent className="w-4 h-4" />
              </div>
            </div>

            <div className="my-1">
              <div className="text-xl sm:text-2xl font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
                {card.value}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#38444B] dark:text-[#CDD5D8] pt-2 border-t border-[#DCD7CF]/50 dark:border-[#40515A]/50 mt-1">
              <span className="truncate">{card.subtitle}</span>
              <span
                className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border uppercase tracking-wider shrink-0 ml-1 ${card.badgeClass}`}
              >
                {card.badge}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

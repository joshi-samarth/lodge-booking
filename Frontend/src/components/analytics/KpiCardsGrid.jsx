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
          <div key={idx} className="bg-white rounded-xl border border-sand p-5 space-y-3 shadow-xs">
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
      accentColor: 'text-forest bg-forest/10 border-forest/20',
      subtitle: `Gross: ${formatCurrencyINR(revenue.grossCollectedPayments)}`,
      badge: 'Cash Basis',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    },
    {
      id: 'total-bookings',
      title: 'Total Bookings',
      value: bookings.totalBookings ?? 0,
      icon: CalendarDays,
      accentColor: 'text-gold-700 bg-gold-500/10 border-gold-500/20',
      subtitle: `${bookings.conversionRate ?? 0}% confirmed rate`,
      badge: 'Created',
      badgeClass: 'bg-gold-50 text-gold-800 border-gold-200',
    },
    {
      id: 'confirmed-bookings',
      title: 'Confirmed Bookings',
      value: bookings.confirmedBookings ?? 0,
      icon: CheckCircle2,
      accentColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      subtitle: `${bookings.statusBreakdown?.currentStatusOfCreated?.confirmed ?? 0} currently active`,
      badge: 'Authoritative',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      id: 'occupancy-rate',
      title: 'Occupancy Rate',
      value: formatPercent(occupancy.occupancyPercentage),
      icon: BedDouble,
      accentColor: 'text-blue-700 bg-blue-50 border-blue-200',
      subtitle: `${occupancy.occupiedRoomNights ?? 0} / ${occupancy.sellableRoomNights ?? 0} room-nights`,
      badge: 'Stay Window',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    },
    {
      id: 'completed-refunds',
      title: 'Completed Refunds',
      value: formatCurrencyINR(revenue.completedRefunds),
      icon: RotateCcw,
      accentColor: 'text-amber-700 bg-amber-50 border-amber-200',
      subtitle: `${revenue.completedRefundsCount ?? 0} refunds completed`,
      badge: 'Verified',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      id: 'cancelled-bookings',
      title: 'Cancelled Bookings',
      value: bookings.cancelledBookings ?? 0,
      icon: XCircle,
      accentColor: 'text-rose-700 bg-rose-50 border-rose-200',
      subtitle: `${bookings.statusBreakdown?.currentStatusOfCreated?.cancelled ?? 0} created in period`,
      badge: 'Events',
      badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
      {cards.map((card) => {
        const IconComponent = card.icon;
        return (
          <div
            key={card.id}
            className="bg-white rounded-xl border border-sand p-5 flex flex-col justify-between shadow-xs hover:border-gold-300 transition-all"
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted line-clamp-1">
                {card.title}
              </span>
              <div className={`p-2 rounded-lg border ${card.accentColor} shrink-0`} aria-hidden="true">
                <IconComponent className="w-4 h-4" />
              </div>
            </div>

            <div className="my-1">
              <div className="text-xl sm:text-2xl font-serif font-bold text-forest-950 tracking-tight">
                {card.value}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-muted pt-2 border-t border-sand/50 mt-1">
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

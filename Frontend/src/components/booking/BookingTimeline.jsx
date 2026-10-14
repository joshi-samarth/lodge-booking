import {
  ClipboardList,
  CreditCard,
  Clock,
  XCircle,
  CheckCircle2,
  Hotel,
  AlertTriangle,
  CalendarDays,
  Key,
  Check,
} from 'lucide-react';

/**
 * BookingTimeline — Visual progress timeline for a booking lifecycle.
 * Uses only backend-authoritative status fields; no date inference.
 */
export default function BookingTimeline({ booking }) {
  if (!booking) return null;

  const { status, stayStatus, paymentState, checkIn, checkOut, createdAt, cancelledAt, noShowAt } = booking;

  const steps = [];

  // Step 1: Reservation Created
  steps.push({
    key: 'created',
    icon: <ClipboardList className="w-4 h-4" />,
    label: 'Reservation Created',
    sublabel: createdAt
      ? new Date(createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : null,
    state: 'done',
  });

  // Step 2: Payment
  if (status === 'PENDING') {
    steps.push({ key: 'payment', icon: <CreditCard className="w-4 h-4" />, label: 'Awaiting Payment', sublabel: 'Complete payment to confirm your stay', state: 'active' });
  } else if (status === 'EXPIRED') {
    steps.push({ key: 'payment', icon: <Clock className="w-4 h-4" />, label: 'Hold Expired', sublabel: 'Payment not completed in time', state: 'error' });
  } else if (status === 'CANCELLED' && paymentState !== 'PAID') {
    steps.push({
      key: 'payment',
      icon: <XCircle className="w-4 h-4" />,
      label: 'Cancelled (Unpaid Hold)',
      sublabel: cancelledAt
        ? new Date(cancelledAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        : null,
      state: 'error',
    });
  } else {
    steps.push({ key: 'payment', icon: <CheckCircle2 className="w-4 h-4" />, label: 'Payment Confirmed', sublabel: 'Razorpay payment verified', state: 'done' });
  }

  // Step 3: Check-In
  if (['CONFIRMED', 'COMPLETED'].includes(status) || (status === 'CANCELLED' && paymentState === 'PAID')) {
    const ss = stayStatus;
    if (ss === 'CHECKED_IN') {
      steps.push({
        key: 'checkin', icon: <Hotel className="w-4 h-4" />, label: 'Checked In',
        sublabel: booking.checkedInAt
          ? new Date(booking.checkedInAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
          : `Expected: ${checkIn}`,
        state: 'active',
      });
    } else if (ss === 'NO_SHOW') {
      steps.push({
        key: 'checkin', icon: <AlertTriangle className="w-4 h-4" />, label: 'Marked No-Show',
        sublabel: noShowAt
          ? new Date(noShowAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
          : null,
        state: 'error',
      });
    } else if (ss === 'CHECKED_OUT' || status === 'COMPLETED') {
      steps.push({
        key: 'checkin', icon: <Hotel className="w-4 h-4" />, label: 'Checked In',
        sublabel: booking.checkedInAt
          ? new Date(booking.checkedInAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
          : checkIn,
        state: 'done',
      });
    } else if (status === 'CANCELLED') {
      steps.push({
        key: 'checkin', icon: <XCircle className="w-4 h-4" />, label: 'Cancelled Before Check-In',
        sublabel: cancelledAt
          ? new Date(cancelledAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
          : null,
        state: 'error',
      });
    } else {
      steps.push({ key: 'checkin', icon: <CalendarDays className="w-4 h-4" />, label: 'Check-In Scheduled', sublabel: `Expected: ${checkIn}`, state: 'upcoming' });
    }
  }

  // Step 4: Check-Out / Complete
  const ss = stayStatus;
  if (ss === 'CHECKED_OUT' || status === 'COMPLETED') {
    steps.push({
      key: 'checkout', icon: <Key className="w-4 h-4" />, label: 'Checked Out',
      sublabel: booking.checkedOutAt
        ? new Date(booking.checkedOutAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        : checkOut,
      state: 'done',
    });
    steps.push({ key: 'complete', icon: <Check className="w-4 h-4" />, label: 'Stay Completed', sublabel: 'Thank you for staying with us!', state: 'done' });
  } else if (ss === 'CHECKED_IN') {
    steps.push({ key: 'checkout', icon: <Key className="w-4 h-4" />, label: 'Check-Out Scheduled', sublabel: `Expected: ${checkOut}`, state: 'upcoming' });
  }

  const stateConfig = {
    done:     { circle: 'bg-navy dark:bg-copper border-navy dark:border-copper text-white dark:text-navy', line: 'bg-navy/30 dark:bg-copper/30', text: 'text-navy dark:text-ivory font-semibold' },
    active:   { circle: 'bg-copper border-copper text-white ring-4 ring-copper/20', line: 'bg-border dark:bg-navy-700', text: 'text-copper dark:text-copper-light font-bold' },
    upcoming: { circle: 'bg-white dark:bg-navy-800 border-border dark:border-navy-700 text-slate dark:text-slate-light', line: 'bg-border dark:bg-navy-700', text: 'text-slate dark:text-slate-light' },
    error:    { circle: 'bg-rose-100 border-rose-300 text-rose-700', line: 'bg-rose-100', text: 'text-rose-700 dark:text-rose-400' },
  };

  return (
    <div className="space-y-0" role="list" aria-label="Booking lifecycle timeline">
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const cfg = stateConfig[step.state] || stateConfig.upcoming;
        return (
          <div key={step.key} className="flex gap-4" role="listitem">
            <div className="flex flex-col items-center">
              <div
                className={`w-9 h-9 rounded-full border-2 flex items-center justify-center text-sm flex-shrink-0 shadow-xs transition-all ${cfg.circle}`}
                aria-hidden="true"
              >
                {step.icon}
              </div>
              {!isLast && <div className={`w-0.5 flex-1 min-h-[20px] my-1 rounded-full ${cfg.line}`} aria-hidden="true" />}
            </div>
            <div className="pb-5 pt-1.5 min-w-0">
              <p className={`text-sm font-semibold leading-tight ${cfg.text}`}>{step.label}</p>
              {step.sublabel && <p className="text-[11px] text-slate dark:text-slate-light mt-0.5 leading-snug">{step.sublabel}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

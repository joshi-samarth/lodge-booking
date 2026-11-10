import { Check } from 'lucide-react';
import { BOOKING_STAGES } from '../../utils/bookingFlow.js';

/**
 * Compact three-stage progress indicator shared by room selection and checkout.
 * `current` is the id of the active stage. Completed stages can optionally be clicked.
 */
export default function BookingStepper({ current = 'select', onNavigate = null, className = '' }) {
  const currentIndex = Math.max(
    0,
    BOOKING_STAGES.findIndex((s) => s.id === current)
  );

  return (
    <nav aria-label="Booking progress" className={className}>
      <ol className="flex items-center gap-2 sm:gap-3">
        {BOOKING_STAGES.map((stage, index) => {
          const isDone = index < currentIndex;
          const isCurrent = index === currentIndex;
          const canNavigate = isDone && typeof onNavigate === 'function';

          const marker = (
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                isDone
                  ? 'bg-primary text-primary-foreground'
                  : isCurrent
                  ? 'border-2 border-accent text-accent'
                  : 'border border-border text-foreground-secondary'
              }`}
              aria-hidden="true"
            >
              {isDone ? <Check className="h-3.5 w-3.5" /> : index + 1}
            </span>
          );

          const label = (
            <span
              className={`text-xs sm:text-sm ${
                isCurrent ? 'font-bold text-foreground' : 'font-medium text-foreground-secondary'
              } ${isCurrent ? '' : 'hidden sm:inline'}`}
            >
              {stage.label}
            </span>
          );

          return (
            <li
              key={stage.id}
              className="flex items-center gap-2 sm:gap-3"
              aria-current={isCurrent ? 'step' : undefined}
            >
              {canNavigate ? (
                <button
                  type="button"
                  onClick={() => onNavigate(stage.id)}
                  className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {marker}
                  {label}
                </button>
              ) : (
                <span className="flex items-center gap-2">
                  {marker}
                  {label}
                </span>
              )}
              {index < BOOKING_STAGES.length - 1 && (
                <span className="h-px w-4 bg-border sm:w-10" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

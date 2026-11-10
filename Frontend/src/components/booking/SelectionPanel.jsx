import { useState } from 'react';
import { useStickyBar } from '../../hooks/useStickyBar.js';
import { X, ChevronUp, ChevronDown, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { summarizeCapacity, formatGuests, formatStayDate } from '../../utils/bookingFlow.js';

function CapacityNote({ capacity }) {
  if (capacity.capacity === 0) return null;
  if (capacity.shortBy > 0) {
    return (
      <p
        className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
        role="status"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Your party has {capacity.totalGuests} guests but these rooms hold {capacity.capacity}. Add a room for{' '}
          {capacity.shortBy} more {capacity.shortBy === 1 ? 'guest' : 'guests'}.
        </span>
      </p>
    );
  }
  return (
    <p className="flex items-start gap-2 text-xs text-foreground-secondary" role="status">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
      <span>
        Fits all {capacity.totalGuests} {capacity.totalGuests === 1 ? 'guest' : 'guests'}.
      </span>
    </p>
  );
}

function RoomLines({ rooms, nights, onRemove }) {
  return (
    <ul className="divide-y divide-border">
      {rooms.map((room) => {
        const nightly = Number(room.pricePerNight) || 0;
        return (
          <li key={room.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{room.name}</p>
              <p className="text-xs text-foreground-secondary">
                Room {room.roomNumber} · {formatCurrency(nightly)} x {nights} {nights === 1 ? 'night' : 'nights'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <span className="text-sm font-semibold text-foreground">{formatCurrency(nightly * nights)}</span>
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(room.id)}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-foreground-secondary hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  aria-label={`Remove ${room.name}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function SummaryBody({ rooms, checkIn, checkOut, nights, adults, children, total, onRemove, onClear }) {
  const capacity = summarizeCapacity(rooms, adults, children);
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <dt className="font-semibold uppercase tracking-wider text-foreground-secondary">Check-in</dt>
          <dd className="mt-0.5 text-sm font-semibold text-foreground">{formatStayDate(checkIn)}</dd>
        </div>
        <div>
          <dt className="font-semibold uppercase tracking-wider text-foreground-secondary">Check-out</dt>
          <dd className="mt-0.5 text-sm font-semibold text-foreground">{formatStayDate(checkOut)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="font-semibold uppercase tracking-wider text-foreground-secondary">Guests</dt>
          <dd className="mt-0.5 text-sm font-semibold text-foreground">
            {formatGuests(adults, children)} · {nights} {nights === 1 ? 'night' : 'nights'}
          </dd>
        </div>
      </dl>

      <RoomLines rooms={rooms} nights={nights} onRemove={onRemove} />

      <CapacityNote capacity={capacity} />

      <div className="flex items-baseline justify-between border-t border-border pt-3">
        <span className="text-sm font-semibold text-foreground">Estimated total</span>
        <span className="text-xl font-bold text-foreground">{formatCurrency(total)}</span>
      </div>
      <p className="text-xs text-foreground-secondary">
        The final amount is confirmed by the lodge when you continue.
      </p>

      {onClear && (
        <button
          type="button"
          onClick={onClear}
          className="cursor-pointer text-xs font-semibold text-foreground-secondary underline underline-offset-2 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Clear selection
        </button>
      )}
    </div>
  );
}

/**
 * Selection summary for the first booking stage.
 * Desktop: sticky side card. Mobile: fixed bottom bar that expands into a details sheet.
 */
export default function SelectionPanel({
  rooms = [],
  checkIn,
  checkOut,
  nights = 1,
  adults = 2,
  children = 0,
  total = 0,
  onRemove,
  onClear,
  onContinue,
  continueLabel = 'Continue',
  isContinueBusy = false,
  disabled = false,
}) {
  const [expanded, setExpanded] = useState(false);
  const capacity = summarizeCapacity(rooms, adults, children);
  const hasRooms = rooms.length > 0;
  const blocked = !hasRooms || capacity.shortBy > 0 || isContinueBusy || disabled;

  const sheetOpen = expanded && hasRooms;
  useStickyBar(hasRooms);

  const shared = { rooms, checkIn, checkOut, nights, adults, children, total, onRemove, onClear };

  const continueButton = (extra = '') => (
    <button
      type="button"
      onClick={onContinue}
      disabled={blocked}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50 ${extra}`}
    >
      {continueLabel}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </button>
  );

  return (
    <>
      {/* Desktop */}
      <aside
        className="sticky top-24 hidden rounded-xl border border-border bg-surface p-5 lg:block"
        aria-label="Your selection"
      >
        <h2 className="mb-4 text-base font-bold text-foreground">Your stay</h2>
        {hasRooms ? (
          <div className="space-y-5">
            <SummaryBody {...shared} />
            {continueButton('w-full')}
            {capacity.shortBy > 0 && (
              <p className="text-center text-xs text-foreground-secondary">
                Add more room capacity to continue.
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-foreground-secondary">
            Choose one or more rooms. Your dates, guests and total will appear here.
          </p>
        )}
      </aside>

      {/* Mobile bottom bar */}
      {hasRooms && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface shadow-[0_-4px_16px_rgba(0,0,0,0.08)] lg:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {sheetOpen && (
            <div
              id="mobile-selection-details"
              className="max-h-[55vh] overflow-y-auto border-b border-border px-4 py-4"
            >
              <SummaryBody {...shared} />
            </div>
          )}
          <div className="flex items-center gap-3 px-4 py-3">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={sheetOpen}
              aria-controls="mobile-selection-details"
              className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="min-w-0">
                <span className="block truncate text-xs text-foreground-secondary">
                  {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} · {nights} {nights === 1 ? 'night' : 'nights'}
                </span>
                <span className="block text-base font-bold leading-tight text-foreground">
                  {formatCurrency(total)}
                </span>
              </span>
              {sheetOpen ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-foreground-secondary" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4 shrink-0 text-foreground-secondary" aria-hidden="true" />
              )}
            </button>
            {continueButton('shrink-0')}
          </div>
          {capacity.shortBy > 0 && (
            <p className="px-4 pb-3 text-xs text-amber-800 dark:text-amber-200" role="status">
              Rooms hold {capacity.capacity} of {capacity.totalGuests} guests. Add another room to continue.
            </p>
          )}
        </div>
      )}
    </>
  );
}

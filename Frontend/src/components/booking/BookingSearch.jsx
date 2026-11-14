import { useState, useMemo, useId } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getTodayDateString,
  getNextDayString,
  validateStayDates,
  calculateNights,
} from '../../utils/dateValidation.js';
import { Calendar, Users, Search } from 'lucide-react';
import FieldError from '../ui/FieldError.jsx';

const fieldShell =
  'flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-background px-3 py-2 focus-within:ring-2 focus-within:ring-accent';
const fieldLabel =
  'flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-foreground-secondary';
// 16px on small screens prevents iOS from zooming the page when a field is focused
const fieldControl =
  'w-full min-h-7 bg-transparent text-base font-semibold text-foreground focus:outline-none sm:text-sm';

/**
 * Stay search used on the homepage and the room selection page.
 * variant: 'hero' (on top of imagery), 'card' (standalone) - both share one layout.
 */
export default function BookingSearch({
  initialCheckIn = '',
  initialCheckOut = '',
  initialAdults = 2,
  initialChildren = 0,
  initialRoomTypeId = '',
  onSearch = null,
  className = '',
  submitLabel = 'Search rooms',
  compact = false, // keep the 2-column layout on large screens (use inside narrow columns)
}) {
  const navigate = useNavigate();
  const uid = useId();

  const todayStr = useMemo(() => getTodayDateString('Asia/Kolkata'), []);
  const defaultCheckIn = initialCheckIn || todayStr;
  const defaultCheckOut = initialCheckOut || getNextDayString(defaultCheckIn);

  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const [adults, setAdults] = useState(initialAdults || 2);
  const [children, setChildren] = useState(initialChildren || 0);
  const [errors, setErrors] = useState({});

  const handleCheckInChange = (e) => {
    const val = e.target.value;
    setCheckIn(val);
    setErrors({});
    if (val && checkOut && val >= checkOut) {
      setCheckOut(getNextDayString(val));
    }
  };

  const handleCheckOutChange = (e) => {
    setCheckOut(e.target.value);
    setErrors({});
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const validation = validateStayDates({
      checkIn,
      checkOut,
      adults: Number(adults),
      children: Number(children),
    });
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});

    const params = new URLSearchParams();
    params.set('checkIn', checkIn);
    params.set('checkOut', checkOut);
    params.set('adults', String(adults));
    params.set('children', String(children));
    if (initialRoomTypeId) params.set('roomTypeId', initialRoomTypeId);

    if (onSearch) {
      onSearch({
        checkIn,
        checkOut,
        adults: Number(adults),
        children: Number(children),
        roomTypeId: initialRoomTypeId,
        queryString: params.toString(),
      });
    } else {
      navigate(`/rooms?${params.toString()}`);
    }
  };

  const nights = useMemo(() => calculateNights(checkIn, checkOut), [checkIn, checkOut]);
  const errorText = errors.checkIn || errors.checkOut || errors.adults || errors.children;
  const errorId = `${uid}-error`;

  return (
    <div className={`rounded-xl border border-border bg-surface p-3 text-foreground shadow-sm sm:p-4 ${className}`}>
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-describedby={errorText ? errorId : undefined}
        className={`grid grid-cols-2 gap-3 ${compact ? '' : 'lg:grid-cols-[1fr_1fr_1.3fr_auto] lg:items-stretch'}`}
      >
        <div className={fieldShell}>
          <label htmlFor={`${uid}-in`} className={fieldLabel}>
            <Calendar className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> Check-in
          </label>
          <input
            id={`${uid}-in`}
            type="date"
            value={checkIn}
            min={todayStr}
            onChange={handleCheckInChange}
            className={fieldControl}
            required
          />
        </div>

        <div className={fieldShell}>
          <label htmlFor={`${uid}-out`} className={fieldLabel}>
            <Calendar className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> Check-out
          </label>
          <input
            id={`${uid}-out`}
            type="date"
            value={checkOut}
            min={checkIn ? getNextDayString(checkIn) : todayStr}
            onChange={handleCheckOutChange}
            className={fieldControl}
            required
          />
        </div>

        <div className={`${fieldShell} col-span-2 lg:col-span-1`}>
          <span className={fieldLabel}>
            <Users className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> Guests
          </span>
          <div className="flex items-center gap-2">
            <select
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value))}
              className={`${fieldControl} cursor-pointer`}
              aria-label="Adults"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'adult' : 'adults'}
                </option>
              ))}
            </select>
            <select
              value={children}
              onChange={(e) => setChildren(Number(e.target.value))}
              className={`${fieldControl} cursor-pointer`}
              aria-label="Children"
            >
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'child' : 'children'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          className={`col-span-2 inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${compact ? '' : 'lg:col-span-1'}`}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {submitLabel}
        </button>
      </form>

      {errorText ? (
        <FieldError id={errorId} className="mt-2 px-1 text-xs font-medium text-destructive">
          {errorText}
        </FieldError>
      ) : (
        nights > 0 && (
          <p className="mt-2 px-1 text-xs text-foreground-secondary">
            {nights} {nights === 1 ? 'night' : 'nights'}
          </p>
        )
      )}
    </div>
  );
}

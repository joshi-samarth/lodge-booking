import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, BedDouble, Users, CheckCircle2, Banknote, Clock, Minus, Plus } from 'lucide-react';
import { availabilityApi } from '../../api/availability.api.js';
import { frontDeskApi } from '../../api/frontDesk.api.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Select from '../../components/ui/Select.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import {
  getTodayDateString,
  getNextDayString,
  validateStayDates,
  isValidCalendarDate,
  calculateNights,
} from '../../utils/dateValidation.js';
import { DESK_PAYMENT_METHODS } from '../../utils/roles.js';

const PHONE_REGEX = /^(\+?[1-9]\d{6,14}|[6-9]\d{9})$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const formatInr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const MAX_GUESTS = 60;

/** Adds whole days to a YYYY-MM-DD date. */
function addDays(ymd, days) {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** API errors: prefer per-field validation messages over the generic "Validation failed". */
function apiErrorMessage(err) {
  const data = err?.response?.data;
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    return data.errors.map((e) => e.message).join(' · ');
  }
  return data?.message || err?.message || 'Something went wrong. Please try again.';
}

/**
 * Front desk: book rooms for a walk-in or phone guest.
 * 1) dates + party size -> live availability, 2) pick rooms, 3) guest details, 4) pay now (cash/UPI/card/bank) or later.
 */
export default function WalkInBookingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const today = getTodayDateString('Asia/Kolkata');

  const [dates, setDates] = useState({ checkIn: today, checkOut: getNextDayString(today) });
  // Kept as text so the field can be cleared and retyped (e.g. delete "1", type "2")
  const [guestInput, setGuestInput] = useState('1');
  const parsedGuests = Number.parseInt(guestInput, 10);
  const guestError =
    guestInput.trim() === ''
      ? 'Enter the number of guests'
      : !Number.isInteger(parsedGuests) || parsedGuests < 1
      ? 'At least 1 guest'
      : parsedGuests > MAX_GUESTS
      ? `At most ${MAX_GUESTS} guests`
      : null;
  const guestCount = guestError ? 1 : parsedGuests;
  const [search, setSearch] = useState(null); // the dates actually searched
  const [selectedIds, setSelectedIds] = useState([]);
  const [guest, setGuest] = useState({ name: '', phone: '', email: '', specialRequest: '' });
  const [payment, setPayment] = useState({ mode: 'PAY_NOW', method: 'CASH', reference: '' });
  const [formErrors, setFormErrors] = useState({});

  // validateStayDates returns { isValid, errors, nights }
  const dateErrors = validateStayDates({ checkIn: dates.checkIn, checkOut: dates.checkOut }).errors;

  const availabilityQuery = useQuery({
    queryKey: ['front-desk-availability', search?.checkIn, search?.checkOut],
    queryFn: () => availabilityApi.getAllAvailableRooms({ checkIn: search.checkIn, checkOut: search.checkOut, limit: 100 }),
    enabled: Boolean(search),
    staleTime: 0,
  });

  const availableRooms = availabilityQuery.data?.data?.rooms || [];
  const nights = availabilityQuery.data?.data?.search?.nights || 0;
  const selectedRooms = availableRooms.filter((r) => selectedIds.includes(r.id));
  const capacity = selectedRooms.reduce((sum, r) => sum + (r.maxOccupancy || 0), 0);
  const total = selectedRooms.reduce((sum, r) => sum + Number(r.pricePerNight) * nights, 0);

  const createMutation = useMutation({
    mutationFn: (payload) => frontDeskApi.createWalkInBooking(payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-bookings-list'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stays'] });
      queryClient.invalidateQueries({ queryKey: ['front-desk'] });
      navigate(`/admin/bookings/${res.data.id}`, { state: { justCreated: true } });
    },
    onError: (err) => {
      // Room taken in the meantime (website or another desk): refresh the list so the receptionist sees it
      if (err?.response?.status === 409) {
        setSelectedIds([]);
        availabilityQuery.refetch();
      }
    },
  });

  // Changing the dates invalidates the room list shown for the previous search
  const changeDates = (next) => {
    setDates(next);
    if (search && (next.checkIn !== search.checkIn || next.checkOut !== search.checkOut)) {
      setSearch(null);
      setSelectedIds([]);
    }
  };

  // Check-out follows check-in: keep the current length of stay (1 night by default); staff can still change it
  const handleCheckInChange = (value) => {
    if (!isValidCalendarDate(value)) {
      changeDates({ ...dates, checkIn: value });
      return;
    }
    const currentNights =
      isValidCalendarDate(dates.checkIn) && isValidCalendarDate(dates.checkOut) && dates.checkOut > dates.checkIn
        ? calculateNights(dates.checkIn, dates.checkOut)
        : 1;
    changeDates({ checkIn: value, checkOut: addDays(value, Math.min(Math.max(currentNights, 1), 30)) });
  };

  const stepGuests = (delta) => {
    const base = guestError ? 1 : parsedGuests;
    setGuestInput(String(Math.min(MAX_GUESTS, Math.max(1, base + delta))));
  };

  const canSearch = Object.keys(dateErrors).length === 0 && !guestError;

  const handleSearch = (e) => {
    e.preventDefault();
    if (!canSearch) return;
    setSelectedIds([]);
    createMutation.reset();
    setSearch({ ...dates });
  };

  const toggleRoom = (id) =>
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const handleSubmit = (e) => {
    e.preventDefault();
    const errors = {};
    if (guestError) errors.rooms = guestError;
    if (selectedRooms.length === 0) errors.rooms = 'Select at least one room.';
    if (capacity < guestCount) errors.rooms = `Selected rooms hold ${capacity} guests; the party has ${guestCount}.`;
    if (guest.name.trim().length < 2) errors.name = 'Guest name is required.';
    if (!PHONE_REGEX.test(guest.phone.replace(/[\s-]/g, ''))) errors.phone = 'Enter a valid mobile number.';
    if (guest.email.trim() && !EMAIL_REGEX.test(guest.email.trim())) errors.email = 'Enter a valid email or leave it empty.';
    if (payment.mode === 'PAY_NOW' && payment.method !== 'CASH' && !payment.reference.trim()) {
      errors.reference = 'Transaction / reference number is required for UPI, card and bank payments.';
    }
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    createMutation.mutate({
      checkIn: search.checkIn,
      checkOut: search.checkOut,
      roomIds: selectedIds,
      guestCount: Number(guestCount),
      guestName: guest.name.trim(),
      guestPhone: guest.phone.trim(),
      guestEmail: guest.email.trim() || null,
      specialRequest: guest.specialRequest.trim() || null,
      paymentMode: payment.mode,
      paymentMethod: payment.mode === 'PAY_NOW' ? payment.method : null,
      paymentReference: payment.mode === 'PAY_NOW' ? payment.reference.trim() || null : null,
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="New walk-in booking"
        subtitle="Book rooms for a guest at the desk or on the phone. Rooms are confirmed immediately and cannot be double-booked with the website."
      />

      {/* Step 1: dates and party */}
      <Card>
        {/* items-start keeps every field on the same line when one of them shows an error underneath */}
        <form onSubmit={handleSearch} className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start lg:grid-cols-4">
          <Input
            type="date"
            label="Check-in"
            min={today}
            value={dates.checkIn}
            onChange={(e) => handleCheckInChange(e.target.value)}
            error={dateErrors.checkIn}
            required
          />
          <Input
            type="date"
            label="Check-out"
            min={isValidCalendarDate(dates.checkIn) ? getNextDayString(dates.checkIn) : today}
            value={dates.checkOut}
            onChange={(e) => changeDates({ ...dates, checkOut: e.target.value })}
            error={dateErrors.checkOut}
            helperText={
              !dateErrors.checkIn && !dateErrors.checkOut && isValidCalendarDate(dates.checkIn) && isValidCalendarDate(dates.checkOut)
                ? `${calculateNights(dates.checkIn, dates.checkOut)} night${calculateNights(dates.checkIn, dates.checkOut) === 1 ? '' : 's'}`
                : undefined
            }
            required
          />
          <div className="space-y-1">
            <label htmlFor="walkin-guests" className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
              Guests
            </label>
            <div className="flex items-stretch gap-1.5">
              <button
                type="button"
                onClick={() => stepGuests(-1)}
                disabled={!guestError && parsedGuests <= 1}
                aria-label="One guest fewer"
                className="inline-flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#DCD7CF] bg-white text-[#1F3442] hover:bg-[#F7F5F0] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#40515A] dark:bg-[#101A20] dark:text-[#F7F5F0]"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                id="walkin-guests"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={guestInput}
                onChange={(e) => setGuestInput(e.target.value.replace(/\D/g, '').slice(0, 2))}
                onFocus={(e) => e.target.select()}
                aria-invalid={guestError ? 'true' : undefined}
                aria-describedby={guestError ? 'walkin-guests-error' : undefined}
                className={`block min-h-11 w-full min-w-0 rounded-lg border bg-white px-3 text-center text-base text-[#1F3442] focus:outline-none focus:ring-2 sm:min-h-10 sm:text-sm dark:bg-[#101A20] dark:text-[#F7F5F0] ${
                  guestError
                    ? 'border-rose-400 focus:ring-rose-500/20'
                    : 'border-[#DCD7CF] focus:border-[#1F3442] focus:ring-[#1F3442]/15 dark:border-[#40515A] dark:focus:border-[#B77952]'
                }`}
              />
              <button
                type="button"
                onClick={() => stepGuests(1)}
                disabled={!guestError && parsedGuests >= MAX_GUESTS}
                aria-label="One guest more"
                className="inline-flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#DCD7CF] bg-white text-[#1F3442] hover:bg-[#F7F5F0] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#40515A] dark:bg-[#101A20] dark:text-[#F7F5F0]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {guestError && (
              <p id="walkin-guests-error" className="mt-1 text-xs text-[#DC2626] dark:text-rose-400">
                {guestError}
              </p>
            )}
          </div>
          <div className="space-y-1">
            {/* Invisible label so the button lines up with the input boxes, not with their labels */}
            <span aria-hidden="true" className="hidden text-xs font-semibold sm:invisible sm:block">
              Search
            </span>
            <Button type="submit" className="w-full gap-2 min-h-11 sm:min-h-10" disabled={!canSearch}>
              <Search className="h-4 w-4" aria-hidden="true" /> Find available rooms
            </Button>
          </div>
        </form>
      </Card>

      {!search && (
        <p className="text-sm text-[#38444B] dark:text-[#CDD5D8]">
          Choose the stay dates and number of guests, then press <strong>Find available rooms</strong>.
        </p>
      )}

      {search && (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Step 2: rooms */}
          <Card
            header={
              <span className="flex items-center gap-2">
                <BedDouble className="h-4 w-4 text-[#B77952]" aria-hidden="true" />
                Available rooms · {search.checkIn} → {search.checkOut} ({nights} night{nights === 1 ? '' : 's'})
              </span>
            }
          >
            {availabilityQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : availabilityQuery.isError ? (
              <Alert variant="danger">{apiErrorMessage(availabilityQuery.error)}</Alert>
            ) : availableRooms.length === 0 ? (
              <p className="text-sm text-[#38444B] dark:text-[#CDD5D8]">No rooms are free for these dates.</p>
            ) : (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {availableRooms.map((room) => {
                  const checked = selectedIds.includes(room.id);
                  return (
                    <li key={room.id}>
                      <label
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors ${
                          checked
                            ? 'border-[#B77952] bg-[#B77952]/10'
                            : 'border-[#DCD7CF] hover:border-[#B77952]/60 dark:border-[#40515A]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-[#B77952]"
                          checked={checked}
                          onChange={() => toggleRoom(room.id)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">
                            #{room.roomNumber} · {room.name}
                          </span>
                          <span className="block text-xs text-[#38444B] dark:text-[#CDD5D8]">
                            {room.roomType?.name || 'Room'} · up to {room.maxOccupancy} guests
                            {room.bedConfiguration ? ` · ${room.bedConfiguration}` : ''}
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block font-semibold">{formatInr(room.pricePerNight)}</span>
                          <span className="block text-[11px] text-[#38444B] dark:text-[#CDD5D8]">per night</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            {formErrors.rooms && <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">{formErrors.rooms}</p>}
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Step 3: guest */}
            <Card className="lg:col-span-2 space-y-4" header={<span className="flex items-center gap-2"><Users className="h-4 w-4 text-[#B77952]" aria-hidden="true" /> Guest details</span>}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Full name"
                  value={guest.name}
                  onChange={(e) => setGuest((g) => ({ ...g, name: e.target.value }))}
                  error={formErrors.name}
                  autoComplete="off"
                  required
                />
                <Input
                  label="Mobile number"
                  type="tel"
                  value={guest.phone}
                  onChange={(e) => setGuest((g) => ({ ...g, phone: e.target.value }))}
                  error={formErrors.phone}
                  autoComplete="off"
                  required
                />
              </div>
              <Input
                label="Email (optional)"
                type="email"
                value={guest.email}
                onChange={(e) => setGuest((g) => ({ ...g, email: e.target.value }))}
                error={formErrors.email}
                helperText="With an email the guest gets the confirmation and can later sign up with it to see this booking online."
                autoComplete="off"
              />
              <div className="space-y-1">
                <label htmlFor="walkin-request" className="block text-xs font-semibold">Special request (optional)</label>
                <textarea
                  id="walkin-request"
                  rows={2}
                  maxLength={1000}
                  value={guest.specialRequest}
                  onChange={(e) => setGuest((g) => ({ ...g, specialRequest: e.target.value }))}
                  className="block w-full rounded-lg border border-[#DCD7CF] bg-white px-3.5 py-2.5 text-sm dark:border-[#40515A] dark:bg-[#101A20]"
                />
              </div>
            </Card>

            {/* Step 4: payment + summary */}
            <Card className="space-y-4" header={<span className="flex items-center gap-2"><Banknote className="h-4 w-4 text-[#B77952]" aria-hidden="true" /> Payment</span>}>
              <fieldset className="space-y-2">
                <legend className="sr-only">When is the guest paying?</legend>
                {[
                  { value: 'PAY_NOW', label: 'Paid now', hint: 'Record the payment with the booking', Icon: CheckCircle2 },
                  { value: 'PAY_LATER', label: 'Pay later', hint: 'Must be paid before check-out', Icon: Clock },
                ].map(({ value, label, hint, Icon }) => (
                  <label
                    key={value}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm ${
                      payment.mode === value ? 'border-[#B77952] bg-[#B77952]/10' : 'border-[#DCD7CF] dark:border-[#40515A]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMode"
                      value={value}
                      checked={payment.mode === value}
                      onChange={() => setPayment((p) => ({ ...p, mode: value }))}
                      className="mt-1 accent-[#B77952]"
                    />
                    <span>
                      <span className="flex items-center gap-1 font-semibold"><Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}</span>
                      <span className="block text-xs text-[#38444B] dark:text-[#CDD5D8]">{hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              {payment.mode === 'PAY_NOW' && (
                <>
                  <Select
                    label="Payment method"
                    value={payment.method}
                    options={DESK_PAYMENT_METHODS}
                    onChange={(e) => setPayment((p) => ({ ...p, method: e.target.value }))}
                  />
                  {payment.method !== 'CASH' && (
                    <Input
                      label="Transaction / reference no."
                      value={payment.reference}
                      onChange={(e) => setPayment((p) => ({ ...p, reference: e.target.value }))}
                      error={formErrors.reference}
                      maxLength={100}
                      required
                    />
                  )}
                </>
              )}

              <div className="space-y-1 border-t border-[#DCD7CF] pt-3 text-sm dark:border-[#40515A]">
                <div className="flex justify-between">
                  <span>Rooms</span>
                  <span>{selectedRooms.length}</span>
                </div>
                <div className="flex justify-between">
                  <span>Capacity / guests</span>
                  <span className={capacity < guestCount ? 'font-semibold text-rose-600' : ''}>
                    {capacity} / {guestCount}
                  </span>
                </div>
                <div className="flex justify-between text-base font-bold">
                  <span>Total</span>
                  <span>{formatInr(total)}</span>
                </div>
                {payment.mode === 'PAY_NOW' && total > 0 && (
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                    Collect {formatInr(total)} by {DESK_PAYMENT_METHODS.find((m) => m.value === payment.method)?.label.toLowerCase()} before confirming.
                  </p>
                )}
              </div>

              {createMutation.isError && <Alert variant="danger">{apiErrorMessage(createMutation.error)}</Alert>}

              <Button type="submit" className="w-full" isLoading={createMutation.isPending} disabled={selectedRooms.length === 0}>
                Confirm booking
              </Button>
            </Card>
          </div>
        </form>
      )}
    </div>
  );
}

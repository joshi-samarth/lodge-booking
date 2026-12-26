import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble,
  CreditCard,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Lock,
  LogIn,
  Phone,
  ArrowLeft,
  RefreshCw,
  Pencil,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBooking } from '../../hooks/useBooking.js';
import { bookingApi } from '../../api/booking.api.js';
import { paymentApi } from '../../api/payment.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { userApi } from '../../api/user.api.js';
import { availabilityApi } from '../../api/availability.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatClockTime } from '../../utils/formatDateTime.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import { loadRazorpayScript } from '../../utils/loadRazorpayScript.js';
import { calculateNights, getTodayDateString, getNextDayString } from '../../utils/dateValidation.js';
import {
  summarizeCapacity,
  formatGuests,
  formatStayDate,
  estimateTotal,
  validateGuestDetails,
  saveCheckoutDraft,
  loadCheckoutDraft,
  clearCheckoutDraft,
  saveActiveHold,
  loadActiveHold,
  clearActiveHold,
  isHoldLive,
  holdMatchesSelection,
} from '../../utils/bookingFlow.js';
import Alert from '../../components/ui/Alert.jsx';
import Input from '../../components/ui/Input.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import HoldCountdown from '../../components/booking/HoldCountdown.jsx';
import BookingStepper from '../../components/booking/BookingStepper.jsx';
import { useStickyBar } from '../../hooks/useStickyBar.js';

const COUNTRY_CODES = [
  { code: '+91', label: '+91 India' },
  { code: '+1', label: '+1 USA/Canada' },
  { code: '+44', label: '+44 UK' },
  { code: '+61', label: '+61 Australia' },
  { code: '+971', label: '+971 UAE' },
  { code: '+65', label: '+65 Singapore' },
  { code: '+49', label: '+49 Germany' },
  { code: '+33', label: '+33 France' },
  { code: '+81', label: '+81 Japan' },
];

const primaryBtn =
  'inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50';
const outlineBtn =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';

function newIdempotencyKey() {
  return `idemp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function splitPhone(raw) {
  const phone = String(raw || '');
  if (!phone) return { countryCode: '+91', number: '' };
  const match = [...COUNTRY_CODES]
    .sort((a, b) => b.code.length - a.code.length)
    .find((c) => phone.startsWith(c.code));
  if (match) return { countryCode: match.code, number: phone.slice(match.code.length).replace(/\D/g, '') };
  return { countryCode: '+91', number: phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '') };
}

/* ------------------------------ Summary ------------------------------ */

function PriceSummary({ rooms, hold, checkIn, checkOut, nights, adults, children, total, collapsibleOnMobile }) {
  const [open, setOpen] = useState(false);

  const lines = hold
    ? (hold.rooms || []).map((r) => ({
        id: r.id,
        name: r.name,
        roomNumber: r.roomNumber,
        nightly: Number(r.pricePerNight ?? r.pricePerNightSnapshot) || 0,
      }))
    : rooms.map((r) => ({
        id: r.id,
        name: r.name,
        roomNumber: r.roomNumber,
        nightly: Number(r.pricePerNight) || 0,
      }));

  const subtotal = hold ? Number(hold.subtotal) : estimateTotal(rooms, nights);
  const extras = hold ? Math.max(0, Number(hold.totalAmount) - Number(hold.subtotal)) : 0;

  const body = (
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

      <ul className="divide-y divide-border border-y border-border">
        {lines.map((l) => (
          <li key={l.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{l.name}</p>
              <p className="text-xs text-foreground-secondary">
                Room {l.roomNumber} · {formatCurrency(l.nightly)} x {nights} {nights === 1 ? 'night' : 'nights'}
              </p>
            </div>
            <span className="text-sm font-semibold text-foreground">{formatCurrency(l.nightly * nights)}</span>
          </li>
        ))}
      </ul>

      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between text-foreground-secondary">
          <dt>Room charges</dt>
          <dd>{formatCurrency(subtotal)}</dd>
        </div>
        {extras > 0 && (
          <div className="flex justify-between text-foreground-secondary">
            <dt>Taxes and fees</dt>
            <dd>{formatCurrency(extras)}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-border pt-2">
          <dt className="font-semibold text-foreground">{hold ? 'Total to pay' : 'Estimated total'}</dt>
          <dd className="text-xl font-bold text-foreground">{formatCurrency(total)}</dd>
        </div>
      </dl>
      {!hold && (
        <p className="text-xs text-foreground-secondary">
          The final amount is confirmed by the lodge when your rooms are held.
        </p>
      )}
    </div>
  );

  return (
    <section className="rounded-xl border border-border bg-surface" aria-label="Booking summary">
      {collapsibleOnMobile && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent lg:hidden"
        >
          <span>
            <span className="block text-xs text-foreground-secondary">
              {lines.length} {lines.length === 1 ? 'room' : 'rooms'} · {nights} {nights === 1 ? 'night' : 'nights'}
            </span>
            <span className="block text-base font-bold text-foreground">{formatCurrency(total)}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
            {open ? 'Hide' : 'Price breakdown'}
            {open ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
          </span>
        </button>
      )}
      <div className={`p-4 sm:p-5 ${collapsibleOnMobile ? (open ? 'border-t border-border lg:border-t-0' : 'hidden lg:block') : ''}`}>
        <h2 className="mb-4 hidden text-base font-bold text-foreground lg:block">Your stay</h2>
        {body}
      </div>
    </section>
  );
}

/* ------------------------------ Page ------------------------------ */

export default function CheckoutPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isInitializing } = useAuth();
  const { selectedRooms, searchCriteria, clearRoomSelection, removeRoomSelection } = useBooking();

  // Guest detail fields. `undefined` means "untouched": the profile value is used.
  const [form, setForm] = useState(() => {
    const draft = loadCheckoutDraft() || {};
    return {
      contactName: draft.contactName || undefined,
      contactEmail: draft.contactEmail || undefined,
      countryCode: draft.countryCode || undefined,
      contactPhone: draft.contactPhone || undefined,
      specialRequest: draft.specialRequest ?? '',
    };
  });
  const [acceptedVersion, setAcceptedVersion] = useState(null);
  const [editingGuest, setEditingGuest] = useState(false);
  const [savePhone, setSavePhone] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [termsError, setTermsError] = useState('');

  // 'REVIEW' | 'CREATING_HOLD' | 'PAYMENT' | 'VERIFYING' | 'LATE_PAYMENT' | 'EXPIRED'
  const [phase, setPhase] = useState('REVIEW');
  const [hold, setHold] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  // Bumped on every new failure so the error banner is scrolled into view even when the text repeats
  const [errorNonce, setErrorNonce] = useState(0);
  const errorRef = useRef(null);
  const reportError = useCallback((message) => {
    setErrorMessage(message);
    setErrorNonce((n) => n + 1);
  }, []);
  const [infoMessage, setInfoMessage] = useState('');
  const [isOpeningGateway, setIsOpeningGateway] = useState(false);
  const [showSignInGate, setShowSignInGate] = useState(false);
  const [restoring, setRestoring] = useState(() => Boolean(loadActiveHold()));

  // Shown when rooms were taken by someone else and automatically dropped from the selection
  const [releasedNotice, setReleasedNotice] = useState('');
  // The pay button sits where "Continue to payment" was. Ignore taps for a moment after the step changes so a
  // second tap on a slow connection cannot land on "Pay" and open the gateway by accident.
  const [payArmed, setPayArmed] = useState(true);
  const payArmTimerRef = useRef(null);
  const pushedPaymentEntryRef = useRef(false);
  const idempotencyKeyRef = useRef(null);
  const verifyingRef = useRef(false);

  const checkIn = searchCriteria.checkIn || getTodayDateString();
  const checkOut = searchCriteria.checkOut || getNextDayString(checkIn);
  const adults = Number(searchCriteria.adults) || 2;
  const children = Number(searchCriteria.children) || 0;
  const nights = useMemo(() => Math.max(1, calculateNights(checkIn, checkOut)), [checkIn, checkOut]);

  const { data: profileData } = useQuery({
    queryKey: ['user-profile-checkout'],
    queryFn: () => userApi.getProfile(),
    enabled: Boolean(isAuthenticated),
    staleTime: 60 * 1000,
  });
  const profile = profileData?.data?.user || user;
  const profilePhone = useMemo(() => splitPhone(profile?.phone), [profile?.phone]);

  const values = {
    contactName: form.contactName ?? profile?.name ?? '',
    contactEmail: form.contactEmail ?? profile?.email ?? '',
    countryCode: form.countryCode ?? profilePhone.countryCode,
    contactPhone: form.contactPhone ?? profilePhone.number,
    specialRequest: form.specialRequest ?? '',
  };

  // With complete details on the account, show a one-line summary instead of a form to re-fill
  const guestErrors = validateGuestDetails(values);
  const showGuestSummary = isAuthenticated && !editingGuest && Object.keys(guestErrors).length === 0;

  // Persist guest details while the tab is open so refreshing or signing in does not lose them
  useEffect(() => {
    saveCheckoutDraft(form);
  }, [form]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    const errorKey = { contactName: 'name', contactEmail: 'email', contactPhone: 'phone', countryCode: 'phone' }[key];
    if (errorKey) setFieldErrors((prev) => (prev[errorKey] ? { ...prev, [errorKey]: undefined } : prev));
  };

  const selectedLodgeId = selectedRooms[0]?.lodgeId;
  const lodgeQuery = useQuery({
    queryKey: ['checkout-lodge', selectedLodgeId],
    queryFn: async () => {
      const lodges = (await lodgeApi.getAllLodges())?.data || [];
      const property = selectedLodgeId ? lodges.find(item => item.id === selectedLodgeId) : lodges[0];
      if (!property) throw new Error('Lodge details unavailable');
      return property;
    },
    enabled: selectedRooms.length > 0 && !hold,
  });

  const lodge = lodgeQuery.data;
  const rulesQuery = useQuery({
    queryKey: ['public-cancellation-rules', lodge?.id],
    queryFn: async () => {
      const result = await cancellationRuleApi.getCancellationRules(lodge.id);
      if (!Array.isArray(result?.data)) throw new Error('Invalid cancellation policy');
      return result;
    },
    enabled: Boolean(lodge?.id),
  });
  const cancellationData = rulesQuery.data;
  const cancellationRules = useMemo(
    () => [...(cancellationData?.data || [])].sort((a, b) => b.minHoursBeforeCheckIn - a.minHoursBeforeCheckIn),
    [cancellationData?.data]
  );

  const policyReady = lodgeQuery.isSuccess && rulesQuery.isSuccess && !rulesQuery.isFetching && !lodgeQuery.isFetching;
  const acceptedPolicy = {
    lodgeId: lodge?.id,
    checkInTime: lodge?.checkInTime || '14:00',
    rules: cancellationRules.map(rule => ({
      minHoursBeforeCheckIn: Number(rule.minHoursBeforeCheckIn),
      refundPercentage: Number(rule.refundPercentage),
    })),
  };
  const policyVersion = JSON.stringify(acceptedPolicy);
  const termsAccepted = policyReady && acceptedVersion === policyVersion;

  const selectionRef = useRef({ roomIds: [], names: [], checkIn, checkOut });
  useEffect(() => {
    selectionRef.current = {
      roomIds: selectedRooms.map((r) => r.id),
      names: selectedRooms.map((r) => ({ id: r.id, name: r.name })),
      checkIn,
      checkOut,
    };
  }, [selectedRooms, checkIn, checkOut]);

  // Recover an active hold after refresh. The backend is the source of truth: the hold is
  // only trusted if it is still PENDING and unexpired when fetched.
  useEffect(() => {
    const holdId = loadActiveHold();
    if (!holdId || !isAuthenticated) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await bookingApi.getBookingDetails(holdId);
        const booking = res?.data;
        if (cancelled) return;
        if (booking?.status === 'CONFIRMED') {
          clearActiveHold();
          navigate(`/booking-confirmation/${booking.id}`, { replace: true });
          return;
        }
        // Only resume a hold that belongs to the rooms and dates selected now (a refresh keeps the selection).
        // A leftover hold from an earlier attempt must not skip the details step of a new booking.
        const sel = selectionRef.current;
        if (isHoldLive(booking) && holdMatchesSelection(booking, sel.roomIds, sel.checkIn, sel.checkOut)) {
          setHold({ ...booking, rooms: booking.rooms || booking.bookingRooms || [] });
          setPhase('PAYMENT');
        } else {
          clearActiveHold();
        }
      } catch {
        clearActiveHold();
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, navigate]);

  // Re-check that the chosen rooms are still offered for these dates (only before a hold exists)
  const revalidate = useQuery({
    queryKey: ['checkout-availability', lodge?.id, checkIn, checkOut, selectedRooms.map((r) => r.id).join(',')],
    queryFn: () => availabilityApi.getAvailability({ lodgeId: lodge.id, checkIn, checkOut, roomIds: selectedRooms.map(room => room.id).join(','), limit: 15 }),
    enabled: Boolean(lodge?.id && selectedRooms.length > 0 && !hold && phase === 'REVIEW'),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const liveRooms = useMemo(
    () => new Map((revalidate.data?.data?.rooms || []).map((r) => [r.id, r])),
    [revalidate.data]
  );
  const revalidated = revalidate.isSuccess && Array.isArray(revalidate.data?.data?.rooms) && !revalidate.isFetching;
  const unavailable = revalidated ? selectedRooms.filter((r) => !liveRooms.has(r.id)) : [];
  const freshRooms = selectedRooms.map((r) => (liveRooms.has(r.id) ? { ...r, ...liveRooms.get(r.id) } : r));

  // Rooms that someone else now holds are released from this guest's selection automatically, so the guest can
  // pick other rooms instead of being stuck with a room that can never be booked.
  const unavailableKey = unavailable.map((r) => r.id).join(',');
  useEffect(() => {
    if (!unavailableKey) return;
    const ids = unavailableKey.split(',');
    const names = selectionRef.current.names.filter((n) => ids.includes(n.id)).map((n) => n.name);
    ids.forEach((id) => removeRoomSelection(id));
    setReleasedNotice(
      `${names.join(', ') || 'A room you selected'} can no longer be booked for these dates (it may have just been reserved by another guest) and was removed from your selection. Please choose another room.`
    );
  }, [unavailableKey, removeRoomSelection]);

  const capacity = summarizeCapacity(freshRooms, adults, children);
  const estimated = estimateTotal(freshRooms, nights);
  const authoritativeTotal = hold ? Number(hold.totalAmount) : estimated;

  // Razorpay order for the active hold. The backend creates or returns the same order.
  const paymentOrderQuery = useQuery({
    queryKey: ['payment-order', hold?.id],
    queryFn: async () => (await paymentApi.createPaymentOrder(hold.id)).data,
    enabled: Boolean(hold && phase === 'PAYMENT'),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const paymentOrder = paymentOrderQuery.data || null;
  const paymentOrderError = paymentOrderQuery.error
    ? paymentOrderQuery.error?.response?.data?.message ||
      paymentOrderQuery.error.message ||
      'Could not start the payment. Please try again.'
    : '';

  // Bring a new booking/payment failure into view and announce it. Runs only when a failure is reported
  // (not on every render), and honours reduced-motion. scroll-margin on the banner clears the sticky header.
  const orderErrorStamp = paymentOrderQuery.errorUpdatedAt;
  useEffect(() => {
    if (!errorNonce && !orderErrorStamp) return undefined;
    const frame = requestAnimationFrame(() => {
      const el = errorRef.current;
      if (!el) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [errorNonce, orderErrorStamp]);

  // The "room no longer available" screen replaces the whole page: make sure its message is in view
  const emptyStateRef = useRef(null);
  const noRoomsLeft = selectedRooms.length === 0 && !hold;
  useEffect(() => {
    if (!releasedNotice || !noRoomsLeft) return undefined;
    const frame = requestAnimationFrame(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      emptyStateRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [releasedNotice, noRoomsLeft]);

  const handleExpire = useCallback(() => {
    if (verifyingRef.current) return;
    clearActiveHold();
    queryClient.invalidateQueries({ queryKey: ['public-availability'] });
    setPhase('EXPIRED');
  }, [queryClient]);

  /* ---------------------- Stage 2 -> Stage 3: create hold ---------------------- */

  const armPayButton = useCallback(() => {
    setPayArmed(false);
    clearTimeout(payArmTimerRef.current);
    payArmTimerRef.current = setTimeout(() => setPayArmed(true), 1500);
  }, []);
  useEffect(() => () => clearTimeout(payArmTimerRef.current), []);

  // Browser Back from the payment step returns to the details step instead of leaving checkout
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    if (phase !== 'PAYMENT' || pushedPaymentEntryRef.current) return;
    window.history.pushState({ ...(window.history.state || {}), checkoutStep: 'payment' }, '');
    pushedPaymentEntryRef.current = true;
  }, [phase]);
  useEffect(() => {
    const onPop = () => {
      if (!pushedPaymentEntryRef.current) return;
      pushedPaymentEntryRef.current = false;
      if (phaseRef.current === 'PAYMENT') setPhase('REVIEW');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const backToDetails = () => {
    if (pushedPaymentEntryRef.current) window.history.back();
    else setPhase('REVIEW');
  };

  const handleContinueToPayment = async () => {
    const errors = validateGuestDetails(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      document.getElementById('guest-details')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (!policyReady || !revalidated) return;
    if (!termsAccepted) {
      setTermsError('Please confirm that you have read the cancellation policy.');
      // The error is mid-page while the button is pinned to the bottom: bring it into view
      const policy = document.getElementById('policy-section');
      policy?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('terms-checkbox')?.focus({ preventScroll: true });
      return;
    }
    setTermsError('');
    setErrorMessage('');

    // Coming back from the payment step: the rooms are still held, so resume payment instead of holding again
    if (hold && isHoldLive(hold)) {
      armPayButton();
      setPhase('PAYMENT');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!isAuthenticated) {
      setShowSignInGate(true);
      // The gate renders on the next frame; scroll to it so the user sees why nothing happened
      requestAnimationFrame(() =>
        document.getElementById('signin-gate-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      );
      return;
    }

    setPhase('CREATING_HOLD');
    if (!idempotencyKeyRef.current) idempotencyKeyRef.current = newIdempotencyKey();
    try {
      const digits = values.contactPhone.replace(/\D/g, '');
      const combinedPhone = `${values.countryCode}${digits}`;

      if (savePhone && !profile?.phone) {
        try {
          await userApi.updateProfile({ phone: combinedPhone });
        } catch {
          // A profile save problem must never block the booking
        }
      }

      const res = await bookingApi.createBooking(
        {
          checkIn,
          checkOut,
          roomIds: selectedRooms.map((r) => r.id),
          acceptedPolicy,
          guestCount: adults + children,
          contactName: values.contactName.trim(),
          contactPhone: combinedPhone,
          contactEmail: values.contactEmail.trim(),
          specialRequest: values.specialRequest.trim() || undefined,
        },
        idempotencyKeyRef.current
      );
      const booking = res.data;
      saveActiveHold(booking.id);
      setHold(booking);
      armPayButton();
      setPhase('PAYMENT');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      reportError(
        err?.response?.data?.message || err.message || 'We could not hold these rooms. Please try again.'
      );
      if (err?.response?.status === 409) {
        setAcceptedVersion(null);
        lodgeQuery.refetch();
        rulesQuery.refetch();
      }
      // A new key lets the guest retry after fixing the cause (e.g. choosing other rooms)
      idempotencyKeyRef.current = newIdempotencyKey();
      setPhase('REVIEW');
      queryClient.invalidateQueries({ queryKey: ['checkout-availability'] });
    }
  };

  /* ---------------------- Payment ---------------------- */

  const finishConfirmed = (bookingId) => {
    clearRoomSelection();
    clearActiveHold();
    clearCheckoutDraft();
    navigate(`/booking-confirmation/${bookingId}`, { replace: true });
  };

  const handleVerify = async (response) => {
    verifyingRef.current = true;
    setPhase('VERIFYING');
    setErrorMessage('');
    try {
      const res = await paymentApi.verifyPayment({
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature,
      });
      if (res?.data?.bookingStatus === 'CONFIRMED') {
        finishConfirmed(hold.id);
      } else if (res?.data?.paymentStatus === 'SUCCESS') {
        clearActiveHold();
        setPhase('LATE_PAYMENT');
      } else {
        reportError('Your payment was received but the booking is not confirmed yet. Check My bookings shortly.');
        setPhase('PAYMENT');
      }
    } catch (err) {
      reportError(
        err?.response?.data?.message ||
          'We could not confirm your payment. If money was deducted, it will show in My bookings or be refunded automatically.'
      );
      setPhase('PAYMENT');
    } finally {
      verifyingRef.current = false;
    }
  };

  const handlePay = async () => {
    if (!hold || !payArmed) return;
    setErrorMessage('');
    setInfoMessage('');
    setIsOpeningGateway(true);
    try {
      const order = paymentOrder || (await paymentOrderQuery.refetch()).data;
      if (!order) {
        reportError('Could not start the payment. Please try again.');
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || typeof window.Razorpay === 'undefined') {
        reportError('The payment window could not be loaded. Check your connection and try again.');
        return;
      }

      const phoneDigits = values.contactPhone.replace(/\D/g, '');
      const instance = new window.Razorpay({
        key: order.razorpayKeyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: lodge?.name || 'Lodge booking',
        description: `Booking ${order.bookingNumber || hold.bookingNumber}`,
        order_id: order.razorpayOrderId,
        prefill: {
          name: values.contactName || user?.name || '',
          email: values.contactEmail || user?.email || '',
          contact: phoneDigits ? `${values.countryCode}${phoneDigits}` : '',
        },
        theme: { color: '#1F3442' },
        handler: handleVerify,
        modal: {
          ondismiss: () => {
            setIsOpeningGateway(false);
            setInfoMessage('The payment window was closed. Your rooms are still held, so you can pay when ready.');
          },
        },
      });
      instance.on('payment.failed', async (failure) => {
        const reason = failure.error?.description || 'The payment did not go through.';
        reportError(`${reason} Your rooms are still held until the timer ends, so you can try again.`);
        setIsOpeningGateway(false);
        try {
          await paymentApi.recordPaymentFailure({
            razorpay_order_id: failure.error?.metadata?.order_id || order.razorpayOrderId,
            error_description: reason,
          });
        } catch {
          // Reporting a failure is best effort
        }
      });
      instance.open();
    } catch (err) {
      reportError(err?.message || 'Unable to open the payment window.');
    } finally {
      setIsOpeningGateway(false);
    }
  };

  /* ---------------------- Render guards ---------------------- */

  // The fixed bottom bar is shown for review and payment (not for empty/loading states)
  const barVisible =
    !((restoring && isAuthenticated) || isInitializing) &&
    (selectedRooms.length > 0 || Boolean(hold)) &&
    (phase === 'REVIEW' || phase === 'CREATING_HOLD' || phase === 'PAYMENT');
  useStickyBar(barVisible);

  if ((restoring && isAuthenticated) || isInitializing) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center" role="status">
        <RefreshCw className="mx-auto h-6 w-6 animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" />
        <p className="mt-3 text-sm text-foreground-secondary">Loading your booking...</p>
      </div>
    );
  }

  if (selectedRooms.length === 0 && !hold) {
    return (
      <div ref={emptyStateRef} className="mx-auto max-w-3xl scroll-mt-24 px-4 py-16">
        <EmptyState
          icon={<BedDouble className="h-6 w-6" />}
          title={phase === 'EXPIRED' ? 'Your room hold expired' : releasedNotice ? 'Room no longer available' : 'No rooms selected'}
          description={
            phase === 'EXPIRED'
              ? 'The rooms have been released. Search again to check availability.'
              : releasedNotice || 'Choose your dates and one or more rooms to start a booking.'
          }
          actionLabel="Choose rooms"
          actionTo="/rooms"
        />
      </div>
    );
  }

  const onPayment = phase === 'PAYMENT' || phase === 'VERIFYING' || phase === 'LATE_PAYMENT' || phase === 'EXPIRED';
  const holdRooms = hold?.rooms || [];
  const summaryRooms = hold ? holdRooms : freshRooms;

  const summary = (
    <PriceSummary
      rooms={summaryRooms}
      hold={hold}
      checkIn={hold?.checkIn || checkIn}
      checkOut={hold?.checkOut || checkOut}
      nights={hold?.nights || nights}
      adults={adults}
      children={children}
      total={authoritativeTotal}
      collapsibleOnMobile
    />
  );

  const reviewBlocked =
    phase === 'CREATING_HOLD' || unavailable.length > 0 || capacity.shortBy > 0 || !revalidated || !policyReady;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:pb-10">
      <div className="mb-6 space-y-4">
        {phase === 'PAYMENT' ? (
          <button
            type="button"
            onClick={backToDetails}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-sm font-semibold text-foreground-secondary hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to details
          </button>
        ) : (
          <Link
            to="/rooms"
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-foreground-secondary hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {onPayment ? 'Back to rooms' : 'Change rooms'}
          </Link>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {onPayment ? 'Payment' : 'Your details and review'}
          </h1>
          <BookingStepper
            current={onPayment ? 'payment' : 'review'}
            onNavigate={(id) => id === 'select' && navigate('/rooms')}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8">
        {/* Summary first on small screens (collapsed), sticky column on desktop */}
        <div className="lg:order-2 lg:sticky lg:top-24">{summary}</div>

        <div className="min-w-0 space-y-6 lg:order-1">
          {(errorMessage || paymentOrderError) && (
            <div ref={errorRef} tabIndex={-1} className="scroll-mt-24 rounded-xl focus:outline-none">
              <Alert type="error" autoScroll={false} message={errorMessage || paymentOrderError} onClose={() => setErrorMessage('')} />
            </div>
          )}
          {infoMessage && <Alert type="info" message={infoMessage} onClose={() => setInfoMessage('')} />}

          {phase === 'LATE_PAYMENT' && (
            <Alert
              type="warning"
              title="Payment received after the hold ended"
              message="Your payment arrived after the rooms were released, so the booking could not be confirmed. A full refund has been started to your original payment method."
              action={
                <Link to="/my-bookings" className="text-xs font-bold underline underline-offset-2">
                  View my bookings
                </Link>
              }
            />
          )}

          {/* ---------------- Stage 2: details and review ---------------- */}
          {!onPayment && (
            <fieldset disabled={Boolean(hold)} className="m-0 min-w-0 space-y-6 border-0 p-0">
              {hold && (
                <div className="space-y-3">
                  <Alert
                    type="info"
                    message="Your rooms are still held. Guest details are locked for this hold; continue to payment when you are ready."
                  />
                  <HoldCountdown expiresAt={hold.expiresAt} onExpire={handleExpire} />
                </div>
              )}
              {releasedNotice && (
                <Alert
                  type="warning"
                  title="Selection updated"
                  message={releasedNotice}
                  onClose={() => setReleasedNotice('')}
                  action={
                    <Link to="/rooms" className="text-xs font-bold underline underline-offset-2">
                      Choose rooms
                    </Link>
                  }
                />
              )}
              {capacity.shortBy > 0 && unavailable.length === 0 && (
                <Alert
                  type="warning"
                  message={`Your party of ${capacity.totalGuests} needs more room capacity (selected rooms hold ${capacity.capacity}).`}
                  action={
                    <Link to="/rooms" className="text-xs font-bold underline underline-offset-2">
                      Add another room
                    </Link>
                  }
                />
              )}

              <section id="guest-details" className="scroll-mt-24 rounded-xl border border-border bg-surface p-5 sm:p-6">
                <h2 className="text-lg font-bold text-foreground">Primary guest</h2>
                {showGuestSummary ? (
                  <div className="mt-3 flex flex-wrap items-start justify-between gap-3 rounded-lg bg-surface-secondary p-4">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-foreground">{values.contactName}</p>
                      <p className="break-all text-foreground-secondary">{values.contactEmail}</p>
                      <p className="text-foreground-secondary">
                        {values.countryCode} {values.contactPhone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingGuest(true)}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-foreground hover:bg-background focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Change
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-foreground-secondary">
                    {isAuthenticated
                      ? 'Add or correct anything that is different for this stay.'
                      : 'We will use these details for your confirmation. You can sign in before payment.'}
                  </p>
                )}

                {!showGuestSummary && (<>
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Full name"
                    autoComplete="name"
                    value={values.contactName}
                    onChange={(e) => setField('contactName', e.target.value)}
                    error={fieldErrors.name}
                  />
                  <Input
                    label="Email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={values.contactEmail}
                    onChange={(e) => setField('contactEmail', e.target.value)}
                    error={fieldErrors.email}
                  />
                </div>

                <fieldset className="mt-4">
                  <legend className="mb-1 block text-xs font-semibold text-foreground">Mobile number</legend>
                  <div className="grid grid-cols-[120px_1fr] gap-2 sm:grid-cols-[160px_1fr]">
                    <select
                      aria-label="Country code"
                      value={values.countryCode}
                      onChange={(e) => setField('countryCode', e.target.value)}
                      className="min-h-11 w-full cursor-pointer rounded-lg border border-border bg-input px-3 text-base text-input-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-10 sm:text-sm"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-secondary" aria-hidden="true" />
                      <input
                        aria-label="Mobile number"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        value={values.contactPhone}
                        onChange={(e) =>
                          setField(
                            'contactPhone',
                            e.target.value.replace(/\D/g, '').slice(0, values.countryCode === '+91' ? 10 : 14)
                          )
                        }
                        aria-invalid={fieldErrors.phone ? 'true' : undefined}
                        aria-describedby={fieldErrors.phone ? 'phone-error' : undefined}
                        placeholder={values.countryCode === '+91' ? '10-digit number' : 'Mobile number'}
                        className={`min-h-11 w-full rounded-lg border bg-input pl-9 pr-3 text-base text-input-foreground placeholder:text-foreground-secondary/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-10 sm:text-sm ${
                          fieldErrors.phone ? 'border-destructive' : 'border-border'
                        }`}
                      />
                    </div>
                  </div>
                  {fieldErrors.phone && (
                    <p id="phone-error" role="alert" className="mt-1 text-xs text-destructive">
                      {fieldErrors.phone}
                    </p>
                  )}
                  {isAuthenticated && !profile?.phone && (
                    <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={savePhone}
                        onChange={(e) => setSavePhone(e.target.checked)}
                        className="h-4 w-4 accent-[#B77952]"
                      />
                      Save this number to my account
                    </label>
                  )}
                </fieldset>
                </>)}

                <div className="mt-4">
                  <Textarea
                    label="Special requests (optional)"
                    value={values.specialRequest}
                    onChange={(e) => setField('specialRequest', e.target.value)}
                    placeholder="Late arrival, floor preference, anything we should know"
                    maxLength={500}
                  />
                </div>
              </section>

              <section
                id="policy-section"
                className={`scroll-mt-24 rounded-xl border bg-surface p-5 transition-colors sm:p-6 ${
                  termsError ? 'border-destructive' : 'border-border'
                }`}
                aria-labelledby="policy-heading"
              >
                <h2 id="policy-heading" className="flex items-center gap-2 text-lg font-bold text-foreground">
                  <ShieldCheck className="h-5 w-5 text-accent" aria-hidden="true" /> Cancellation policy
                </h2>
                {lodgeQuery.isError || rulesQuery.isError ? (
                  <p role="alert" className="mt-3 text-sm">
                    Could not load the cancellation policy.{' '}
                    <button type="button" className="underline" onClick={() => lodgeQuery.isError ? lodgeQuery.refetch() : rulesQuery.refetch()}>Try again</button>
                  </p>
                ) : !policyReady ? (
                  <p role="status">Loading cancellation policy…</p>
                ) : cancellationRules.length > 0 ? (
                  <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
                    {cancellationRules.map((rule) => (
                      <li key={rule.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span className="text-foreground">{formatHoursDuration(rule.minHoursBeforeCheckIn)}</span>
                        <span className="shrink-0 font-bold text-foreground">
                          {rule.refundPercentage === 0 ? 'No refund' : `${rule.refundPercentage}% refund`}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-foreground-secondary">
                    No refund tiers are configured. Bookings are non-refundable unless the lodge agrees otherwise.
                  </p>
                )}
                <p className="mt-3 text-xs text-foreground-secondary">
                  Refund windows are counted back from check-in
                  {lodge?.checkInTime ? ` at ${formatClockTime(lodge.checkInTime)}` : ''} on {formatStayDate(checkIn)}.
                </p>

                <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 text-sm text-foreground">
                  <input
                    id="terms-checkbox"
                    type="checkbox"
                    disabled={!policyReady}
                    checked={termsAccepted}
                    onChange={(e) => {
                      setAcceptedVersion(e.target.checked ? policyVersion : null);
                      if (e.target.checked) setTermsError('');
                    }}
                    aria-describedby={termsError ? 'terms-error' : undefined}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#B77952]"
                  />
                  <span>I have read the cancellation policy and agree to it.</span>
                </label>
                {revalidate.isError && (
                  <p role="alert" className="mt-2 text-sm">
                    Could not verify availability. Your room selection is saved.{' '}
                    <button type="button" className="underline" onClick={() => revalidate.refetch()}>Try again</button>
                  </p>
                )}
                {termsError && (
                  <p id="terms-error" role="alert" className="mt-1 text-xs text-destructive">
                    {termsError}
                  </p>
                )}
              </section>

              {showSignInGate && !isAuthenticated && (
                <section
                  id="signin-gate-section"
                  className="scroll-mt-24 rounded-xl border border-accent bg-surface p-5 sm:p-6"
                  aria-labelledby="signin-gate"
                  role="region"
                >
                  <h2 id="signin-gate" className="flex items-center gap-2 text-lg font-bold text-foreground">
                    <Lock className="h-5 w-5 text-accent" aria-hidden="true" /> Sign in to hold your rooms
                  </h2>
                  <p className="mt-1 text-sm text-foreground-secondary">
                    Your rooms and details are saved. After signing in you will return here to pay.
                  </p>
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <Link
                      to="/login"
                      state={{ from: '/checkout', message: 'Sign in to finish your booking. Your selected rooms are saved.' }}
                      className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <LogIn className="h-4 w-4" aria-hidden="true" /> Sign in
                    </Link>
                    <Link to="/register" state={{ from: '/checkout' }} className={outlineBtn}>
                      Create an account
                    </Link>
                  </div>
                </section>
              )}
            </fieldset>
          )}

          {/* ---------------- Stage 3: payment ---------------- */}
          {onPayment && hold && (
            <section className="space-y-5 rounded-xl border border-border bg-surface p-5 sm:p-6" aria-labelledby="pay-heading">
              <div>
                <h2 id="pay-heading" className="text-lg font-bold text-foreground">
                  Complete payment
                </h2>
                <p className="mt-1 text-sm text-foreground-secondary">
                  Booking reference {hold.bookingNumber}. Your rooms are held while you pay.
                </p>
              </div>

              {phase !== 'LATE_PAYMENT' && (
                <HoldCountdown
                  expiresAt={hold.expiresAt}
                  isVerifying={phase === 'VERIFYING'}
                  onExpire={handleExpire}
                  onCheckAvailabilityAgain={() => {
                    clearRoomSelection();
                    clearActiveHold();
                    navigate('/rooms');
                  }}
                />
              )}

              {phase === 'VERIFYING' ? (
                <div className="rounded-lg bg-surface-secondary p-6 text-center" role="status">
                  <RefreshCw className="mx-auto h-6 w-6 animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-foreground">Confirming your payment</p>
                  <p className="text-xs text-foreground-secondary">Please keep this page open.</p>
                </div>
              ) : phase === 'PAYMENT' ? (
                <div className="hidden lg:block">
                  <button type="button" onClick={handlePay} disabled={isOpeningGateway || !paymentOrder || !payArmed} className={primaryBtn}>
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    {isOpeningGateway ? 'Opening payment...' : !payArmed ? 'Preparing payment...' : `Pay ${formatCurrency(authoritativeTotal)}`}
                  </button>
                  <p className="mt-3 text-center text-xs text-foreground-secondary">
                    You will pay securely through Razorpay. The booking is confirmed only after the lodge receives your payment.
                  </p>
                </div>
              ) : null}

              {phase === 'EXPIRED' && (
                <Link to="/rooms" className={primaryBtn} onClick={() => clearRoomSelection()}>
                  Search availability again
                </Link>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Sticky action bar (mobile) / inline action (desktop review) */}
      {!onPayment && (
        <>
          <div className="mt-6 hidden lg:block lg:max-w-[calc(100%-392px)]">
            <button type="button" onClick={handleContinueToPayment} disabled={reviewBlocked} className={primaryBtn}>
              {phase === 'CREATING_HOLD' ? 'Holding your rooms...' : 'Continue to payment'}
            </button>
          </div>
          <div
            className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] lg:hidden"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            <button type="button" onClick={handleContinueToPayment} disabled={reviewBlocked} className={primaryBtn}>
              {phase === 'CREATING_HOLD'
                ? 'Holding your rooms...'
                : `Continue to payment · ${formatCurrency(authoritativeTotal)}`}
            </button>
          </div>
        </>
      )}

      {phase === 'PAYMENT' && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] lg:hidden"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button type="button" onClick={handlePay} disabled={isOpeningGateway || !paymentOrder || !payArmed} className={primaryBtn}>
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            {isOpeningGateway ? 'Opening payment...' : !payArmed ? 'Preparing payment...' : `Pay ${formatCurrency(authoritativeTotal)}`}
          </button>
        </div>
      )}
    </div>
  );
}

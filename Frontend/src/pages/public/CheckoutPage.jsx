import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../hooks/useAuth.js';
import { useBooking } from '../../hooks/useBooking.js';
import { bookingApi } from '../../api/booking.api.js';
import { paymentApi } from '../../api/payment.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { userApi } from '../../api/user.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import { loadRazorpayScript } from '../../utils/loadRazorpayScript.js';
import { calculateNights, getTodayDateString, getNextDayString } from '../../utils/dateValidation.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Input from '../../components/ui/Input.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import Checkbox from '../../components/ui/Checkbox.jsx';
import Alert from '../../components/ui/Alert.jsx';

import EmptyState from '../../components/ui/EmptyState.jsx';
import HoldCountdown from '../../components/booking/HoldCountdown.jsx';
import {
  BedDouble,
  Lock,
  CheckCircle2,
  Calendar,
  Users,
  ShieldCheck,
  CreditCard,
  ChevronRight,
  ArrowLeft,
  Info,
  Clock,
  Sparkles,
  AlertTriangle,
  Phone,
} from 'lucide-react';

const COUNTRY_CODES = [
  { code: '+91', country: 'IN', label: '+91 (India)' },
  { code: '+1', country: 'US', label: '+1 (USA/Canada)' },
  { code: '+44', country: 'GB', label: '+44 (UK)' },
  { code: '+61', country: 'AU', label: '+61 (Australia)' },
  { code: '+971', country: 'AE', label: '+971 (UAE)' },
  { code: '+65', country: 'SG', label: '+65 (Singapore)' },
  { code: '+49', country: 'DE', label: '+49 (Germany)' },
  { code: '+33', country: 'FR', label: '+33 (France)' },
  { code: '+81', country: 'JP', label: '+81 (Japan)' },
];

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuth();
  const {
    selectedRooms,
    searchCriteria,
    nights: contextNights,
    totalEstimatedSubtotal,
    clearRoomSelection,
  } = useBooking();

  // Progressive Stepper:
  // Step 1: Summary (Screen 7)
  // Step 2: Guest Details (Screen 8)
  // Step 3: Cancellation Policy (Screen 9)
  // Step 4: 10-Minute Hold & Payment (Screen 10)
  const [currentStep, setCurrentStep] = useState(1);

  // Contact form state
  const [contactName, setContactName] = useState(user?.name || '');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [countryCode, setCountryCode] = useState('+91');
  const [contactPhone, setContactPhone] = useState('');
  const [specialRequest, setSpecialRequest] = useState('');
  const [savePhoneToProfile, setSavePhoneToProfile] = useState(false);

  // Cancellation terms agreement checkbox (Screen 9 requirement)
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Validation errors
  const [formErrors, setFormErrors] = useState({});

  // Fetch live user profile to prefill contact details
  const { data: userProfileData } = useQuery({
    queryKey: ['user-profile-checkout'],
    queryFn: () => userApi.getProfile(),
    enabled: Boolean(isAuthenticated),
    staleTime: 60 * 1000,
  });

  const liveProfile = userProfileData?.data?.user || user;
  const isProfilePhoneMissing = !liveProfile?.phone;

  // Prefill contact fields from authenticated profile without overwriting user's typing
  useEffect(() => {
    if (liveProfile) {
      setContactName((prev) => (prev ? prev : liveProfile.name || ''));
      setContactEmail((prev) => (prev ? prev : liveProfile.email || ''));

      const rawPhone = liveProfile.phone || '';
      if (rawPhone) {
        const matched = COUNTRY_CODES.find((c) => rawPhone.startsWith(c.code));
        if (matched) {
          setCountryCode(matched.code);
          setContactPhone((prev) => (prev ? prev : rawPhone.slice(matched.code.length).replace(/[\s-]/g, '').trim()));
        } else {
          setContactPhone((prev) => (prev ? prev : rawPhone.replace(/^\+91/, '').replace(/[\s-]/g, '').trim()));
        }
      }
      if (!liveProfile.phone) {
        setSavePhoneToProfile(true);
      }
    }
  }, [liveProfile]);

  // Flow State: 'IDLE' | 'HOLD_CREATING' | 'HOLD_ACTIVE' | 'VERIFYING' | 'LATE_PAYMENT' | 'FAILED' | 'DISMISSED'
  const [flowState, setFlowState] = useState('IDLE');
  const [isOpeningCheckout, setIsOpeningCheckout] = useState(false);
  const [isHoldExpired, setIsHoldExpired] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Persisted idempotency key for booking creation
  const [idempotencyKey] = useState(() => `idemp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`);

  // Active created booking & payment order state
  const [createdBooking, setCreatedBooking] = useState(null);
  const [paymentOrderData, setPaymentOrderData] = useState(null);

  const checkIn = searchCriteria.checkIn || searchParams.get('checkIn') || getTodayDateString();
  const checkOut =
    searchCriteria.checkOut || searchParams.get('checkOut') || getNextDayString(checkIn);
  const adults = searchCriteria.adults || Number(searchParams.get('adults')) || 2;
  const children = searchCriteria.children || Number(searchParams.get('children')) || 0;
  const totalGuests = (Number(adults) || 1) + (Number(children) || 0);

  const nights = useMemo(() => {
    const calc = calculateNights(checkIn, checkOut);
    return calc > 0 ? calc : contextNights || 1;
  }, [checkIn, checkOut, contextNights]);

  // Multi-room occupancy validation calculation
  const totalRoomCapacity = useMemo(() => {
    return selectedRooms.reduce((sum, r) => {
      const cap = r.maxOccupancy || r.capacity || r.roomType?.maxOccupancy || 2;
      return sum + cap;
    }, 0);
  }, [selectedRooms]);

  const isOccupancyExceeded = totalRoomCapacity > 0 && totalGuests > totalRoomCapacity;

  // 1. Fetch Primary Lodge
  const { data: lodgeData } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodge = lodgeData;

  // 2. Fetch Lodge Cancellation Rules
  const { data: cancellationData } = useQuery({
    queryKey: ['public-cancellation-rules', lodge?.id],
    queryFn: () => cancellationRuleApi.getCancellationRules(lodge.id),
    enabled: Boolean(lodge?.id),
  });

  const sortedCancellationRules = useMemo(() => {
    const rules = cancellationData?.data || [];
    return [...rules].sort((a, b) => b.minHoursBeforeCheckIn - a.minHoursBeforeCheckIn);
  }, [cancellationData?.data]);

  // Guard 1: Missing Physical Room Selection
  if (selectedRooms.length === 0 && !createdBooking) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <EmptyState
          icon={<BedDouble className="w-8 h-8 text-[#B77952]" />}
          title="No Physical Rooms Selected for Checkout"
          description="Please select one or more available physical rooms and stay dates before proceeding to checkout."
          actionLabel="Browse Available Rooms"
          actionTo="/rooms"
        />
      </div>
    );
  }

  // Guard 2: Customer Authentication Required
  if (!isAuthenticated) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <Card className="p-8 space-y-5 max-w-xl mx-auto border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-md">
          <div className="w-14 h-14 rounded-2xl bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] flex items-center justify-center mx-auto shadow-xs">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            Guest Authentication Required
          </h2>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
            Please sign in to your guest account or register to secure a verified reservation hold and complete your booking.
          </p>
          <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A] text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
            Selected: {selectedRooms.length} Room(s) • {checkIn} to {checkOut} ({nights} Nights)
          </div>
          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/login" state={{ from: location }}>
              <Button type="button" variant="primary" className="w-full sm:w-auto py-2.5 px-6 text-xs font-bold">
                Sign In to Continue
              </Button>
            </Link>
            <Link to="/register" state={{ from: location }}>
              <Button type="button" variant="outline" className="w-full sm:w-auto py-2.5 px-6 text-xs font-bold">
                Create New Account
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  // Step 2 Validation: Guest Details
  const validateGuestDetails = () => {
    const errors = {};
    if (!contactName.trim()) {
      errors.name = 'Full contact name is required';
    }
    if (!contactEmail.trim() || !contactEmail.includes('@')) {
      errors.email = 'A valid contact email address is required';
    }

    const rawDigits = contactPhone.trim().replace(/\D/g, '');
    if (!rawDigits) {
      errors.phone = 'Mobile phone number is required';
    } else if (countryCode === '+91') {
      if (rawDigits.length !== 10) {
        errors.phone = 'Please enter a valid 10-digit Indian mobile number';
      } else if (!/^[6-9]/.test(rawDigits)) {
        errors.phone = 'Indian mobile number must start with 6, 7, 8, or 9';
      }
    } else {
      if (rawDigits.length < 7 || rawDigits.length > 14) {
        errors.phone = 'Please enter a valid phone number (7 to 14 digits)';
      }
    }

    if (isOccupancyExceeded) {
      errors.occupancy = `Party size (${totalGuests} guests) exceeds total room capacity (${totalRoomCapacity} guests).`;
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Step 3 Validation & Transition to Step 4 (Creates Hold)
  const handleProceedToPayment = async () => {
    if (!termsAccepted) {
      setFormErrors({ terms: 'You must acknowledge and accept the cancellation policy and house rules.' });
      return;
    }

    setErrorMessage('');
    setFlowState('HOLD_CREATING');

    try {
      const roomIds = selectedRooms.map((r) => r.id);

      const rawDigits = contactPhone.trim().replace(/\D/g, '');
      const combinedPhone = rawDigits ? `${countryCode}${rawDigits}` : user?.phone || '+919876543210';

      const payload = {
        checkIn,
        checkOut,
        roomIds,
        guestCount: totalGuests,
        contactName: contactName || user.name || 'Guest',
        contactPhone: combinedPhone,
        contactEmail: contactEmail || user.email,
        specialRequest: specialRequest || undefined,
      };

      // Optional explicit save phone to profile if requested by user
      if (savePhoneToProfile && combinedPhone) {
        try {
          await userApi.updateProfile({ phone: combinedPhone });
        } catch {
          // Do not fail checkout if profile save encounters network error
        }
      }

      const res = await bookingApi.createBooking(payload, idempotencyKey);
      const booking = res.data;

      setCreatedBooking(booking);
      setFlowState('HOLD_ACTIVE');
      setCurrentStep(4);

      // Preload payment order for seamless checkout
      await handlePreparePaymentOrder(booking.id);
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to create reservation hold';
      setErrorMessage(msg);
      setFlowState('FAILED');
    }
  };

  // Prepare Payment Order (POST /bookings/:bookingId/payment-order)
  const handlePreparePaymentOrder = async (bookingId) => {
    try {
      const res = await paymentApi.createPaymentOrder(bookingId);
      setPaymentOrderData(res.data);
      return res.data;
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to initialize payment order';
      setErrorMessage(msg);
      return null;
    }
  };

  // Launch Razorpay Hosted Checkout (Screen 10)
  const handleLaunchRazorpay = async () => {
    if (!createdBooking) return;
    setErrorMessage('');
    setIsOpeningCheckout(true);

    try {
      const order = paymentOrderData || (await handlePreparePaymentOrder(createdBooking.id));
      if (!order) return;

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || typeof window.Razorpay === 'undefined') {
        // Fallback for mock mode or headless environment where script is blocked
        console.warn('Razorpay script not loaded, fallback mock execution mode');
        handleMockPaymentVerification(order);
        return;
      }

      const options = {
        key: order.razorpayKeyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: lodge?.name || 'City Lodge Stay',
        description: `Booking #${order.bookingNumber || createdBooking.bookingNumber}`,
        order_id: order.razorpayOrderId,
        prefill: {
          name: contactName || user.name,
          email: contactEmail || user.email,
          contact: contactPhone || user.phone || '',
        },
        theme: {
          color: '#1F3442',
        },
        handler: async function (response) {
          handleVerifyCheckout(response);
        },
        modal: {
          ondismiss: function () {
            setFlowState('DISMISSED');
            setIsOpeningCheckout(false);
          },
        },
      };

      const razorpayInstance = new window.Razorpay(options);
      razorpayInstance.on('payment.failed', async function (response) {
        const errorDesc = response.error?.description || 'Payment transaction failed';
        setErrorMessage(errorDesc);
        setFlowState('FAILED');
        setIsOpeningCheckout(false);
        try {
          await paymentApi.recordPaymentFailure({
            razorpay_order_id: response.error?.metadata?.order_id || order.razorpayOrderId,
            error_description: errorDesc,
          });
          queryClient.invalidateQueries({ queryKey: ['public-room-availability'] });
          queryClient.invalidateQueries({ queryKey: ['availability'] });
        } catch {
          // Ignore failure report network error
        }
      });

      razorpayInstance.open();
    } catch (err) {
      setErrorMessage(err.message || 'Unable to launch payment gateway');
      setFlowState('FAILED');
    } finally {
      setIsOpeningCheckout(false);
    }
  };

  // Fallback Mock Payment verification for headless/testing environment
  const handleMockPaymentVerification = async (order) => {
    try {
      setFlowState('VERIFYING');
      const mockPaymentId = `pay_mock_${Date.now()}`;
      const mockSignature = `mock_sig_${Date.now()}`;

      const res = await paymentApi.verifyPayment({
        razorpay_order_id: order.razorpayOrderId,
        razorpay_payment_id: mockPaymentId,
        razorpay_signature: mockSignature,
      });

      if (res?.data?.bookingStatus === 'CONFIRMED') {
        clearRoomSelection();
        navigate(`/booking-confirmation/${createdBooking.id}`);
      } else {
        setFlowState('LATE_PAYMENT');
      }
    } catch (err) {
      setErrorMessage(err?.response?.data?.message || 'Payment verification failed');
      setFlowState('FAILED');
    }
  };

  // Verify Checkout Response (POST /payments/verify)
  const handleVerifyCheckout = async (razorpayResponse) => {
    setFlowState('VERIFYING');
    setErrorMessage('');

    try {
      const payload = {
        razorpay_order_id: razorpayResponse.razorpay_order_id,
        razorpay_payment_id: razorpayResponse.razorpay_payment_id,
        razorpay_signature: razorpayResponse.razorpay_signature,
      };

      const res = await paymentApi.verifyPayment(payload);

      if (res?.data?.bookingStatus === 'CONFIRMED') {
        clearRoomSelection();
        navigate(`/booking-confirmation/${createdBooking.id}`);
      } else if (res?.data?.paymentStatus === 'SUCCESS') {
        setFlowState('LATE_PAYMENT');
      } else {
        setErrorMessage('Payment verified, but booking remains pending confirmation.');
        setFlowState('FAILED');
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Payment verification failed';
      setErrorMessage(msg);
      setFlowState('FAILED');
    }
  };

  const authoritativeTotal = createdBooking
    ? Number(createdBooking.totalAmount)
    : totalEstimatedSubtotal;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Checkout Header & Stepper Banner */}
      <div className="border-b border-[#DCD7CF] dark:border-[#40515A] pb-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-[#B77952] dark:text-[#D79B72] uppercase tracking-widest flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Urban Boutique Reservation Checkout
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight mt-1">
              {currentStep === 1 && 'Booking & Stay Summary'}
              {currentStep === 2 && 'Primary Guest Details'}
              {currentStep === 3 && 'Cancellation Policy & Terms'}
              {currentStep === 4 && 'Complete Secure Payment'}
            </h1>
            <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs mt-1">
              Property: {lodge?.name || 'City Lodge Sanctuary'} • {checkIn} to {checkOut} ({nights} {nights === 1 ? 'Night' : 'Nights'})
            </p>
          </div>

          {createdBooking && (
            <Badge variant="copper" className="text-xs py-1.5 px-3">
              Hold Reference: #{createdBooking.bookingNumber}
            </Badge>
          )}
        </div>

        {/* 4-Step Visual Progress Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
          {[
            { step: 1, label: 'Summary', desc: 'Rooms & Pricing' },
            { step: 2, label: 'Guest Details', desc: 'Contact & Notes' },
            { step: 3, label: 'Cancellation', desc: 'Rules & Terms' },
            { step: 4, label: 'Payment', desc: '10-Min Reserved' },
          ].map((item) => {
            const isActive = currentStep === item.step;
            const isCompleted = currentStep > item.step;
            return (
              <div
                key={item.step}
                className={`p-3 rounded-xl border text-xs transition-all ${
                  isActive
                    ? 'border-[#B77952] dark:border-[#D79B72] bg-[#F7F5F0] dark:bg-[#243640] shadow-xs'
                    : isCompleted
                    ? 'border-[#1EAA64]/40 bg-white dark:bg-[#1B2A32] text-[#38444B] dark:text-[#CDD5D8]'
                    : 'border-[#DCD7CF]/60 dark:border-[#40515A]/40 bg-white/50 dark:bg-[#1B2A32]/50 text-[#38444B]/60 dark:text-[#CDD5D8]/60'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  {isCompleted ? (
                    <CheckCircle2 className="w-4 h-4 text-[#1EAA64]" />
                  ) : (
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black ${
                        isActive
                          ? 'bg-[#B77952] text-white'
                          : 'bg-[#DCD7CF] dark:bg-[#40515A] text-[#1F3442] dark:text-[#F7F5F0]'
                      }`}
                    >
                      {item.step}
                    </span>
                  )}
                  <span className={isActive ? 'text-[#1F3442] dark:text-[#F7F5F0]' : ''}>
                    {item.label}
                  </span>
                </div>
                <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] mt-1 pl-5 hidden sm:block">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Form / Step Content & Sticky Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Active Step (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Dismissed / Failure Alerts */}
          {flowState === 'DISMISSED' && (
            <Alert
              type="warning"
              message="Razorpay checkout window was closed. Your 10-minute reservation hold is still active. Click 'Pay via Razorpay' below anytime before expiration."
            />
          )}

          {flowState === 'LATE_PAYMENT' && (
            <Alert
              type="warning"
              message="Your payment was received, but the reservation hold expired before confirmation. A full refund has been automatically initiated to your original payment method."
            />
          )}

          {errorMessage && <Alert type="error" message={errorMessage} />}

          {/* ========================================================================= */}
          {/* STEP 1 — BOOKING SUMMARY                                                  */}
          {/* ========================================================================= */}
          {currentStep === 1 && (
            <Card className="space-y-6 p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
              <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
                <h2 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  Booking &amp; Stay Summary
                </h2>
                <Badge variant="outline">Step 1 of 4</Badge>
              </div>

              {/* Stay Dates & Guest Capacity Card */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
                  <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] font-bold uppercase tracking-wider">Check-In</p>
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm mt-0.5">{checkIn}</p>
                  <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] mt-0.5">From {lodge?.checkInTime || '14:00'} IST</p>
                </div>
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
                  <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] font-bold uppercase tracking-wider">Check-Out</p>
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm mt-0.5">{checkOut}</p>
                  <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] mt-0.5">Until {lodge?.checkOutTime || '11:00'} IST</p>
                </div>
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
                  <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] font-bold uppercase tracking-wider">Stay &amp; Guests</p>
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm mt-0.5">{nights} {nights === 1 ? 'Night' : 'Nights'}</p>
                  <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] mt-0.5">{adults} Adults{children > 0 ? `, ${children} Children` : ''}</p>
                </div>
              </div>

              {/* Reserved Physical Rooms Breakdown */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider">
                  Selected Physical Inventory ({selectedRooms.length} {selectedRooms.length === 1 ? 'Room' : 'Rooms'})
                </h3>
                <div className="space-y-3">
                  {selectedRooms.map((room) => {
                    const price = Number(room.pricePerNight) || 0;
                    const subtotal = price * nights;
                    const capacity = room.maxOccupancy || room.capacity || 2;
                    return (
                      <div
                        key={room.id}
                        className="p-4 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-12 h-12 rounded-lg bg-[#1F3442]/10 dark:bg-[#40515A] flex items-center justify-center flex-shrink-0">
                            <BedDouble className="w-6 h-6 text-[#1F3442] dark:text-[#F7F5F0]" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[10px] bg-white dark:bg-[#243640] px-2 py-0.5 rounded border border-[#DCD7CF] dark:border-[#40515A]">
                                Room {room.roomNumber}
                              </span>
                              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{room.name}</span>
                            </div>
                            <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-1">
                              Bed: {room.bedType || 'Double'} • Max Capacity: {capacity} Guests
                            </p>
                          </div>
                        </div>

                        <div className="text-right sm:text-right w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-0 border-[#DCD7CF]/50 dark:border-[#40515A]/50">
                          <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
                            {formatCurrency(subtotal)}
                          </p>
                          <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8]">
                            {formatCurrency(price)} / night × {nights} {nights === 1 ? 'night' : 'nights'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="p-4 bg-white dark:bg-[#243640] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-2 text-xs">
                <div className="flex justify-between text-[#38444B] dark:text-[#CDD5D8]">
                  <span>Room Inventory Subtotal:</span>
                  <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{formatCurrency(totalEstimatedSubtotal)}</span>
                </div>
                <div className="flex justify-between text-[#38444B] dark:text-[#CDD5D8]">
                  <span>Taxes &amp; Service Charges:</span>
                  <span className="font-bold text-[#1EAA64]">Included in Rate (0.00)</span>
                </div>
                <div className="pt-2 border-t border-[#DCD7CF] dark:border-[#40515A] flex justify-between font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                  <span>Estimated Total:</span>
                  <span className="text-base text-[#1F3442] dark:text-[#F7F5F0]">{formatCurrency(totalEstimatedSubtotal)}</span>
                </div>
              </div>

              <div className="pt-2 flex justify-between items-center">
                <Link to="/rooms">
                  <Button type="button" variant="outline" className="text-xs py-2.5 px-4">
                    ← Edit Room Selection
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setCurrentStep(2)}
                  className="py-2.5 px-6 text-xs font-bold"
                >
                  Proceed to Guest Details →
                </Button>
              </div>
            </Card>
          )}

          {/* ========================================================================= */}
          {/* STEP 2 — GUEST DETAILS                                                    */}
          {/* ========================================================================= */}
          {currentStep === 2 && (
            <Card className="space-y-6 p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
              <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                    Primary Guest &amp; Contact Details
                  </h2>
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                    Prefilled from your authenticated user profile. You may modify contact details for this specific booking.
                  </p>
                </div>
                <Badge variant="outline">Step 2 of 4</Badge>
              </div>

              {/* Occupancy limit validation alert if party exceeds total room capacity */}
              {isOccupancyExceeded && (
                <Alert
                  type="error"
                  message={`Occupancy limit exceeded: Your party has ${totalGuests} guests (${adults} Adults, ${children} Children), but the selected physical rooms only accommodate a maximum of ${totalRoomCapacity} guests. Please add additional rooms or adjust guest count.`}
                />
              )}

              {/* Missing profile phone reminder badge */}
              {isProfilePhoneMissing && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800 rounded-xl text-xs flex items-center gap-2 text-amber-900 dark:text-amber-200">
                  <Info className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>
                    Phone number is missing on your account. Please enter your mobile number below for stay notifications and reception check-in.
                  </span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (validateGuestDetails()) {
                    setCurrentStep(3);
                  }
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Primary Contact Name *"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g. John Doe"
                    error={formErrors.name}
                    required
                  />

                  <Input
                    label="Contact Email Address *"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="e.g. john@example.com"
                    error={formErrors.email}
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="checkout-phone"
                      className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]"
                    >
                      Mobile Phone Number *
                    </label>
                    <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                      {countryCode === '+91' ? '10-digit Indian mobile' : 'International format'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-1">
                      <label htmlFor="checkout-country-code" className="sr-only">
                        Country Code
                      </label>
                      <select
                        id="checkout-country-code"
                        value={countryCode}
                        onChange={(e) => {
                          setCountryCode(e.target.value);
                          if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: null }));
                        }}
                        className="w-full py-2.5 px-3 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] text-xs font-semibold bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] focus:border-[#B77952] focus:ring-1 focus:ring-[#B77952] cursor-pointer"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2 relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#38444B] dark:text-[#CDD5D8]">
                        <Phone className="w-4 h-4" />
                      </div>
                      <input
                        id="checkout-phone"
                        type="tel"
                        inputMode="numeric"
                        value={contactPhone}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '');
                          const maxLen = countryCode === '+91' ? 10 : 14;
                          setContactPhone(val.slice(0, maxLen));
                          if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: null }));
                        }}
                        placeholder={countryCode === '+91' ? '9876543210' : 'Mobile number'}
                        maxLength={countryCode === '+91' ? 10 : 14}
                        className={`w-full pl-9 pr-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] placeholder:text-[#38444B]/60 dark:placeholder:text-[#CDD5D8]/50 ${
                          formErrors.phone
                            ? 'border-red-500 focus:ring-1 focus:ring-red-500'
                            : 'border-[#DCD7CF] dark:border-[#40515A] focus:border-[#B77952] focus:ring-1 focus:ring-[#B77952]'
                        }`}
                        required
                      />
                    </div>
                  </div>

                  {formErrors.phone && (
                    <p className="mt-1.5 text-xs text-red-600 dark:text-red-400 font-medium flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{formErrors.phone}</span>
                    </p>
                  )}

                  <div className="pt-2">
                    <Checkbox
                      id="save-phone-profile"
                      checked={savePhoneToProfile}
                      onChange={(e) => setSavePhoneToProfile(e.target.checked)}
                      label="Save this mobile number to my user profile for future stays"
                    />
                  </div>
                </div>


                {/* Total Occupancy Capacity Overview */}
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-xs flex justify-between items-center">
                  <span className="text-[#38444B] dark:text-[#CDD5D8]">
                    Total Room Capacity: <strong>{totalRoomCapacity} Guests</strong>
                  </span>
                  <span className={isOccupancyExceeded ? 'font-bold text-red-600' : 'font-bold text-[#1EAA64]'}>
                    Booking Party: {totalGuests} Guests
                  </span>
                </div>

                <Textarea
                  label="Special Requests or Arrival Notes (Optional)"
                  value={specialRequest}
                  onChange={(e) => setSpecialRequest(e.target.value)}
                  placeholder="e.g. Late evening check-in, ground floor room preference, airport pickup details..."
                />

                <div className="pt-3 flex justify-between items-center">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCurrentStep(1)}
                    className="text-xs py-2.5 px-4"
                  >
                    ← Back to Summary
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isOccupancyExceeded}
                    className="py-2.5 px-6 text-xs font-bold"
                  >
                    Continue to Cancellation Policy →
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* ========================================================================= */}
          {/* STEP 3 — CANCELLATION POLICY                                              */}
          {/* ========================================================================= */}
          {currentStep === 3 && (
            <Card className="space-y-6 p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
              <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                    Cancellation Policy &amp; Terms Agreement
                  </h2>
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                    Review the cancellation schedule and refund terms for this reservation before proceeding.
                  </p>
                </div>
                <Badge variant="outline">Step 3 of 4</Badge>
              </div>

              {/* Exact Rules from Backend */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#1EAA64]" />
                  Refund Schedule for this Reservation
                </h3>

                {sortedCancellationRules.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {sortedCancellationRules.map((rule) => (
                      <div
                        key={rule.id}
                        className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                            {formatHoursDuration(rule.minHoursBeforeCheckIn)} Before Check-in
                          </span>
                          <Badge variant={rule.refundPercentage === 100 ? 'forest' : rule.refundPercentage > 0 ? 'copper' : 'neutral'}>
                            {rule.refundPercentage}% Refund
                          </Badge>
                        </div>
                        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                          {rule.refundPercentage === 100
                            ? 'Full refund minus zero fee if cancelled before this cutoff.'
                            : rule.refundPercentage > 0
                            ? `Partial refund of ${rule.refundPercentage}% returned to original payment source.`
                            : 'Non-refundable if cancelled inside this window.'}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl text-xs text-[#38444B] dark:text-[#CDD5D8] italic">
                    Standard non-refundable reservation policy applies unless an authorized exception is granted.
                  </p>
                )}
              </div>

              {/* Timezone Cutoff Interpretation */}
              <div className="p-4 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-2 text-xs">
                <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#B77952]" />
                  Check-In Policy Details
                </p>
                <p className="text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
                  Check-in begins at <strong>{lodge?.checkInTime || '14:00'} IST</strong> on your check-in date ({checkIn}).
                  All cancellation refund windows are calculated backwards from this specific check-in time.
                </p>
              </div>

              {/* Mandatory Terms Acknowledgment Checkbox */}
              <div className="pt-3 border-t border-[#DCD7CF] dark:border-[#40515A]">
                <Checkbox
                  id="checkout-terms-checkbox"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked);
                    if (e.target.checked) {
                      setFormErrors({});
                    }
                  }}
                  label="I acknowledge that I have reviewed the cancellation policy tiers, refund cutoff timelines, and lodge house rules. Your room is reserved for 10 minutes while payment is in progress."
                  error={formErrors.terms}
                />
              </div>


              <div className="pt-3 flex justify-between items-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(2)}
                  className="text-xs py-2.5 px-4"
                >
                  ← Back to Guest Details
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleProceedToPayment}
                  disabled={!termsAccepted || flowState === 'HOLD_CREATING'}
                  className="py-3 px-6 text-xs font-bold"
                >
                  {flowState === 'HOLD_CREATING'
                    ? 'Reserving Room for 10 Minutes...'
                    : 'Confirm & Proceed to Payment →'}
                </Button>
              </div>
            </Card>
          )}

          {/* ========================================================================= */}
          {/* STEP 4 — SECURE PAYMENT                                                   */}
          {/* ========================================================================= */}
          {currentStep === 4 && (
            <Card className="space-y-6 p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-md">
              <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                    Complete Secure Payment
                  </h2>
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                    Your room is reserved for 10 minutes while payment is in progress.
                  </p>
                </div>
                <Badge variant="copper">Test Mode Enabled</Badge>
              </div>

              {/* 10-Minute Reservation Hold Countdown Banner */}
              {createdBooking?.expiresAt && (
                <HoldCountdown
                  expiresAt={createdBooking.expiresAt}
                  isVerifying={flowState === 'VERIFYING'}
                  onExpire={() => {
                    setIsHoldExpired(true);
                    queryClient.invalidateQueries({ queryKey: ['public-room-availability'] });
                    queryClient.invalidateQueries({ queryKey: ['availability'] });
                    if (flowState !== 'VERIFYING') {
                      setErrorMessage('Your room hold has expired. Please check availability again.');
                    }
                  }}
                  onCheckAvailabilityAgain={() => {
                    clearRoomSelection();
                    queryClient.invalidateQueries({ queryKey: ['public-room-availability'] });
                    queryClient.invalidateQueries({ queryKey: ['availability'] });
                    navigate('/rooms');
                  }}
                />
              )}

              {/* Payment Gateway Information */}
              <div className="p-4 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] space-y-3 text-xs">
                <div className="flex items-center justify-between font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  <span>Total Amount Payable:</span>
                  <span className="text-xl font-black text-[#1F3442] dark:text-[#F7F5F0]">
                    {formatCurrency(authoritativeTotal)}
                  </span>
                </div>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
                  Payments are processed via Razorpay Test Mode. You can use test cards, UPI, or Netbanking credentials to simulate payment completion without real charges.
                </p>
              </div>

              {/* Payment Verification State Spinner */}
              {flowState === 'VERIFYING' ? (
                <div className="p-8 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-center space-y-3">
                  <div className="w-10 h-10 border-4 border-[#1F3442] dark:border-[#B77952] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
                    Confirming your payment...
                  </p>
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                    Please do not close or refresh this tab while your booking is being finalized.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleLaunchRazorpay}
                    disabled={isOpeningCheckout || isHoldExpired}
                    className="w-full py-4 text-xs font-bold uppercase tracking-wider shadow-sm flex items-center justify-center gap-2"
                  >
                    <CreditCard className="w-4 h-4" />
                    {isOpeningCheckout
                      ? 'Opening Razorpay Gateway...'
                      : isHoldExpired
                      ? 'Hold Expired'
                      : `Pay ${formatCurrency(authoritativeTotal)} via Razorpay →`}
                  </Button>

                  <p className="text-[11px] text-center text-[#38444B] dark:text-[#CDD5D8]">
                    🔒 Your payment is processed securely • Complete payment before the timer ends to confirm your booking.
                  </p>
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Right Column: Sticky Reservation Breakdown (5 cols) */}
        <div className="lg:col-span-5 sticky top-24 space-y-6">
          <Card className="p-6 space-y-5 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] shadow-md">
            <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Stay Overview
              </h3>
              <span className="text-[10px] uppercase font-bold text-[#B77952] dark:text-[#D79B72]">
                Step {currentStep} of 4
              </span>
            </div>

            {/* Selected Rooms List */}
            <div className="space-y-3">
              {(() => {
                const displayRooms = createdBooking
                  ? createdBooking.rooms || createdBooking.bookingRooms || []
                  : selectedRooms || [];

                return (
                  <>
                    <p className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider">
                      Reserved Rooms ({displayRooms.length})
                    </p>

                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {displayRooms.map((room) => {
                        const roomNum = room.roomNumber || room.room?.roomNumber;
                        const name = room.name || room.room?.name || 'Physical Room';
                        const rate =
                          Number(room.pricePerNight || room.pricePerNightSnapshot || room.room?.pricePerNight) || 0;
                        const roomSubtotal = rate * (nights || 1);

                        return (
                          <div
                            key={room.id}
                            className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A] flex items-center justify-between text-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-white dark:bg-[#243640] px-1.5 py-0.5 rounded border border-[#DCD7CF] dark:border-[#40515A]">
                                  Room {roomNum}
                                </span>
                                <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{name}</span>
                              </div>
                              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                                {formatCurrency(rate)} / night × {nights || 1} {nights === 1 ? 'night' : 'nights'}
                              </p>
                            </div>

                            <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                              {formatCurrency(roomSubtotal)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Stay Dates */}
            <div className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A] text-xs space-y-2">
              <div className="flex justify-between font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                <span>Check-In Date:</span>
                <span>{checkIn}</span>
              </div>
              <div className="flex justify-between font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                <span>Check-Out Date:</span>
                <span>{checkOut}</span>
              </div>
              <div className="flex justify-between text-[#38444B] dark:text-[#CDD5D8]">
                <span>Stay Duration:</span>
                <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{nights} {nights === 1 ? 'Night' : 'Nights'}</span>
              </div>
              <div className="flex justify-between text-[#38444B] dark:text-[#CDD5D8]">
                <span>Total Guests:</span>
                <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{adults} Adults{Number(children) > 0 ? `, ${children} Children` : ''}</span>
              </div>
            </div>

            {/* Total Authoritative Calculation */}
            <div className="pt-3 border-t border-[#DCD7CF] dark:border-[#40515A] flex items-baseline justify-between">
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">Authoritative Total:</span>
              <span className="text-xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                {formatCurrency(authoritativeTotal)}
              </span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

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
import Alert from '../../components/ui/Alert.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import HoldCountdown from '../../components/booking/HoldCountdown.jsx';
import { BedDouble, Lock } from 'lucide-react';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuth();
  const {
    selectedRooms,
    searchCriteria,
    setSearchCriteria,
    nights: contextNights,
    totalEstimatedSubtotal,
    clearRoomSelection,
  } = useBooking();

  // Contact form state
  const [contactName, setContactName] = useState(user?.name || '');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [specialRequest, setSpecialRequest] = useState('');
  const [savePhoneToProfile, setSavePhoneToProfile] = useState(false);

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
      setContactPhone((prev) => (prev ? prev : liveProfile.phone || ''));
    }
  }, [liveProfile]);

  // Flow State: 'REVIEW' | 'HOLD_CREATED' | 'VERIFYING' | 'LATE_PAYMENT' | 'FAILED' | 'DISMISSED'
  const [flowState, setFlowState] = useState('REVIEW');
  const [isCreatingHold, setIsCreatingHold] = useState(false);
  const [isOpeningCheckout, setIsOpeningCheckout] = useState(false);
  const [isHoldExpired, setIsHoldExpired] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Persisted idempotency key for booking creation retries
  const [idempotencyKey] = useState(() => `idemp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`);

  // Active created booking & payment order state
  const [createdBooking, setCreatedBooking] = useState(null);
  const [paymentOrderData, setPaymentOrderData] = useState(null);

  const checkIn = searchCriteria.checkIn || searchParams.get('checkIn') || getTodayDateString();
  const checkOut =
    searchCriteria.checkOut || searchParams.get('checkOut') || getNextDayString(checkIn);
  const adults = searchCriteria.adults || Number(searchParams.get('adults')) || 2;
  const children = searchCriteria.children || Number(searchParams.get('children')) || 0;

  const nights = useMemo(() => {
    const calc = calculateNights(checkIn, checkOut);
    return calc > 0 ? calc : contextNights || 1;
  }, [checkIn, checkOut, contextNights]);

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
          icon={<BedDouble className="w-8 h-8 text-[#B78A50]" />}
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
        <Card className="p-8 space-y-4 max-w-xl mx-auto border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-md">
          <div className="w-14 h-14 rounded-2xl bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] flex items-center justify-center mx-auto shadow-xs">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            Guest Authentication Required
          </h2>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
            Please sign in to your guest account or register to create a temporary reservation hold and complete payment.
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
            <Link to="/register">
              <Button type="button" variant="outline" className="w-full sm:w-auto py-2.5 px-6 text-xs font-bold">
                Create New Account
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  // Step 1: Create Reservation Hold (POST /bookings)
  const handleCreateHold = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setIsCreatingHold(true);

    try {
      const roomIds = selectedRooms.map((r) => r.id);
      const totalGuests = (Number(adults) || 1) + (Number(children) || 0);

      const payload = {
        checkIn,
        checkOut,
        roomIds,
        guestCount: totalGuests,
        contactName: contactName || user.name || 'Guest',
        contactPhone: contactPhone || user.phone || '+919876543210',
        contactEmail: contactEmail || user.email,
        specialRequest: specialRequest || undefined,
      };

      // Optional explicit save phone to profile if requested by user
      if (savePhoneToProfile && isProfilePhoneMissing && contactPhone.trim()) {
        try {
          await userApi.updateProfile({ phone: contactPhone.trim() });
        } catch {
          // Do not fail checkout if profile save encounters network error
        }
      }

      const res = await bookingApi.createBooking(payload, idempotencyKey);
      const booking = res.data;

      setCreatedBooking(booking);
      setFlowState('HOLD_CREATED');

      // Automatically initialize payment order
      await handlePreparePaymentOrder(booking.id);
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to create reservation hold';
      setErrorMessage(msg);
      setFlowState('FAILED');
    } finally {
      setIsCreatingHold(false);
    }
  };

  // Step 2: Prepare Payment Order (POST /bookings/:bookingId/payment-order)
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

  // Step 3: Launch Razorpay Hosted Checkout
  const handleLaunchRazorpay = async () => {
    if (!createdBooking) return;
    setErrorMessage('');
    setIsOpeningCheckout(true);

    try {
      const order = paymentOrderData || (await handlePreparePaymentOrder(createdBooking.id));
      if (!order) return;

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || typeof window.Razorpay === 'undefined') {
        // Fallback for mock mode or environment where script is blocked
        console.warn('Razorpay script not loaded, fallback mock execution mode');
        handleMockPaymentVerification(order);
        return;
      }

      const options = {
        key: order.razorpayKeyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: lodge?.name || 'Lodge Reservation',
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
          // Ignore network errors reporting failure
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

  // Fallback Mock Payment verification for test environment
  const handleMockPaymentVerification = async (order) => {
    try {
      setFlowState('VERIFYING');
      const mockPaymentId = `pay_mock_${Date.now()}`;
      // Compute mock signature if needed or send test payload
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

  // Step 4: Verify Checkout Response (POST /payments/verify)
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
      {/* Checkout Header Banner */}
      <div className="border-b border-[#EDE6DB] pb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-[#B78A50] uppercase tracking-widest">
            Step 3 of 3 • Secure Checkout
          </span>
          <h1 className="text-3xl font-extrabold text-[#252A27] tracking-tight font-serif mt-1">
            Review Reservation &amp; Payment
          </h1>
          <p className="text-[#717A74] text-xs mt-1">
            Property: {lodge?.name || 'Lodge Stay'} • {checkIn} to {checkOut} ({nights} {nights === 1 ? 'Night' : 'Nights'})
          </p>
        </div>

        {createdBooking && (
          <Badge variant="forest" className="text-xs py-1.5 px-3">
            Reference: {createdBooking.bookingNumber}
          </Badge>
        )}
      </div>

      {/* Main Grid: Form & Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Guest Details & Payment Flow (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Reservation Hold Timer Banner */}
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

          {/* Dismissed / Failure Alerts */}
          {flowState === 'DISMISSED' && (
            <Alert
              type="warning"
              message="Razorpay checkout popup was closed. Your reservation hold is still active until timer expires. Click 'Pay Now' below to retry."
            />
          )}

          {flowState === 'LATE_PAYMENT' && (
            <Alert
              type="warning"
              message="Your payment was captured by Razorpay, but the reservation hold had expired or been cancelled. Our system has logged an automatic refund obligation."
            />
          )}

          {errorMessage && <Alert type="error" message={errorMessage} />}

          {/* Guest Contact Details Form */}
          <Card className="space-y-4 p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
            <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0] border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              1. Primary Guest Contact Details
            </h3>

            <form onSubmit={handleCreateHold} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Full Contact Name *"
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="e.g. John Doe"
                  required
                  disabled={Boolean(createdBooking)}
                />

                <Input
                  label="Email Address *"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="e.g. john@example.com"
                  required
                  disabled={Boolean(createdBooking)}
                />
              </div>

              <div>
                <Input
                  label="Phone Number *"
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="e.g. +91 9876543210"
                  required
                  disabled={Boolean(createdBooking)}
                />

                {isProfilePhoneMissing && !createdBooking && (
                  <div className="flex items-center gap-2 pt-2 text-xs text-[#38444B] dark:text-[#CDD5D8]">
                    <input
                      type="checkbox"
                      id="save-phone-profile"
                      checked={savePhoneToProfile}
                      onChange={(e) => setSavePhoneToProfile(e.target.checked)}
                      className="w-4 h-4 rounded text-[#B77952] focus:ring-[#B77952] border-[#DCD7CF] dark:border-[#40515A]"
                    />
                    <label htmlFor="save-phone-profile" className="cursor-pointer select-none font-medium">
                      Save this mobile number to my profile for future bookings
                    </label>
                  </div>
                )}
              </div>

              <Textarea
                label="Special Requests (Optional)"
                value={specialRequest}
                onChange={(e) => setSpecialRequest(e.target.value)}
                placeholder="e.g. Quiet room preferred, early check-in requested..."
                disabled={Boolean(createdBooking)}
              />

              {!createdBooking && (
                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isCreatingHold}
                    className="w-full py-3 text-xs font-bold uppercase tracking-wider shadow-md"
                  >
                    {isCreatingHold ? 'Creating Hold...' : 'Lock In Hold & Continue to Payment →'}
                  </Button>
                </div>
              )}
            </form>
          </Card>

          {/* Payment Section */}
          {createdBooking && (
            <Card className="space-y-5 p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-md">
              <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
                <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  2. Razorpay Hosted Payment Gateway
                </h3>
                <Badge variant="copper">Test Mode Enabled</Badge>
              </div>

              <div className="space-y-3 text-xs text-[#38444B] dark:text-[#CDD5D8]">
                <p>
                  Click below to open Razorpay Hosted Checkout. You can use any test UPI, Netbanking, or Credit Card details.
                </p>
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
                  <div className="flex justify-between font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                    <span>Authoritative Payable Amount:</span>
                    <span className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                      {formatCurrency(authoritativeTotal)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                    Includes all reserved physical rooms for {nights} {nights === 1 ? 'night' : 'nights'}.
                  </p>
                </div>
              </div>

              {flowState === 'VERIFYING' ? (
                <div className="p-6 bg-[#F7F5F0] dark:bg-[#101A20] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-center space-y-3">
                  <div className="w-10 h-10 border-4 border-[#1F3442] dark:border-[#B77952] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">Verifying payment with server...</p>
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">Please do not close or refresh this tab.</p>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleLaunchRazorpay}
                  disabled={isOpeningCheckout || isHoldExpired}
                  className="w-full py-3.5 text-xs font-bold uppercase tracking-wider shadow-sm"
                >
                  {isOpeningCheckout
                    ? 'Launching Gateway...'
                    : isHoldExpired
                    ? 'Hold Expired'
                    : `Pay ${formatCurrency(authoritativeTotal)} via Razorpay →`}
                </Button>
              )}
            </Card>
          )}

          {/* Cancellation Policy Overview */}
          {sortedCancellationRules.length > 0 && (
            <Card className="space-y-4 p-6 border-[#DCD7CF] dark:border-[#40515A]">
              <h3 className="text-sm font-bold text-[#1F3442] dark:text-[#F7F5F0]">Applicable Cancellation Policy</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {sortedCancellationRules.map((rule) => (
                  <div key={rule.id} className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
                    <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{formatHoursDuration(rule.minHoursBeforeCheckIn)}</p>
                    <p className="text-[#38444B] dark:text-[#CDD5D8] font-bold text-sm mt-0.5">{rule.refundPercentage}% Refund</p>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Right Column: Sticky Reservation Breakdown (5 cols) */}
        <div className="lg:col-span-5 sticky top-24 space-y-6">
          <Card className="p-6 space-y-5 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] shadow-md">
            <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0] border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
              Reservation Summary
            </h3>

            {/* Selected Rooms List */}
            <div className="space-y-3">
              {(() => {
                const displayRooms = createdBooking
                  ? createdBooking.rooms || createdBooking.bookingRooms || []
                  : selectedRooms || [];

                return (
                  <>
                    <p className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider">
                      Reserved Physical Rooms ({displayRooms.length})
                    </p>

                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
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

            {/* Stay Details */}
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

            {/* Total Calculation */}
            <div className="pt-3 border-t border-[#DCD7CF] dark:border-[#40515A] flex items-baseline justify-between">
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">Total Payable Amount:</span>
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

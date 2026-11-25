import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { userApi } from '../../api/user.api.js';
import { bookingApi } from '../../api/booking.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDateTime.js';
import { getErrorMessage } from '../../utils/error.js';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';

import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Badge from '../../components/ui/Badge.jsx';
import BookingStatusBadge from '../../components/booking/BookingStatusBadge.jsx';
import {
  User,
  Mail,
  Phone,
  Shield,
  Calendar,
  Save,
  Lock,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  BedDouble,
  LogOut,
  Info,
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

export default function ProfilePage() {
  const { user: authUser, logout, fetchProfile } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Profile form state
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // 1. Fetch live profile from GET /users/me
  const {
    data: profileData,
    isLoading: isProfileLoading,
    isError: isProfileError,
    error: profileFetchError,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: ['user-profile'],
    queryFn: async () => {
      const res = await userApi.getProfile();
      return res?.data?.user || null;
    },
    staleTime: 60 * 1000,
  });

  const currentUser = profileData || authUser;

  // Initialize form fields when the live profile loads or changes. Done while rendering (React's
  // "adjust state when a value changes" pattern) instead of in an effect, which caused an extra render pass.
  const [syncedUser, setSyncedUser] = useState(null);
  if (currentUser && syncedUser !== currentUser) {
    setSyncedUser(currentUser);
    setName(currentUser.name || '');
    const rawPhone = currentUser.phone || '';
    if (rawPhone) {
      const matched = COUNTRY_CODES.find((c) => rawPhone.startsWith(c.code));
      if (matched) {
        setCountryCode(matched.code);
        setPhone(rawPhone.slice(matched.code.length).trim());
      } else {
        setPhone(rawPhone);
      }
    } else {
      setPhone('');
    }
  }

  // 2. Fetch customer's recent bookings for summary section
  const { data: bookingsData, isLoading: isBookingsLoading } = useQuery({
    queryKey: ['user-bookings-preview'],
    queryFn: async () => {
      const res = await bookingApi.getUserBookings({ page: 1, limit: 5 });
      return res?.data || [];
    },
    staleTime: 30 * 1000,
  });

  const bookings = bookingsData || [];
  const upcomingBookings = bookings.filter(
    (b) => b.status === 'CONFIRMED' || b.status === 'PENDING'
  );
  const completedBookings = bookings.filter((b) => b.status === 'COMPLETED');

  // Client-side validation
  const validateForm = () => {
    const errors = {};
    if (!name.trim()) {
      errors.name = 'Full name is required';
    } else if (name.trim().length > 100) {
      errors.name = 'Full name cannot exceed 100 characters';
    }

    if (phone && phone.trim()) {
      const fullPhone = phone.trim().startsWith('+') ? phone.trim() : `${countryCode}${phone.trim()}`;
      const cleaned = fullPhone.replace(/[\s-]/g, '');
      const phoneRegex = /^(\+?[1-9]\d{6,14}|[6-9]\d{9})$/;
      if (!phoneRegex.test(cleaned)) {
        errors.phone =
          'Please enter a valid 10-digit mobile number or international phone number';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // 3. Profile update mutation (PATCH /users/me)
  const updateMutation = useMutation({
    mutationFn: (payload) => userApi.updateProfile(payload),
    onSuccess: async (response) => {
      setSuccessMessage('Your profile details have been saved successfully.');
      setErrorMessage('');
      queryClient.setQueryData(['user-profile'], response?.data?.user);
      if (fetchProfile) {
        await fetchProfile();
      }
      setTimeout(() => setSuccessMessage(''), 5000);
    },
    onError: (err) => {
      setSuccessMessage('');
      setErrorMessage(getErrorMessage(err));
    },
  });

  const handleSaveProfile = (e) => {
    e.preventDefault();
    setSuccessMessage('');
    setErrorMessage('');

    if (!validateForm()) {
      return;
    }

    const combinedPhone = phone.trim()
      ? (phone.trim().startsWith('+') ? phone.trim() : `${countryCode} ${phone.trim()}`)
      : null;

    updateMutation.mutate({
      name: name.trim(),
      phone: combinedPhone,
    });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  if (isProfileLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <Skeleton className="h-10 w-48 rounded-lg" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-96 lg:col-span-2 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isProfileError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <Alert
          type="error"
          message={`Failed to load profile details: ${getErrorMessage(profileFetchError)}`}
        />
        <Button type="button" variant="primary" onClick={() => refetchProfile()}>
          Retry
        </Button>
      </div>
    );
  }

  const isGoogleUser = currentUser?.authProvider === 'GOOGLE' || (!currentUser?.hasPassword && Boolean(currentUser?.googleId));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCD7CF] dark:border-[#40515A] pb-6">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-widest text-[#B77952] dark:text-[#D79B72]">
            Guest Account
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F3442] dark:text-[#F7F5F0]">
            Profile & Account Settings
          </h1>
          <p className="text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8]">
            Manage your personal contact details, security credentials, and reservation history
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/my-bookings">
            <Button type="button" variant="outline" className="text-xs py-2 px-3 font-semibold">
              <Calendar className="w-3.5 h-3.5 mr-1.5 text-[#B77952]" /> My Bookings
            </Button>
          </Link>
          <Button
            type="button"
            variant="ghost"
            onClick={handleLogout}
            className="text-xs py-2 px-3 text-[#B77952] hover:bg-[#B77952]/10"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5 mr-1" /> Sign Out
          </Button>
        </div>
      </div>

      {/* Main Grid: Left Column (Account Snapshot & Security) + Right Column (Contact & Stays) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Account Overview Card (4 Cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* User Identity Card */}
          <Card className="p-6 text-center space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
            <div className="relative mx-auto w-20 h-20 rounded-full bg-[#1F3442] text-[#F7F5F0] dark:bg-[#B77952] dark:text-[#101A20] flex items-center justify-center font-bold text-3xl shadow-md border-2 border-white dark:border-[#101A20]">
              {currentUser?.name?.[0]?.toUpperCase() || 'G'}
            </div>

            <div>
              <h2 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                {currentUser?.name || 'Valued Guest'}
              </h2>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] truncate max-w-full">
                {currentUser?.email}
              </p>
              <div className="mt-2.5 flex items-center justify-center gap-2">
                <Badge variant={currentUser?.role === 'ADMIN' || currentUser?.role === 'RECEPTIONIST' ? 'danger' : 'neutral'}>
                  {currentUser?.role || 'CUSTOMER'}
                </Badge>
                {currentUser?.emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1EAA64] bg-[#1EAA64]/10 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Verified Email
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B77952] bg-[#B77952]/10 px-2 py-0.5 rounded-full">
                    <AlertCircle className="w-3 h-3" /> Unverified
                  </span>
                )}
              </div>
            </div>

            <div className="border-t border-[#DCD7CF] dark:border-[#40515A] pt-4 text-left space-y-2.5 text-xs text-[#38444B] dark:text-[#CDD5D8]">
              <div className="flex justify-between items-center">
                <span className="text-[#38444B]/80 dark:text-[#CDD5D8]/80 font-medium">Member Since</span>
                <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  {currentUser?.createdAt
                    ? formatDate(currentUser.createdAt, { month: 'short', year: 'numeric' })
                    : 'Recent'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#38444B]/80 dark:text-[#CDD5D8]/80 font-medium">Login Method</span>
                <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  {isGoogleUser ? 'Google OAuth' : 'Email & Password'}
                </span>
              </div>
            </div>
          </Card>

          {/* Account Security Card */}
          <Card className="p-6 space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              <Shield className="w-4 h-4 text-[#B77952]" />
              <h3>Security & Credentials</h3>
            </div>

            {isGoogleUser ? (
              <div className="p-3.5 rounded-xl bg-[#F0EBE4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  <CheckCircle2 className="w-4 h-4 text-[#1EAA64]" />
                  Google OAuth Active
                </div>
                <p className="text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
                  Your account is secured directly via your Google identity. Passwords and two-factor protections are handled by Google.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
                  You are signed in with an email and password. Maintain a strong unique password to protect your bookings.
                </p>
                <Link to="/forgot-password" state={{ email: currentUser?.email }}>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full text-xs py-2 justify-center font-semibold border-[#DCD7CF] dark:border-[#40515A]"
                  >
                    <Lock className="w-3.5 h-3.5 mr-1.5 text-[#B77952]" /> Reset Password
                  </Button>
                </Link>
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Editable Profile Details + Stays Summary (8 Cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Notifications / Alerts */}
          {successMessage && <Alert type="success" message={successMessage} />}
          {errorMessage && <Alert type="error" message={errorMessage} />}

          {/* Contact Details Card */}
          <Card className="p-6 sm:p-8 space-y-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
            <div className="border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
              <h2 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0] flex items-center gap-2">
                <User className="w-4 h-4 text-[#B77952]" />
                Personal Contact Information
              </h2>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
                Your saved contact details are automatically prefilled during checkout for seamless bookings.
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-5" noValidate>
              {/* Full Name */}
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5"
                >
                  Full Name <span className="text-[#B77952]">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#38444B] dark:text-[#CDD5D8]">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="profile-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: null }));
                    }}
                    placeholder="e.g. John Doe"
                    disabled={updateMutation.isPending}
                    className={`w-full pl-9 pr-3 py-2.5 rounded-lg border text-sm font-medium transition-colors bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] ${
                      formErrors.name
                        ? 'border-red-500 focus:ring-1 focus:ring-red-500'
                        : 'border-[#DCD7CF] dark:border-[#40515A] focus:border-[#B77952] focus:ring-1 focus:ring-[#B77952]'
                    }`}
                  />
                </div>
                {formErrors.name && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400 font-medium">
                    {formErrors.name}
                  </p>
                )}
              </div>

              {/* Registered Email (Read-only) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="profile-email"
                    className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]"
                  >
                    Email Address <span className="text-xs font-normal text-[#38444B] dark:text-[#CDD5D8]">(Read-only)</span>
                  </label>
                  <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] flex items-center gap-1">
                    <Lock className="w-3 h-3 text-[#B77952]" /> Primary ID
                  </span>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#38444B] dark:text-[#CDD5D8]">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="profile-email"
                    type="email"
                    value={currentUser?.email || ''}
                    readOnly
                    disabled
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] text-sm font-medium bg-[#F0EBE4]/60 dark:bg-[#101A20]/60 text-[#38444B] dark:text-[#CDD5D8] cursor-not-allowed select-none"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-[#38444B] dark:text-[#CDD5D8] flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#B77952] shrink-0 mt-0.5" />
                  <span>
                    Changing the registered email address is currently unsupported to prevent unauthorized account transfer.
                  </span>
                </p>
              </div>

              {/* Mobile Phone Number & Country Code */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="profile-phone"
                    className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]"
                  >
                    Mobile Number &amp; Country Code
                  </label>
                  <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                    Indian &amp; International formats supported
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="profile-country-code" className="sr-only">Country Code</label>
                    <select
                      id="profile-country-code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      disabled={updateMutation.isPending}
                      className="w-full py-2.5 px-3 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] text-sm font-medium bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] focus:border-[#B77952] focus:ring-1 focus:ring-[#B77952]"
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
                      id="profile-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: null }));
                      }}
                      placeholder="98765 43210"
                      disabled={updateMutation.isPending}
                      className={`w-full pl-9 pr-3 py-2.5 rounded-lg border text-sm font-medium transition-colors bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] ${
                        formErrors.phone
                          ? 'border-red-500 focus:ring-1 focus:ring-red-500'
                          : 'border-[#DCD7CF] dark:border-[#40515A] focus:border-[#B77952] focus:ring-1 focus:ring-[#B77952]'
                      }`}
                    />
                  </div>
                </div>
                {formErrors.phone ? (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400 font-medium">
                    {formErrors.phone}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[#38444B] dark:text-[#CDD5D8] flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 text-[#B77952] shrink-0 mt-0.5" />
                    <span>
                      Your country code and phone number are safely saved to your profile and will be prefilled on your next reservation.
                    </span>
                  </p>
                )}
              </div>

              {/* Submit Button */}
              <div className="pt-2 flex items-center justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={updateMutation.isPending}
                  className="py-2.5 px-6 text-xs font-bold shadow-xs flex items-center gap-2"
                >
                  {updateMutation.isPending ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <circle cx="12" cy="12" r="10" strokeWidth="4" className="opacity-25" />
                        <path d="M4 12a8 8 0 018-8" strokeWidth="4" className="opacity-75" />
                      </svg>
                      Saving Changes...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" /> Save Changes
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Card>

          {/* Bookings & Stays Summary (Phase D) */}
          <Card className="p-6 sm:p-8 space-y-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
            <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0] flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#B77952]" />
                  Your Stays & Reservations
                </h2>
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
                  Summary of your recent and upcoming stays at City Lodge
                </p>
              </div>

              <Link to="/my-bookings">
                <Button type="button" variant="outline" className="text-xs py-1.5 px-3 font-semibold">
                  View All Stays <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            </div>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-[#F0EBE4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A]">
                <span className="text-xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  {bookings.length}
                </span>
                <p className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
                  Total Bookings
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#1EAA64]/10 border border-[#1EAA64]/20">
                <span className="text-xl font-bold text-[#1EAA64]">
                  {upcomingBookings.length}
                </span>
                <p className="text-[11px] font-semibold text-[#1EAA64] mt-0.5">
                  Upcoming / Active
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#B77952]/10 border border-[#B77952]/20">
                <span className="text-xl font-bold text-[#B77952] dark:text-[#D79B72]">
                  {completedBookings.length}
                </span>
                <p className="text-[11px] font-semibold text-[#B77952] dark:text-[#D79B72] mt-0.5">
                  Completed Stays
                </p>
              </div>
            </div>

            {/* Recent Stays List */}
            {isBookingsLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : bookings.length === 0 ? (
              <div className="text-center py-6 border border-dashed border-[#DCD7CF] dark:border-[#40515A] rounded-xl p-6 space-y-3">
                <BedDouble className="w-8 h-8 text-[#B77952] mx-auto opacity-60" />
                <p className="text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  No reservation history found
                </p>
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-sm mx-auto">
                  Ready for your next city getaway? View our tranquil boutique rooms and book your first stay.
                </p>
                <Link to="/rooms">
                  <Button type="button" variant="primary" className="text-xs py-2 px-4 shadow-xs mt-2">
                    View Rooms & Suites
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {bookings.slice(0, 3).map((booking) => {
                  return (
                    <div
                      key={booking.id}
                      className="p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0]/40 dark:bg-[#101A20]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#B77952] transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                            {booking.bookingNumber}
                          </span>
                          <BookingStatusBadge status={booking.status} />
                        </div>
                        <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] flex items-center gap-2">
                          <span>
                            {booking.checkIn} → {booking.checkOut} ({booking.nights || 1} Nights)
                          </span>
                          <span>•</span>
                          <span>{booking.roomsSummary?.length || 1} Room(s)</span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-2 sm:pt-0 border-[#DCD7CF] dark:border-[#40515A]">
                        <span className="font-bold text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                          {formatCurrency(booking.totalAmount)}
                        </span>
                        <Link to={`/my-bookings/${booking.id}`}>
                          <Button
                            type="button"
                            variant="ghost"
                            className="text-xs py-1.5 px-2.5 font-semibold text-[#B77952] hover:bg-[#B77952]/10"
                          >
                            Details <ArrowRight className="w-3 h-3 ml-1" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

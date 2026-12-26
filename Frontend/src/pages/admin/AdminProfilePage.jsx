import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { userApi } from '../../api/user.api.js';
import { authApi } from '../../api/auth.api.js';
import { ROLE_LABELS, isReceptionist } from '../../utils/roles.js';
import { useToast } from '../../context/ToastContext.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';

import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';

import {
  User,
  Mail,
  Phone,
  Shield,
  ShieldCheck,
  Lock,
  LogOut,
  Save,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Info,
  Clock,
} from 'lucide-react';

const COUNTRY_CODES = [
  { code: '+91', label: '+91 (India)' },
  { code: '+1', label: '+1 (USA/Canada)' },
  { code: '+44', label: '+44 (UK)' },
  { code: '+61', label: '+61 (Australia)' },
  { code: '+971', label: '+971 (UAE)' },
  { code: '+65', label: '+65 (Singapore)' },
];

export default function AdminProfilePage() {
  const { user: authUser, logout, fetchProfile } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [passwordResetNotice, setPasswordResetNotice] = useState(null);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  // 1. Fetch authenticated user profile
  const {
    data: profileData,
    isLoading: isProfileLoading,
    isError: isProfileError,
    error: profileError,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: ['admin-profile'],
    queryFn: async () => {
      const res = await userApi.getProfile();
      return res?.data?.user || null;
    },
    staleTime: 30 * 1000,
  });

  const currentUser = profileData || authUser;

  // Fill the form when the profile loads or changes. Done while rendering (React's "adjust state when a
  // value changes" pattern) instead of in an effect, which caused an extra render pass.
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

  // Profile update mutation
  const updateMutation = useMutation({
    mutationFn: async (payload) => {
      return await userApi.updateProfile(payload);
    },
    onSuccess: async () => {
      await fetchProfile();
      queryClient.invalidateQueries({ queryKey: ['admin-profile'] });
      setFeedback({ type: 'success', message: 'Admin profile updated successfully.' });
      toast.success('Admin profile saved successfully.');
    },
    onError: (err) => {
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to update admin profile.';
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    },
  });

  const validateForm = () => {
    const errors = {};
    if (!name.trim()) {
      errors.name = 'Full name is required.';
    } else if (name.trim().length < 2) {
      errors.name = 'Full name must be at least 2 characters.';
    }

    if (phone.trim()) {
      const digitsOnly = phone.replace(/\D/g, '');
      if (digitsOnly.length < 7 || digitsOnly.length > 15) {
        errors.phone = 'Please enter a valid telephone number (7 to 15 digits).';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!validateForm()) return;

    const formattedPhone = phone.trim() ? `${countryCode}${phone.replace(/\D/g, '')}` : null;

    updateMutation.mutate({
      name: name.trim(),
      phone: formattedPhone,
    });
  };

  const handleRequestPasswordReset = async () => {
    if (!currentUser?.email) return;
    setIsResettingPassword(true);
    setPasswordResetNotice(null);

    try {
      await authApi.forgotPassword({ email: currentUser.email });
      setPasswordResetNotice({
        type: 'success',
        message: `Password reset instructions with a secure verification OTP have been dispatched to ${currentUser.email}.`,
      });
      toast.success('Password reset instructions sent to your email.');
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to initiate password reset.';
      setPasswordResetNotice({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  if (isProfileLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 font-sans">
        <Skeleton className="h-10 w-48 rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-96 md:col-span-2 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isProfileError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4 font-sans">
        <Alert
          type="error"
          title="Profile Load Failed"
          message={`Unable to load administrative profile: ${profileError?.message || 'Server error'}`}
        />
        <Button type="button" variant="primary" onClick={() => refetchProfile()}>
          Retry Loading Profile
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 font-sans pb-16">
      {/* Page Title & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCD7CF] dark:border-[#40515A] pb-5">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#B77952] dark:text-[#D79B72]">
            System Administration
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight mt-1">
            Admin Profile & Security
          </h1>
          <p className="text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
            Manage your administrator identity, security credentials, and account permissions.
          </p>
        </div>

        <Button
          type="button"
          variant="ghost"
          onClick={handleLogout}
          className="text-xs py-2 px-3 text-[#B77952] hover:bg-[#B77952]/10 sm:self-start"
        >
          <LogOut className="w-4 h-4 mr-1.5" />
          Sign Out
        </Button>
      </div>

      {feedback && (
        <Alert
          type={feedback.type}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* Main Grid: Left Column (Identity & Role Badge) + Right Column (Edit Form & Security) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Identity Card */}
          <Card className="p-6 text-center space-y-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
            <div className="relative mx-auto w-20 h-20 rounded-full bg-[#1F3442] text-[#F7F5F0] dark:bg-[#B77952] dark:text-[#101A20] flex items-center justify-center font-bold text-3xl shadow-md border-2 border-white dark:border-[#101A20]">
              {currentUser?.name?.[0]?.toUpperCase() || 'A'}
            </div>

            <div>
              <h2 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                {currentUser?.name || ROLE_LABELS[currentUser?.role] || 'Staff'}
              </h2>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] truncate max-w-full mt-0.5">
                {currentUser?.email}
              </p>

              <div className="mt-3 flex items-center justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20] shadow-xs">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Role: {currentUser?.role || 'ADMIN'}
                </span>
                {currentUser?.emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1EAA64] bg-[#1EAA64]/10 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                    <AlertCircle className="w-3 h-3" /> Unverified
                  </span>
                )}
              </div>
            </div>

            <div className="border-t border-[#DCD7CF] dark:border-[#40515A] pt-4 text-left space-y-2.5 text-xs text-[#38444B] dark:text-[#CDD5D8]">
              <div className="flex justify-between items-center">
                <span>Account Role</span>
                <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  {currentUser?.role || 'ADMIN'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span>Auth Provider</span>
                <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  {currentUser?.authProvider || 'LOCAL'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span>Password Status</span>
                <span className="font-semibold text-[#1EAA64]">Active</span>
              </div>
            </div>
          </Card>

          {/* Role Immutability Notice */}
          <Card className="p-4 bg-[#F7F5F0]/60 dark:bg-[#101A20]/60 border-[#DCD7CF] dark:border-[#40515A] text-xs text-[#38444B] dark:text-[#CDD5D8] space-y-2">
            <div className="flex items-start gap-2">
              <Shield className="w-4 h-4 text-[#B77952] shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  {isReceptionist(currentUser) ? 'Front Desk Access' : 'Administrative Access Control'}
                </h4>
                <p className="text-[11px] mt-1 leading-relaxed">
                  {isReceptionist(currentUser)
                    ? 'Your receptionist account can create walk-in bookings, record desk payments and manage check-ins. Refunds, pricing and lodge settings are handled by an administrator, who also manages your account.'
                    : 'Your administrator role is active and managed securely. Administrative privileges cannot be changed from this page.'}
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Column: Edit Profile & Security Controls (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Profile Edit Controls */}
          <Card className="p-6 sm:p-8 space-y-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
            <div className="border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
              <h2 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0] flex items-center gap-2">
                <User className="w-4 h-4 text-[#B77952]" />
                Personal Information
              </h2>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
                Update your public administrator display name and telephone contact number.
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-5" noValidate>
              {/* Full Name */}
              <div>
                <label
                  htmlFor="admin-name"
                  className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5"
                >
                  Full Name <span className="text-[#B77952]">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#38444B] dark:text-[#CDD5D8]">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="admin-name"
                    name="name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: null }));
                    }}
                    placeholder="e.g. John Doe"
                    disabled={updateMutation.isPending}
                    className={`w-full pl-9 pr-3 py-2.5 rounded-lg border text-xs sm:text-sm font-medium transition-colors bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] ${
                      formErrors.name
                        ? 'border-rose-500 focus:ring-1 focus:ring-rose-500'
                        : 'border-[#DCD7CF] dark:border-[#40515A] focus:border-[#B77952] focus:ring-1 focus:ring-[#B77952]'
                    }`}
                  />
                </div>
                {formErrors.name && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {formErrors.name}
                  </p>
                )}
              </div>

              {/* Registered Email (Protected) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="admin-email"
                    className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]"
                  >
                    Email Address <span className="font-normal text-[#38444B] dark:text-[#CDD5D8]">(Protected)</span>
                  </label>
                  <span className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] flex items-center gap-1">
                    <Lock className="w-3 h-3 text-[#B77952]" /> Verified ID
                  </span>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#38444B] dark:text-[#CDD5D8]">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="admin-email"
                    name="email"
                    type="email"
                    value={currentUser?.email || ''}
                    readOnly
                    disabled
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] text-xs sm:text-sm font-medium bg-[#F0EBE4]/60 dark:bg-[#101A20]/60 text-[#38444B] dark:text-[#CDD5D8] cursor-not-allowed select-none"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-[#38444B] dark:text-[#CDD5D8] flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#B77952] shrink-0 mt-0.5" />
                  <span>
                    Email address modification requires administrative re-verification to prevent unauthorized account takeover.
                  </span>
                </p>
              </div>

              {/* Contact Phone */}
              <div>
                <label
                  htmlFor="admin-phone"
                  className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5"
                >
                  Contact Phone Number
                </label>
                <div className="flex gap-2">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    disabled={updateMutation.isPending}
                    className="px-2.5 py-2.5 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#101A20] text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] focus:border-[#B77952] focus:ring-1 focus:ring-[#B77952] shrink-0"
                    aria-label="Country calling code"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>

                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#38444B] dark:text-[#CDD5D8]">
                      <Phone className="w-4 h-4" />
                    </div>
                    <input
                      id="admin-phone"
                      name="phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: null }));
                      }}
                      placeholder="e.g. 9876543210"
                      disabled={updateMutation.isPending}
                      className={`w-full pl-9 pr-3 py-2.5 rounded-lg border text-xs sm:text-sm font-medium transition-colors bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] ${
                        formErrors.phone
                          ? 'border-rose-500 focus:ring-1 focus:ring-rose-500'
                          : 'border-[#DCD7CF] dark:border-[#40515A] focus:border-[#B77952] focus:ring-1 focus:ring-[#B77952]'
                      }`}
                    />
                  </div>
                </div>
                {formErrors.phone && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {formErrors.phone}
                  </p>
                )}
              </div>

              {/* Submit Button */}
              <div className="pt-2 flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={updateMutation.isPending}
                  className="min-w-[140px] justify-center text-xs py-2.5 px-4 font-bold"
                >
                  {updateMutation.isPending ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white dark:border-[#101A20] border-t-transparent rounded-full animate-spin mr-2" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5 mr-1.5" /> Save Changes
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Card>

          {/* Account Security Controls */}
          <Card className="p-6 sm:p-8 space-y-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-sm">
            <div className="border-b border-[#DCD7CF] dark:border-[#40515A] pb-4">
              <h2 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#B77952]" />
                Account Security Controls
              </h2>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
                Manage your credentials and password security without exposing sensitive hashes or tokens.
              </p>
            </div>

            {passwordResetNotice && (
              <Alert
                type={passwordResetNotice.type}
                message={passwordResetNotice.message}
                onClose={() => setPasswordResetNotice(null)}
              />
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0]/60 dark:bg-[#101A20]/60">
              <div className="space-y-0.5">
                <h4 className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#B77952]" />
                  Password Management
                </h4>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                  Receive a cryptographically secure one-time passcode to rotate your administrator password.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRequestPasswordReset}
                  disabled={isResettingPassword}
                  className="text-xs py-2 px-3"
                >
                  {isResettingPassword ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin mr-1.5" />
                      Dispatching...
                    </>
                  ) : (
                    'Request Reset OTP'
                  )}
                </Button>
                <Link to="/reset-password">
                  <Button type="button" variant="primary" className="text-xs py-2 px-3">
                    Enter OTP & Reset
                  </Button>
                </Link>
              </div>
            </div>

            <div className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] space-y-1">
              <p className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1EAA64]" />
                Passwords are stored securely and can never be read by anyone.
              </p>
              <p className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#B77952]" />
                Rotating your password automatically invalidates and terminates all other active administrator sessions.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

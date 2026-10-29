import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { verifyEmailSchema } from '../../schemas/auth.schema.js';
import { authApi } from '../../api/auth.api.js';
import { getErrorMessage } from '../../utils/error.js';
import Input from '../../components/ui/Input.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';
import OtpInput from '../../components/ui/OtpInput.jsx';

const RESEND_COOLDOWN_SECONDS = 60;

// Utility to mask email for UI display (e.g. j***e@example.com)
function maskEmail(email) {
  if (!email || !email.includes('@')) return email;
  const [user, domain] = email.split('@');
  if (user.length <= 2) {
    return `${user[0]}***@${domain}`;
  }
  return `${user[0]}***${user[user.length - 1]}@${domain}`;
}

export default function VerifyEmailPage() {
  const location = useLocation();
  const navigate = useNavigate();

  // Retrieve email passed via router navigation state if available
  const [email, setEmail] = useState(location.state?.email || '');
  const [cooldown, setCooldown] = useState(0);
  const [successMessage, setSuccessMessage] = useState('');
  const [warningMessage, setWarningMessage] = useState(location.state?.warningMessage || '');

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(verifyEmailSchema),
    defaultValues: {
      email: email,
      otp: '',
    },
  });

  // Sync email in form state if email changes
  useEffect(() => {
    if (email) {
      setValue('email', email);
    }
  }, [email, setValue]);

  // Countdown timer effect
  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldown]);

  // Verify OTP Mutation
  const verifyMutation = useMutation({
    mutationFn: (data) => authApi.verifyEmail(data),
    onSuccess: () => {
      setSuccessMessage('Email verified successfully! Redirecting to sign in...');
      setTimeout(() => {
        navigate('/login', {
          state: {
            email: email,
            message: 'Email verified successfully. Please sign in.',
            from: location.state?.from,
          },
        });
      }, 1500);
    },
  });

  // Resend OTP Mutation
  const resendMutation = useMutation({
    mutationFn: (data) => authApi.resendOtp(data),
    onSuccess: () => {
      setSuccessMessage('A new 6-digit verification code has been sent to your email.');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    },
  });

  const onVerifySubmit = (data) => {
    setSuccessMessage('');
    verifyMutation.mutate(data);
  };

  const handleResendClick = () => {
    if (!email || cooldown > 0 || resendMutation.isPending) return;
    setSuccessMessage('');
    resendMutation.mutate({ email });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] text-center tracking-tight">Verify Your Email</h2>
        {email ? (
          <p className="mt-1.5 text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] text-center">
            Enter the 6-digit code sent to{' '}
            <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{maskEmail(email)}</span>
          </p>
        ) : (
          <p className="mt-1.5 text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] text-center">
            Please enter your email address and verification code below.
          </p>
        )}
      </div>

      {warningMessage && !successMessage && <Alert type="warning" message={warningMessage} />}
      {successMessage && <Alert type="success" message={successMessage} />}
      {verifyMutation.isError && (
        <Alert type="error" message={getErrorMessage(verifyMutation.error)} />
      )}
      {resendMutation.isError && (
        <Alert type="error" message={getErrorMessage(resendMutation.error)} />
      )}

      <form onSubmit={handleSubmit(onVerifySubmit)} className="space-y-4" noValidate>
        {!location.state?.email && (
          <Input
            id="email"
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            disabled={verifyMutation.isPending}
            error={errors.email?.message}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setValue('email', e.target.value);
            }}
          />
        )}

        <div className="space-y-2 pt-1 pb-2">
          <label className="block text-xs font-semibold text-center text-[#1F3442] dark:text-[#F7F5F0]">
            Enter 6-Digit Verification Code
          </label>
          <OtpInput
            id="otp"
            value={watch('otp') || ''}
            onChange={(val) => setValue('otp', val, { shouldValidate: true })}
            disabled={verifyMutation.isPending}
            error={errors.otp?.message}
            autoFocus
          />
          <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] text-center">
            Verification code expires in 5 minutes
          </p>
        </div>

        <Button
          type="submit"
          className="w-full mt-2"
          isLoading={verifyMutation.isPending}
          disabled={!email}
        >
          Verify Email
        </Button>
      </form>

      <div className="pt-4 border-t border-[#DCD7CF] dark:border-[#40515A] flex flex-col items-center gap-3 text-xs sm:text-sm">
        <button
          type="button"
          onClick={handleResendClick}
          disabled={cooldown > 0 || resendMutation.isPending || !email}
          className="font-medium text-[#B77952] dark:text-[#D79B72] hover:underline disabled:text-slate-400 dark:disabled:text-slate-600 disabled:cursor-not-allowed transition"
        >
          {resendMutation.isPending
            ? 'Sending code...'
            : cooldown > 0
            ? `Resend code in ${cooldown}s`
            : "Didn't receive code? Resend"}
        </button>

        <div className="text-xs text-[#38444B] dark:text-[#CDD5D8] flex gap-2">
          <Link to="/register" className="hover:text-[#B77952] dark:hover:text-[#D79B72]">
            Back to Register
          </Link>
          <span>•</span>
          <Link to="/login" className="hover:text-[#B77952] dark:hover:text-[#D79B72]">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

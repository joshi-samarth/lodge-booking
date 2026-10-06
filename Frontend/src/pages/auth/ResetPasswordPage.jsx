import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { resetPasswordFormSchema } from '../../schemas/auth.schema.js';
import { authApi } from '../../api/auth.api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { getErrorMessage } from '../../utils/error.js';
import Input from '../../components/ui/Input.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';

export default function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [email] = useState(location.state?.email || '');
  const [infoMessage] = useState(location.state?.message || '');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: {
      email: email,
      otp: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const mutation = useMutation({
    mutationFn: (formData) => {
      const payload = {
        email: formData.email,
        otp: formData.otp,
        newPassword: formData.newPassword,
      };
      return authApi.resetPassword(payload);
    },
    onSuccess: async (_response, variables) => {
      // Clear any stale local auth state & token since password reset revokes all sessions
      await logout();
      navigate('/login', {
        state: {
          email: variables.email,
          message: 'Password reset successfully. Please sign in with your new password.',
        },
      });
    },
  });

  const onSubmit = (data) => {
    mutation.mutate(data);
  };

  const isOtpError = (error) => {
    if (!error) return false;
    const msg = getErrorMessage(error).toLowerCase();
    return msg.includes('otp') || msg.includes('code') || msg.includes('expired') || msg.includes('invalid');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 text-center">Set New Password</h2>
        <p className="mt-1 text-sm text-slate-600 text-center">
          Enter the 6-digit code sent to your email and choose your new password.
        </p>
      </div>

      {infoMessage && <Alert type="info" message={infoMessage} />}

      {mutation.isError && (
        <div className="space-y-2">
          <Alert type="error" message={getErrorMessage(mutation.error)} />
          {isOtpError(mutation.error) && (
            <div className="text-center text-sm">
              <Link
                to="/forgot-password"
                className="font-semibold text-indigo-600 hover:text-indigo-500 underline"
              >
                Request a new reset code
              </Link>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {!location.state?.email && (
          <Input
            id="email"
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            disabled={mutation.isPending}
            error={errors.email?.message}
            onChange={(e) => {
              setValue('email', e.target.value);
            }}
            {...register('email')}
          />
        )}

        <Input
          id="otp"
          label="6-Digit Reset Code"
          type="text"
          inputMode="numeric"
          pattern="\d*"
          maxLength={6}
          autoComplete="one-time-code"
          placeholder="123456"
          helperText="6-digit verification code"
          disabled={mutation.isPending}
          error={errors.otp?.message}
          {...register('otp')}
        />

        <div className="relative">
          <Input
            id="newPassword"
            label="New Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••"
            helperText="At least 8 characters with letters and numbers"
            disabled={mutation.isPending}
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            tabIndex={-1}
            className="absolute right-3 top-[34px] text-xs font-medium text-slate-500 hover:text-indigo-600"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>

        <Input
          id="confirmPassword"
          label="Confirm New Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="••••••••"
          disabled={mutation.isPending}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button
          type="submit"
          className="w-full mt-2"
          isLoading={mutation.isPending}
          disabled={mutation.isPending}
        >
          {mutation.isPending ? 'Resetting password...' : 'Reset Password'}
        </Button>
      </form>

      <div className="pt-4 border-t border-slate-100 flex justify-between text-sm">
        <Link to="/forgot-password" className="text-slate-600 hover:text-indigo-600">
          Request new code
        </Link>
        <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-500">
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}

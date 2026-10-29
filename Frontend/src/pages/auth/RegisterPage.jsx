import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { registerFormSchema } from '../../schemas/auth.schema.js';
import { authApi } from '../../api/auth.api.js';
import { getErrorMessage } from '../../utils/error.js';
import Input from '../../components/ui/Input.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';

export default function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    },
  });

  const mutation = useMutation({
    mutationFn: (formData) => {
      const apiPayload = { ...formData };
      delete apiPayload.confirmPassword;
      return authApi.register(apiPayload);
    },
    onSuccess: (resData, variables) => {
      // Navigate to /verify-email passing email and return destination in router state
      navigate('/verify-email', {
        state: {
          email: variables.email,
          from: location.state?.from,
          warningMessage: (resData?.data?.emailSent === false || resData?.emailSent === false)
            ? (resData?.data?.message || resData?.message)
            : null,
        },
      });
    },
  });

  const onSubmit = (data) => {
    mutation.mutate(data);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] text-center tracking-tight">Create an Account</h2>
        <p className="mt-1.5 text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] text-center">
          Sign up to start booking your favourite lodges
        </p>
      </div>

      {mutation.isError && (
        <Alert type="error" message={getErrorMessage(mutation.error)} />
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          id="name"
          label="Full Name"
          type="text"
          autoComplete="name"
          placeholder="John Doe"
          disabled={mutation.isPending}
          error={errors.name?.message}
          {...register('name')}
        />

        <Input
          id="email"
          label="Email Address"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
          disabled={mutation.isPending}
          error={errors.email?.message}
          {...register('email')}
        />

        <Input
          id="phone"
          label="Phone Number (Optional)"
          type="tel"
          autoComplete="tel"
          placeholder="+12345678901"
          disabled={mutation.isPending}
          error={errors.phone?.message}
          {...register('phone')}
        />

        <div className="relative">
          <Input
            id="password"
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••"
            helperText="At least 8 characters with letters and numbers"
            disabled={mutation.isPending}
            error={errors.password?.message}
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            tabIndex={-1}
            className="absolute right-3 top-[34px] text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8] hover:text-[#B77952] dark:hover:text-[#D79B72] transition"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>

        <Input
          id="confirmPassword"
          label="Confirm Password"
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
          {mutation.isPending ? 'Creating Account...' : 'Create Account'}
        </Button>
      </form>

      <div className="pt-4 border-t border-[#DCD7CF] dark:border-[#40515A] text-center text-xs sm:text-sm">
        <span className="text-[#38444B] dark:text-[#CDD5D8]">Already have an account? </span>
        <Link
          to="/login"
          state={{ from: location.state?.from }}
          className="font-semibold text-[#1F3442] dark:text-[#D79B72] hover:underline"
        >
          Sign In
        </Link>
      </div>
    </div>
  );
}

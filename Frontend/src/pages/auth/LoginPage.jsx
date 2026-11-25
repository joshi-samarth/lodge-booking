import { useState, useEffect, useRef, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { loginSchema } from '../../schemas/auth.schema.js';
import { authApi } from '../../api/auth.api.js';
import { useAuth } from '../../hooks/useAuth.js';
import { getErrorMessage } from '../../utils/error.js';
import { toSafeInternalPath } from '../../utils/safeRedirect.js';
import { homePathForRole } from '../../utils/roles.js';
import Input from '../../components/ui/Input.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';

export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { loginSession, sessionExpired } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [googleError, setGoogleError] = useState('');
  const [stateMessage] = useState(location.state?.message || '');
  const infoMessage =
    stateMessage || (sessionExpired ? 'Your session expired. Sign in again to continue.' : '');
  const isProcessingGoogleRef = useRef(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: location.state?.email || '',
      password: '',
    },
  });

  // Persist incoming redirect destination so it survives re-renders or social auth
  useEffect(() => {
    const from = location.state?.from;
    const searchParams = new URLSearchParams(location.search);
    const queryFrom = searchParams.get('from') || searchParams.get('redirect');
    // Only same-site paths may be remembered as the post-login destination (blocks ?from=https://evil.example)
    const destStr = toSafeInternalPath(from) || toSafeInternalPath(queryFrom);
    if (destStr && destStr !== '/login' && destStr !== '/register') {
      try {
        sessionStorage.setItem('lodge_auth_redirect', destStr);
      } catch {
        // ignore
      }
    }
  }, [location]);

  // Handle authentication response helper with correct role-based routing
  const handleAuthSuccess = (responseData) => {
    isProcessingGoogleRef.current = false;
    const userRole = responseData?.data?.user?.role;
    
    const stateFrom = location.state?.from;
    const searchParams = new URLSearchParams(location.search);
    const queryFrom = searchParams.get('from') || searchParams.get('redirect');
    let sessionFrom = null;
    try {
      sessionFrom = sessionStorage.getItem('lodge_auth_redirect');
      if (sessionFrom) {
        sessionStorage.removeItem('lodge_auth_redirect');
      }
    } catch {
      // ignore
    }

    // First candidate that is a safe same-site path; anything pointing elsewhere is ignored
    let targetPath =
      toSafeInternalPath(stateFrom) || toSafeInternalPath(queryFrom) || toSafeInternalPath(sessionFrom);

    if (!targetPath || targetPath === '/' || targetPath === '/login' || targetPath === '/register') {
      targetPath = homePathForRole(userRole);
    }

    // Persist to session storage so GuestRoute immediately picks this up on re-render
    try {
      if (targetPath && targetPath !== '/') {
        sessionStorage.setItem('lodge_auth_redirect', targetPath);
      }
    } catch {
      // ignore
    }

    loginSession(responseData);
    navigate(targetPath, { replace: true });
  };

  // Normal Email/Password Login Mutation
  const loginMutation = useMutation({
    mutationFn: (data) => authApi.login(data),
    onSuccess: (response) => {
      handleAuthSuccess(response);
    },
  });

  // Google Login Mutation
  const googleMutation = useMutation({
    mutationFn: (credentialData) => authApi.googleLogin(credentialData),
    onSuccess: (response) => {
      handleAuthSuccess(response);
    },
    onError: (error) => {
      isProcessingGoogleRef.current = false;
      setGoogleError(getErrorMessage(error));
    },
  });

  const onSubmit = (formData) => {
    setGoogleError('');
    loginMutation.mutate(formData);
  };

  const handleGoogleSuccess = useCallback((credentialResponse) => {
    setGoogleError('');
    if (isProcessingGoogleRef.current) {
      return;
    }
    if (!credentialResponse?.credential) {
      setGoogleError('Google credential was not provided. Please try again.');
      return;
    }
    isProcessingGoogleRef.current = true;
    googleMutation.mutate({ credential: credentialResponse.credential });
  }, [googleMutation]);

  const handleGoogleError = useCallback(() => {
    isProcessingGoogleRef.current = false;
    setGoogleError('Google Sign-In failed or was cancelled by user.');
  }, []);

  const isUnverifiedError = (error) => {
    if (!error) return false;
    const msg = getErrorMessage(error).toLowerCase();
    return error?.response?.status === 403 || msg.includes('unverified') || msg.includes('verify your email');
  };

  const isFormDisabled = loginMutation.isPending || googleMutation.isPending;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] text-center tracking-tight">Sign In</h2>
        <p className="mt-1.5 text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] text-center">
          Welcome back! Sign in to manage your lodge bookings
        </p>
      </div>

      {infoMessage && <Alert type="info" message={infoMessage} />}

      {loginMutation.isError && (
        <div className="space-y-2">
          <Alert type="error" message={getErrorMessage(loginMutation.error)} />
          {isUnverifiedError(loginMutation.error) && (
            <div className="text-center text-xs sm:text-sm">
              <Link
                to="/verify-email"
                state={{ email: getValues('email') }}
                className="font-semibold text-[#B77952] dark:text-[#D79B72] hover:underline"
              >
                Click here to verify your email address
              </Link>
            </div>
          )}
        </div>
      )}

      {googleError && <Alert type="error" message={googleError} />}
      {googleMutation.isError && !googleError && (
        <Alert type="error" message={getErrorMessage(googleMutation.error)} />
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          id="email"
          label="Email Address"
          type="email"
          autoComplete="username email"
          placeholder="name@example.com"
          disabled={isFormDisabled}
          error={errors.email?.message}
          {...register('email')}
        />

        <div className="space-y-1">
          <div className="relative">
            <Input
              id="password"
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              disabled={isFormDisabled}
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
          <div className="text-right">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-[#38444B] dark:text-[#CDD5D8] hover:text-[#B77952] dark:hover:text-[#D79B72] transition"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          className="w-full mt-2"
          isLoading={loginMutation.isPending}
          disabled={isFormDisabled}
        >
          {loginMutation.isPending ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>

      <div className="relative my-4">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-[#DCD7CF] dark:border-[#40515A]"></div>
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white dark:bg-[#1B2A32] px-3 text-[#38444B] dark:text-[#CDD5D8] font-medium tracking-wider">
            Or continue with
          </span>
        </div>
      </div>

      <div className="relative flex flex-col items-center justify-center min-h-[44px]">
        {googleMutation.isPending && (
          <div className="absolute inset-0 bg-white/90 dark:bg-[#1B2A32]/95 z-10 flex items-center justify-center rounded-md border border-[#DCD7CF] dark:border-[#40515A]">
            <div className="text-sm font-medium text-[#B77952] dark:text-[#D79B72] animate-pulse flex items-center gap-2">
              <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <circle cx="12" cy="12" r="10" strokeWidth="4" className="opacity-25" />
                <path d="M4 12a8 8 0 018-8" strokeWidth="4" className="opacity-75" />
              </svg>
              Authenticating with Google...
            </div>
          </div>
        )}
        <div className={googleMutation.isPending ? 'pointer-events-none opacity-40 w-full flex justify-center' : 'w-full flex justify-center'}>
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={handleGoogleError}
            useOneTap={false}
            shape="rectangular"
            theme="outline"
            text="signin_with"
            size="large"
            width="350"
          />
        </div>
      </div>

      <div className="pt-4 border-t border-[#DCD7CF] dark:border-[#40515A] text-center text-xs sm:text-sm">
        <span className="text-[#38444B] dark:text-[#CDD5D8]">Don't have an account? </span>
        <Link
          to="/register"
          state={{ from: location.state?.from }}
          className="font-semibold text-[#1F3442] dark:text-[#D79B72] hover:underline"
        >
          Create Account
        </Link>
      </div>
    </div>
  );
}

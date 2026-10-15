import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import { forgotPasswordSchema } from '../../schemas/auth.schema.js';
import { authApi } from '../../api/auth.api.js';
import { getErrorMessage } from '../../utils/error.js';
import Input from '../../components/ui/Input.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const mutation = useMutation({
    mutationFn: (data) => authApi.forgotPassword(data),
    onSuccess: (response, variables) => {
      const genericMsg =
        response?.message ||
        'If an account exists for this email, a 6-digit password reset code has been sent.';

      navigate('/reset-password', {
        state: {
          email: variables.email,
          message: genericMsg,
        },
      });
    },
  });

  const onSubmit = (formData) => {
    mutation.mutate(formData);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] text-center tracking-tight">Forgot Password</h2>
        <p className="mt-1.5 text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] text-center">
          Enter your registered email address and we'll send you a 6-digit code to reset your password.
        </p>
      </div>

      {mutation.isError && (
        <Alert type="error" message={getErrorMessage(mutation.error)} />
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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

        <Button
          type="submit"
          className="w-full mt-2"
          isLoading={mutation.isPending}
          disabled={mutation.isPending}
        >
          {mutation.isPending ? 'Sending code...' : 'Send Reset Code'}
        </Button>
      </form>

      <div className="pt-4 border-t border-[#DCD7CF] dark:border-[#40515A] text-center text-xs sm:text-sm">
        <Link to="/login" className="font-semibold text-[#1F3442] dark:text-[#D79B72] hover:underline">
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}

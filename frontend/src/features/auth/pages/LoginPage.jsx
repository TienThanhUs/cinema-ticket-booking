import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { loginSchema } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonClasses } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthActions } from '@/features/auth/useAuth';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function LoginPage() {
  const { login } = useAuthActions();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname;
  const [showPassword, setShowPassword] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState('');
  const [resendMessage, setResendMessage] = useState('');
  const [resending, setResending] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values) {
    setVerificationEmail('');
    setResendMessage('');
    try {
      const user = await login(values);
      if (fromPath && fromPath !== '/login') {
        navigate(fromPath, { replace: true });
        return;
      }
      if (['admin', 'manager'].includes(user.role)) {
        navigate('/admin/reports', { replace: true });
      } else if (user.role === 'staff') {
        navigate('/admin/checkin', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      if (err?.code === 'EMAIL_NOT_VERIFIED') setVerificationEmail(values.email);
      setError('root.server', {
        type: 'server',
        message: err?.detail || err?.message || 'Đăng nhập thất bại. Vui lòng thử lại.',
      });
    }
  }

  async function resendVerification() {
    setResending(true);
    setResendMessage('');
    try {
      const res = await apiFetch('/api/v1/auth/resend-verification', {
        method: 'POST',
        body: { email: verificationEmail },
        skipAuthRefresh: true,
      });
      setResendMessage(res?.data?.message || 'Đã yêu cầu gửi lại email xác thực.');
    } catch (err) {
      setResendMessage(err?.detail || 'Không thể gửi yêu cầu. Vui lòng thử lại.');
    } finally {
      setResending(false);
    }
  }

  return (
    <section className="mx-auto max-w-[420px] py-10 sm:py-14">
      <h1 className="mb-8 text-center text-2xl font-bold tracking-tight text-foreground">
        Đăng nhập
      </h1>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        {errors.root?.server && (
          <Alert variant="destructive">
            <AlertDescription>{errors.root.server.message}</AlertDescription>
          </Alert>
        )}

        {verificationEmail && (
          <div className="space-y-2">
            <Button
              type="button"
              variant="outline"
              onClick={resendVerification}
              disabled={resending}
            >
              {resending ? 'Đang gửi...' : 'Gửi lại email xác thực'}
            </Button>
            {resendMessage && (
              <p role="status" className="text-sm">
                {resendMessage}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="login-email" className="flex items-center gap-1 font-semibold">
            <span aria-hidden="true" className="text-[#EF4444]">
              *
            </span>
            <span>Email</span>
          </Label>
          <div className="relative">
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="Nhập email của bạn"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              className={cn(
                'h-12 border-transparent bg-[#F3F4F6] pr-10 focus-visible:border-foreground focus-visible:bg-white',
                errors.email && 'border-[#EF4444] bg-[#FEF2F2]/40'
              )}
              {...register('email')}
            />
            {errors.email && (
              <AlertCircle
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#EF4444]"
              />
            )}
          </div>
          {errors.email && (
            <p id="login-email-error" role="alert" className="text-xs text-[#EF4444]">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="login-password" className="flex items-center gap-1 font-semibold">
            <span aria-hidden="true" className="text-[#EF4444]">
              *
            </span>
            <span>Mật khẩu</span>
          </Label>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Nhập mật khẩu"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              className={cn(
                'h-12 border-transparent bg-[#F3F4F6] pr-11 focus-visible:border-foreground focus-visible:bg-white',
                errors.password && 'border-[#EF4444] bg-[#FEF2F2]/40'
              )}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center text-neutral-500 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? (
                <Eye className="h-4 w-4" aria-hidden="true" />
              ) : (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password && (
            <p id="login-password-error" role="alert" className="text-xs text-[#EF4444]">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button type="submit" size="lg" className="mt-2 h-12 w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </Button>

        <div className="pt-1 text-center">
          <Link
            to="/forgot-password"
            className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-neutral-600"
          >
            Quên mật khẩu?
          </Link>
        </div>

        <div className="space-y-3 pt-8 text-center">
          <p className="text-sm text-foreground">Chưa có tài khoản?</p>
          <Link
            to="/register"
            className={buttonClasses({ variant: 'outline', size: 'lg', className: 'h-12 w-full' })}
          >
            Đăng ký
          </Link>
        </div>
      </form>
    </section>
  );
}

import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { registerSchema } from '@cinema/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function RegisterPage() {
  const [successMessage, setSuccessMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '' },
  });

  async function onSubmit(values) {
    setSuccessMessage('');
    try {
      const res = await apiFetch('/api/v1/auth/register', {
        method: 'POST',
        body: values,
        skipAuthRefresh: true,
      });
      setSuccessMessage(
        res?.data?.message || 'Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản.'
      );
      reset();
    } catch (err) {
      if (err?.errors) {
        Object.entries(err.errors).forEach(([field, messages]) => {
          if (messages?.[0]) {
            setError(field, { type: 'server', message: messages[0] });
          }
        });
      }
      setError('root.server', {
        type: 'server',
        message: err?.detail || err?.message || 'Đăng ký thất bại. Vui lòng thử lại.',
      });
    }
  }

  return (
    <section className="mx-auto max-w-[420px] py-10 sm:py-14">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Đăng ký bằng email</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Vé điện tử và mã QR sẽ được gửi về địa chỉ email này.
        </p>
      </div>

      {successMessage ? (
        <div className="space-y-5">
          <Alert variant="success">
            <AlertTitle>Đăng ký thành công</AlertTitle>
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
          <Link to="/login" className="block">
            <Button size="lg" className="h-12 w-full">
              Đăng nhập ngay
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          {errors.root?.server && (
            <Alert variant="destructive">
              <AlertDescription>{errors.root.server.message}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reg-fullname" className="flex items-center gap-1 font-semibold">
              <span aria-hidden="true" className="text-[#EF4444]">
                *
              </span>
              <span>Họ và tên</span>
            </Label>
            <div className="relative">
              <Input
                id="reg-fullname"
                autoComplete="name"
                placeholder="Nhập họ và tên"
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'reg-fullname-error' : undefined}
                className={cn(
                  'h-12 border-transparent bg-[#F3F4F6] pr-10 focus-visible:border-foreground focus-visible:bg-white',
                  errors.fullName && 'border-[#EF4444] bg-[#FEF2F2]/40'
                )}
                {...register('fullName')}
              />
              {errors.fullName && (
                <AlertCircle
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#EF4444]"
                />
              )}
            </div>
            {errors.fullName && (
              <p id="reg-fullname-error" role="alert" className="text-xs text-[#EF4444]">
                {errors.fullName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-email" className="flex items-center gap-1 font-semibold">
              <span aria-hidden="true" className="text-[#EF4444]">
                *
              </span>
              <span>Email</span>
            </Label>
            <div className="relative">
              <Input
                id="reg-email"
                type="email"
                autoComplete="email"
                placeholder="Nhập email của bạn"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'reg-email-error' : undefined}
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
              <p id="reg-email-error" role="alert" className="text-xs text-[#EF4444]">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-phone" className="font-semibold">
              Số điện thoại
            </Label>
            <Input
              id="reg-phone"
              type="tel"
              autoComplete="tel"
              placeholder="0912345678 (không bắt buộc)"
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={errors.phone ? 'reg-phone-error' : undefined}
              className={cn(
                'h-12 border-transparent bg-[#F3F4F6] focus-visible:border-foreground focus-visible:bg-white',
                errors.phone && 'border-[#EF4444] bg-[#FEF2F2]/40'
              )}
              {...register('phone')}
            />
            {errors.phone && (
              <p id="reg-phone-error" role="alert" className="text-xs text-[#EF4444]">
                {errors.phone.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-password" className="flex items-center gap-1 font-semibold">
              <span aria-hidden="true" className="text-[#EF4444]">
                *
              </span>
              <span>Mật khẩu</span>
            </Label>
            <div className="relative">
              <Input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Ít nhất 8 ký tự (chữ hoa, thường, số)"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'reg-password-error' : undefined}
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
                className="absolute top-1/2 right-3 -translate-y-1/2 text-neutral-500 hover:text-foreground focus-visible:outline-none"
              >
                {showPassword ? (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {errors.password && (
              <p id="reg-password-error" role="alert" className="text-xs text-[#EF4444]">
                {errors.password.message}
              </p>
            )}
          </div>

          <Button type="submit" size="lg" className="mt-2 h-12 w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Đang xử lý...' : 'Tiếp tục'}
          </Button>

          <p className="pt-4 text-center text-sm text-foreground">
            Đã có tài khoản?{' '}
            <Link
              to="/login"
              className="font-semibold underline underline-offset-4 hover:text-neutral-600"
            >
              Đăng nhập
            </Link>
          </p>
        </form>
      )}
    </section>
  );
}

import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { resetPasswordSchema } from '@cinema/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';
  const [doneMessage, setDoneMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: initialToken, newPassword: '' },
  });

  async function onSubmit(values) {
    setDoneMessage('');
    try {
      const res = await apiFetch('/api/v1/auth/reset-password', {
        method: 'POST',
        body: values,
        skipAuthRefresh: true,
      });
      setDoneMessage(res?.data?.message || 'Đặt lại mật khẩu thành công.');
    } catch (err) {
      setError('root.server', {
        type: 'server',
        message: err?.detail || 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
      });
    }
  }

  return (
    <section className="mx-auto max-w-[420px] py-10 sm:py-14">
      <h1 className="mb-8 text-center text-2xl font-bold tracking-tight text-foreground">
        Đặt lại mật khẩu
      </h1>

      {doneMessage ? (
        <div className="space-y-5">
          <Alert variant="success">
            <AlertTitle>Hoàn tất</AlertTitle>
            <AlertDescription>{doneMessage}</AlertDescription>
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
            <Label htmlFor="reset-token" className="flex items-center gap-1 font-semibold">
              <span aria-hidden="true" className="text-[#EF4444]">
                *
              </span>
              <span>Mã khôi phục</span>
            </Label>
            <Input
              id="reset-token"
              placeholder="Nhập mã khôi phục"
              aria-invalid={Boolean(errors.token)}
              aria-describedby={errors.token ? 'reset-token-error' : undefined}
              className={cn(
                'h-12 border-transparent bg-[#F3F4F6] focus-visible:border-foreground focus-visible:bg-white',
                errors.token && 'border-[#EF4444] bg-[#FEF2F2]/40'
              )}
              {...register('token')}
            />
            {errors.token && (
              <p id="reset-token-error" role="alert" className="text-xs text-[#EF4444]">
                {errors.token.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-password" className="flex items-center gap-1 font-semibold">
              <span aria-hidden="true" className="text-[#EF4444]">
                *
              </span>
              <span>Mật khẩu mới</span>
            </Label>
            <div className="relative">
              <Input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Ít nhất 8 ký tự (chữ hoa, thường, số)"
                aria-invalid={Boolean(errors.newPassword)}
                aria-describedby={errors.newPassword ? 'reset-password-error' : undefined}
                className={cn(
                  'h-12 border-transparent bg-[#F3F4F6] pr-11 focus-visible:border-foreground focus-visible:bg-white',
                  errors.newPassword && 'border-[#EF4444] bg-[#FEF2F2]/40'
                )}
                {...register('newPassword')}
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
            {errors.newPassword && (
              <p id="reset-password-error" role="alert" className="text-xs text-[#EF4444]">
                {errors.newPassword.message}
              </p>
            )}
          </div>

          <Button type="submit" size="lg" className="h-12 w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </Button>
        </form>
      )}
    </section>
  );
}

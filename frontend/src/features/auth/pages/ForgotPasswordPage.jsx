import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { forgotPasswordSchema } from '@cinema/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function ForgotPasswordPage() {
  const [doneMessage, setDoneMessage] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values) {
    setDoneMessage('');
    try {
      const res = await apiFetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: values,
        skipAuthRefresh: true,
      });
      setDoneMessage(
        res?.data?.message ||
          'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.'
      );
    } catch (err) {
      setError('root.server', {
        type: 'server',
        message: err?.detail || 'Không thể gửi yêu cầu. Vui lòng thử lại sau.',
      });
    }
  }

  return (
    <section className="mx-auto max-w-[420px] py-10 sm:py-14">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Quên mật khẩu</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.
        </p>
      </div>

      {doneMessage ? (
        <div className="space-y-5">
          <Alert variant="success">
            <AlertTitle>Đã gửi yêu cầu</AlertTitle>
            <AlertDescription>{doneMessage}</AlertDescription>
          </Alert>
          <Link to="/login" className="block">
            <Button variant="outline" size="lg" className="h-12 w-full">
              Quay lại đăng nhập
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
            <Label htmlFor="forgot-email" className="flex items-center gap-1 font-semibold">
              <span aria-hidden="true" className="text-[#EF4444]">
                *
              </span>
              <span>Email</span>
            </Label>
            <div className="relative">
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="Nhập email của bạn"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'forgot-email-error' : undefined}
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
              <p id="forgot-email-error" role="alert" className="text-xs text-[#EF4444]">
                {errors.email.message}
              </p>
            )}
          </div>

          <Button type="submit" size="lg" className="h-12 w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Đang gửi...' : 'Gửi hướng dẫn'}
          </Button>

          <p className="pt-2 text-center text-sm">
            <Link
              to="/login"
              className="font-medium text-foreground underline underline-offset-4 hover:text-neutral-600"
            >
              Quay lại đăng nhập
            </Link>
          </p>
        </form>
      )}
    </section>
  );
}

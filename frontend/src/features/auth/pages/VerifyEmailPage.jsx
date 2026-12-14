import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [state, setState] = useState({
    status: token ? 'loading' : 'error',
    message: token ? '' : 'Thiếu mã xác thực email trong đường dẫn.',
  });

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;

    async function verify() {
      try {
        const res = await apiFetch('/api/v1/auth/verify-email', {
          method: 'POST',
          body: { token },
          skipAuthRefresh: true,
        });
        if (!cancelled) {
          setState({
            status: 'success',
            message: res?.data?.message || 'Xác thực email thành công.',
          });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            status: 'error',
            message: err?.detail || 'Mã xác thực không hợp lệ hoặc đã hết hạn.',
          });
        }
      }
    }

    verify();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <section className="mx-auto max-w-[420px] space-y-6 py-10 sm:py-14">
      <h1 className="text-center text-2xl font-bold tracking-tight text-foreground">
        Xác thực email
      </h1>

      {state.status === 'loading' && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}

      {state.status === 'success' && (
        <div className="space-y-5">
          <Alert variant="success">
            <AlertTitle>Xác thực thành công</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
          <Link to="/login" className="block">
            <Button size="lg" className="h-12 w-full">
              Đăng nhập ngay
            </Button>
          </Link>
        </div>
      )}

      {state.status === 'error' && (
        <div className="space-y-5">
          <Alert variant="destructive">
            <AlertTitle>Xác thực thất bại</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
          <Link to="/register" className="block">
            <Button variant="outline" size="lg" className="h-12 w-full">
              Quay lại đăng ký
            </Button>
          </Link>
        </div>
      )}
    </section>
  );
}

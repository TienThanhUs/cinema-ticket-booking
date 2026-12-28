import { ShieldAlert } from 'lucide-react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthState } from './useAuth';

export function AuthLoadingFallback() {
  return (
    <div
      className="mx-auto min-h-[85vh] max-w-2xl space-y-4 p-6"
      aria-busy="true"
      aria-label="Đang kiểm tra phiên đăng nhập"
    >
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

export function RequireAuth({ children }) {
  const { status, user } = useAuthState();
  const location = useLocation();

  if (status === 'loading') {
    return <AuthLoadingFallback />;
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children || <Outlet />;
}

export function RequireRole({ allowedRoles, children }) {
  const { status, user } = useAuthState();
  const location = useLocation();

  if (status === 'loading') {
    return <AuthLoadingFallback />;
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <Card className="border-foreground">
          <CardHeader>
            <div className="mb-2 inline-flex h-12 w-12 items-center justify-center bg-[#FA6E66] text-white">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>403 — Không có quyền truy cập</CardTitle>
            <CardDescription>
              Tài khoản của bạn không có quyền truy cập vào khu vực này.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/">
              <Button>Quay về trang chủ</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return children || <Outlet />;
}

export function GuestOnly({ children }) {
  const { status, user } = useAuthState();

  if (status === 'loading') {
    return <AuthLoadingFallback />;
  }

  if (status === 'authenticated' && user) {
    const target = ['admin', 'manager'].includes(user.role)
      ? '/admin/reports'
      : user.role === 'staff'
        ? '/admin/checkin'
        : '/';
    return <Navigate to={target} replace />;
  }

  return children || <Outlet />;
}

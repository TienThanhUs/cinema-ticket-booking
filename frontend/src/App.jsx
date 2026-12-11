import { Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AuthProvider } from '@/features/auth/AuthContext';
import {
  AuthLoadingFallback,
  GuestOnly,
  RequireAuth,
  RequireRole,
} from '@/features/auth/RouteGuards';

const CustomerLayout = lazy(() => import('@/layouts/CustomerLayout'));
const AdminLayout = lazy(() => import('@/layouts/AdminLayout'));
const PlaceholderPage = lazy(() => import('@/PlaceholderPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function withSuspense(node) {
  return <Suspense fallback={<AuthLoadingFallback />}>{node}</Suspense>;
}

const router = createBrowserRouter([
  {
    path: '/',
    HydrateFallback: AuthLoadingFallback,
    element: withSuspense(<CustomerLayout />),
    children: [
      {
        index: true,
        element: withSuspense(
          <PlaceholderPage
            title="Phim đang chiếu"
            description="Danh sách phim, tìm kiếm gợi ý tự động và lịch chiếu nhanh (Phần 2)."
          />
        ),
      },
      {
        path: 'showtimes',
        element: withSuspense(
          <PlaceholderPage
            title="Lịch chiếu theo rạp"
            description="Lọc suất chiếu theo cụm rạp, ngày, định dạng 2D/3D/IMAX và khung giờ (Phần 2)."
          />
        ),
      },
      {
        path: 'movies/:id',
        element: withSuspense(
          <PlaceholderPage
            title="Chi tiết phim"
            description="Thông tin phim, trailer và danh sách suất chiếu (Phần 2)."
          />
        ),
      },
      {
        path: 'booking/:showtimeId',
        element: withSuspense(
          <PlaceholderPage
            title="Chọn ghế & Đặt vé"
            description="Sơ đồ ghế trực quan, giữ ghế và chọn bắp nước (Phần 3 & 4)."
          />
        ),
      },
      {
        path: 'tickets/lookup',
        element: withSuspense(
          <PlaceholderPage
            title="Tra cứu vé đặt chỗ"
            description="Tra cứu vé điện tử và hủy vé bằng mã đặt chỗ (Phần 5)."
          />
        ),
      },
      {
        element: <GuestOnly />,
        children: [
          {
            path: 'login',
            element: withSuspense(
              <PlaceholderPage title="Đăng nhập" description="Màn hình đăng nhập (Ngày 3)." />
            ),
          },
          {
            path: 'register',
            element: withSuspense(
              <PlaceholderPage title="Đăng ký tài khoản" description="Màn hình đăng ký (Ngày 3)." />
            ),
          },
          {
            path: 'forgot-password',
            element: withSuspense(
              <PlaceholderPage
                title="Quên mật khẩu"
                description="Khôi phục mật khẩu qua email (Ngày 3)."
              />
            ),
          },
          {
            path: 'reset-password',
            element: withSuspense(
              <PlaceholderPage
                title="Đặt lại mật khẩu"
                description="Tạo mật khẩu mới bằng mã khôi phục (Ngày 3)."
              />
            ),
          },
        ],
      },
      {
        path: 'verify-email',
        element: withSuspense(
          <PlaceholderPage
            title="Xác thực email"
            description="Kích hoạt tài khoản qua email (Ngày 3)."
          />
        ),
      },
      {
        element: <RequireAuth />,
        children: [
          {
            path: 'profile',
            element: withSuspense(
              <PlaceholderPage
                title="Hồ sơ cá nhân"
                description="Quản lý thông tin tài khoản, đổi mật khẩu và lịch sử đặt vé (Ngày 3)."
              />
            ),
          },
        ],
      },
    ],
  },
  {
    path: '/admin',
    HydrateFallback: AuthLoadingFallback,
    element: (
      <RequireRole allowedRoles={['admin', 'manager', 'staff']}>
        {withSuspense(<AdminLayout />)}
      </RequireRole>
    ),
    children: [
      {
        element: <RequireRole allowedRoles={['admin', 'manager']} />,
        children: [
          {
            path: 'reports',
            element: withSuspense(
              <PlaceholderPage
                title="Thống kê doanh thu & tỉ lệ lấp đầy"
                description="Dashboard Recharts theo phim, rạp và thời gian (Ngày 3)."
              />
            ),
          },
          {
            path: 'showtimes',
            element: withSuspense(<PlaceholderPage title="Quản lý suất chiếu" />),
          },
          {
            path: 'bookings',
            element: withSuspense(<PlaceholderPage title="Quản lý đặt chỗ" />),
          },
        ],
      },
      {
        path: 'checkin',
        element: withSuspense(<PlaceholderPage title="Soát vé (Check-in)" />),
      },
      {
        element: <RequireRole allowedRoles={['admin']} />,
        children: [
          {
            path: 'users',
            element: withSuspense(
              <PlaceholderPage
                title="Quản lý người dùng"
                description="Phân quyền vai trò, gán cụm rạp và khóa/mở khóa tài khoản (Ngày 3)."
              />
            ),
          },
          { path: 'movies', element: withSuspense(<PlaceholderPage title="Quản lý phim" />) },
          { path: 'cinemas', element: withSuspense(<PlaceholderPage title="Quản lý cụm rạp" />) },
          { path: 'rooms', element: withSuspense(<PlaceholderPage title="Quản lý phòng chiếu" />) },
          { path: 'pricing', element: withSuspense(<PlaceholderPage title="Quản lý bảng giá" />) },
          {
            path: 'concessions',
            element: withSuspense(<PlaceholderPage title="Quản lý bắp nước" />),
          },
        ],
      },
    ],
  },
]);

export function App({ authInitialState = null, disableAutoRefresh = false } = {}) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider initialState={authInitialState} disableAutoRefresh={disableAutoRefresh}>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;

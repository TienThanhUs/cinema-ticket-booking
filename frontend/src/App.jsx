import { Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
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
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

const LoginPage = lazy(() => import('@/features/auth/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/features/auth/pages/RegisterPage'));
const VerifyEmailPage = lazy(() => import('@/features/auth/pages/VerifyEmailPage'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/features/auth/pages/ResetPasswordPage'));
const ProfilePage = lazy(() => import('@/features/auth/pages/ProfilePage'));

const CheckoutPage = lazy(() =>
  import('./features/checkout/checkout.jsx').then((m) => ({ default: m.Component }))
);
const CheckoutResultPage = lazy(() =>
  import('./features/checkout/result.jsx').then((m) => ({ default: m.Component }))
);
const BookingLookupPage = lazy(() =>
  import('./features/checkout/lookup.jsx').then((m) => ({ default: m.Component }))
);

const SeatSelectionPage = lazy(() => import('@/features/seat-booking/SeatSelectionPage'));
const BookingDetailPage = lazy(() => import('@/features/seat-booking/BookingDetailPage'));

const UsersManagementPage = lazy(() => import('@/features/users/pages/UsersManagementPage'));
const ReportsDashboardPage = lazy(() => import('@/features/reports/pages/ReportsDashboardPage'));
const CheckinPage = lazy(() => import('@/features/checkin/CheckinPage'));
const ConcessionsAdminPage = lazy(() =>
  import('./features/checkout/concessions-admin.jsx').then((m) => ({ default: m.Component }))
);
const MoviesManagementPage = lazy(() => import('@/features/movies/pages/MoviesManagementPage'));
const CinemasManagementPage = lazy(() => import('@/features/cinemas/pages/CinemasManagementPage'));
const RoomsManagementPage = lazy(() => import('@/features/rooms/pages/RoomsManagementPage'));
const ShowtimesManagementPage = lazy(
  () => import('@/features/showtimes/pages/ShowtimesManagementPage')
);
const BookingsManagementPage = lazy(
  () => import('@/features/bookings/pages/BookingsManagementPage')
);
const PricingManagementPage = lazy(() => import('@/features/pricing/pages/PricingManagementPage'));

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
  ...(import.meta.env.VITE_CHECKOUT_DEMO === 'true'
    ? [{ path: '/demo/checkout', lazy: () => import('./features/checkout/demo.jsx') }]
    : []),
  {
    path: '/',
    HydrateFallback: AuthLoadingFallback,
    element: withSuspense(<CustomerLayout />),
    children: [
      {
        path: 'checkout',
        element: withSuspense(<CheckoutPage />),
      },
      {
        path: 'checkout/:id/result',
        element: withSuspense(<CheckoutResultPage />),
      },
      {
        path: 'booking-lookup',
        element: withSuspense(<BookingLookupPage />),
      },
      {
        path: 'showtimes/:showtimeId/seats',
        element: withSuspense(<SeatSelectionPage />),
      },
      {
        path: 'bookings/:id',
        element: withSuspense(<BookingDetailPage />),
      },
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
        element: <Navigate to="/booking-lookup" replace />,
      },
      {
        element: <GuestOnly />,
        children: [
          { path: 'login', element: withSuspense(<LoginPage />) },
          { path: 'register', element: withSuspense(<RegisterPage />) },
          { path: 'forgot-password', element: withSuspense(<ForgotPasswordPage />) },
          { path: 'reset-password', element: withSuspense(<ResetPasswordPage />) },
        ],
      },
      {
        path: 'verify-email',
        element: withSuspense(<VerifyEmailPage />),
      },
      {
        element: <RequireAuth />,
        children: [{ path: 'profile', element: withSuspense(<ProfilePage />) }],
      },
      {
        path: '*',
        element: withSuspense(<NotFoundPage />),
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
          { path: 'reports', element: withSuspense(<ReportsDashboardPage />) },
          {
            path: 'showtimes',
            element: withSuspense(<ShowtimesManagementPage />),
          },
          {
            path: 'bookings',
            element: withSuspense(<BookingsManagementPage />),
          },
        ],
      },
      {
        path: 'checkin',
        element: withSuspense(<CheckinPage />),
      },
      {
        element: <RequireRole allowedRoles={['admin']} />,
        children: [
          { path: 'users', element: withSuspense(<UsersManagementPage />) },
          { path: 'users', element: withSuspense(<UsersManagementPage />) },
          { path: 'concessions', element: withSuspense(<ConcessionsAdminPage />) },
          { path: 'movies', element: withSuspense(<MoviesManagementPage />) },
          { path: 'cinemas', element: withSuspense(<CinemasManagementPage />) },
          { path: 'rooms', element: withSuspense(<RoomsManagementPage />) },
          { path: 'pricing', element: withSuspense(<PricingManagementPage />) },
        ],
      },
      {
        path: '*',
        element: withSuspense(<NotFoundPage />),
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

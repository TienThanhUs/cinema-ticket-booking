import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router';

const queryClient = new QueryClient();

const router = createBrowserRouter([
  ...(import.meta.env.VITE_CHECKOUT_DEMO === 'true'
    ? [{ path: '/demo/checkout', lazy: () => import('./features/checkout/demo.jsx') }]
    : []),
  { path: '/checkout', lazy: () => import('./features/checkout/checkout.jsx') },
  { path: '/checkout/:id/result', lazy: () => import('./features/checkout/result.jsx') },
  { path: '/booking-lookup', lazy: () => import('./features/checkout/lookup.jsx') },
  { path: '/admin/concessions', lazy: () => import('./features/checkout/concessions-admin.jsx') },
  { path: '/showtimes/:showtimeId/seats', lazy: () => import('./features/seat-booking/SeatSelectionPage.jsx') },
  { path: '/bookings/:id', lazy: () => import('./features/seat-booking/BookingDetailPage.jsx') },
  {
    path: '/',
    lazy: async () => {
      const { default: Component } = await import('./PlaceholderPage.jsx');
      return { Component };
    },
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

export default App;

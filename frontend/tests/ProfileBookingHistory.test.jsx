import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { formatDateTime } from '@cinema/shared';
import { AuthProvider } from '../src/features/auth/AuthContext';
import { AUTH_ACTIONS } from '../src/features/auth/authReducer';
import ProfilePage from '../src/features/auth/pages/ProfilePage';
import { useAuthDispatch } from '../src/features/auth/useAuth';

const customer = {
  id: 'customer-a',
  role: 'customer',
  fullName: 'Khách A',
  email: 'a@example.com',
};
const otherCustomer = {
  ...customer,
  id: 'customer-b',
  fullName: 'Khách B',
  email: 'b@example.com',
};
const booking = {
  id: '20000000-0000-4000-8000-000000000001',
  bookingCode: 'demo_paid_ticket_code_0001',
  status: 'paid',
  totalAmount: 120_000,
  showtime: {
    movieTitle: 'Chuyến tàu đêm',
    cinemaName: 'Cinema VN',
    screenName: 'Phòng 1',
    startsAt: '2026-12-24T12:00:00.000Z',
  },
};

function pageResponse({ data = [booking], page = 1, total = data.length } = {}) {
  return Response.json({ data, meta: { page, pageSize: 20, total } });
}

function SwitchAccount() {
  const dispatch = useAuthDispatch();
  return (
    <button
      type="button"
      onClick={() => dispatch({ type: AUTH_ACTIONS.AUTHENTICATED, payload: otherCustomer })}
    >
      Đổi tài khoản test
    </button>
  );
}

function renderProfile(user = customer) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider initialState={{ status: 'authenticated', user }} disableAutoRefresh>
        <MemoryRouter initialEntries={['/profile']}>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
            <Route
              path="/bookings/:id"
              element={
                <>
                  <h1>Chi tiết vé test</h1>
                  <Link to="/profile">Quay về hồ sơ test</Link>
                </>
              }
            />
          </Routes>
          <SwitchAccount />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('formats history, opens booking details, and refreshes when returning to the profile', async () => {
  const fetchMock = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(pageResponse())
    .mockResolvedValueOnce(pageResponse({ data: [{ ...booking, status: 'cancelled' }] }));
  renderProfile();

  expect(screen.getByRole('status', { name: 'Đang tải lịch sử đặt vé' })).toBeInTheDocument();
  const history = within(screen.getByRole('region', { name: 'Lịch sử đặt vé' }));
  expect(await history.findByText(booking.showtime.movieTitle)).toBeInTheDocument();
  expect(history.getByText('Cinema VN · Phòng 1')).toBeInTheDocument();
  expect(history.getByText(formatDateTime(booking.showtime.startsAt))).toBeInTheDocument();
  expect(history.getByText('120.000 ₫')).toBeInTheDocument();
  expect(history.getByText('Đã thanh toán')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/v1/bookings/me?page=1&pageSize=20',
    expect.objectContaining({ credentials: 'include', signal: expect.any(AbortSignal) })
  );

  fireEvent.click(history.getByRole('link', { name: /Xem chi tiết vé/ }));
  expect(await screen.findByRole('heading', { name: 'Chi tiết vé test' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'Quay về hồ sơ test' }));
  expect(await screen.findByText('Đã hủy')).toBeInTheDocument();
});

it('shows the empty state for a customer without bookings', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(pageResponse({ data: [] }));
  renderProfile();

  expect(await screen.findByText('Bạn chưa có vé nào.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Xem phim đang chiếu' })).toHaveAttribute('href', '/');
});

it('lets the customer retry a failed history request', async () => {
  vi.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({}, { status: 500 }))
    .mockResolvedValueOnce(pageResponse());
  renderProfile();

  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải lịch sử đặt vé.');
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText(booking.showtime.movieTitle)).toBeInTheDocument();
});

it('uses server pagination and disables the unavailable directions', async () => {
  const secondBooking = { ...booking, showtime: { ...booking.showtime, movieTitle: 'Mùa hè' } };
  const fetchMock = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(pageResponse({ total: 21 }))
    .mockResolvedValueOnce(pageResponse({ data: [secondBooking], page: 2, total: 21 }));
  renderProfile();

  expect(await screen.findByText('Trang 1 / 2')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  expect(await screen.findByText('Mùa hè')).toBeInTheDocument();
  expect(screen.getByText('Trang 2 / 2')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
  expect(fetchMock).toHaveBeenLastCalledWith(
    '/api/v1/bookings/me?page=2&pageSize=20',
    expect.any(Object)
  );
});

it('clears the previous account history when the signed-in customer changes', async () => {
  vi.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(pageResponse())
    .mockResolvedValueOnce(pageResponse({ data: [] }));
  renderProfile();
  expect(await screen.findByText(booking.showtime.movieTitle)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Đổi tài khoản test' }));
  expect(screen.queryByText(booking.showtime.movieTitle)).not.toBeInTheDocument();
  expect(await screen.findByText('Bạn chưa có vé nào.')).toBeInTheDocument();
});

it('does not show or fetch history for non-customer profiles', () => {
  const fetchMock = vi.spyOn(globalThis, 'fetch');
  renderProfile({ ...customer, role: 'admin' });

  expect(screen.queryByRole('region', { name: 'Lịch sử đặt vé' })).not.toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

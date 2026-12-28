import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/features/auth/AuthContext';
import BookingsManagementPage from '../src/features/bookings/pages/BookingsManagementPage';
import { buildCsv } from '../src/lib/csv';

const CINEMA_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CINEMA_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const FUTURE_ISO = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const PAST_ISO = new Date(Date.now() - 60 * 60 * 1000).toISOString();

const MOCK_CINEMAS = [
  { id: CINEMA_A, name: 'CGV Vincom Đồng Khởi', city: 'TP.HCM' },
  { id: CINEMA_B, name: 'CGV Sư Vạn Hạnh', city: 'TP.HCM' },
];

const MOCK_BOOKINGS = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    bookingCode: 'PAID_FUTURE_A_000000001',
    status: 'paid',
    totalAmount: 240000,
    seatCount: 2,
    seatCodes: ['E5', 'E6'],
    customerName: 'Nguyễn Văn An',
    customerEmail: 'an.nguyen@example.com',
    customerPhone: '0901111111',
    createdAt: '2026-12-18T10:00:00.000Z',
    expiresAt: '2026-12-18T10:15:00.000Z',
    paidAt: '2026-12-18T10:05:00.000Z',
    cancelledAt: null,
    checkedInAt: null,
    showtime: {
      id: '40000000-0000-4000-8000-000000000001',
      movieId: '22222222-2222-4222-8222-222222222201',
      movieTitle: 'Đào, Phở và Piano',
      cinemaId: CINEMA_A,
      cinemaName: 'CGV Vincom Đồng Khởi',
      screenName: 'Phòng IMAX 01',
      format: 'imax',
      startsAt: FUTURE_ISO,
      status: 'on_sale',
    },
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    bookingCode: 'CHKIN_PAST_A_0000000002',
    status: 'paid',
    totalAmount: 100000,
    seatCount: 1,
    seatCodes: ['A1'],
    customerName: 'Lê Hoàng Cường',
    customerEmail: 'cuong.le@example.com',
    customerPhone: '0903333333',
    createdAt: '2026-12-18T08:00:00.000Z',
    expiresAt: '2026-12-18T08:15:00.000Z',
    paidAt: '2026-12-18T08:05:00.000Z',
    cancelledAt: null,
    checkedInAt: '2026-12-18T09:00:00.000Z',
    showtime: {
      id: '40000000-0000-4000-8000-000000000002',
      movieId: '22222222-2222-4222-8222-222222222202',
      movieTitle: 'Mai',
      cinemaId: CINEMA_A,
      cinemaName: 'CGV Vincom Đồng Khởi',
      screenName: 'Phòng 02',
      format: '2d',
      startsAt: PAST_ISO,
      status: 'started',
    },
  },
];

function renderPage(user, initialEntries = ['/admin/bookings']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        initialState={{
          status: 'authenticated',
          user,
          error: null,
        }}
        disableAutoRefresh
      >
        <MemoryRouter initialEntries={initialEntries}>
          <BookingsManagementPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('BookingsManagementPage component', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders bookings table, opens detail modal, and cancels an eligible booking with reason', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const target = String(url);
      if (target.includes('/api/v1/cinemas')) {
        return new Response(
          JSON.stringify({
            data: MOCK_CINEMAS,
            meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.includes(`/api/v1/admin/bookings/${MOCK_BOOKINGS[0].id}/cancel`)) {
        expect(init?.method).toBe('POST');
        return new Response(
          JSON.stringify({
            data: {
              id: MOCK_BOOKINGS[0].id,
              bookingCode: MOCK_BOOKINGS[0].bookingCode,
              status: 'cancelled',
              cancelledAt: new Date().toISOString(),
              cancellationReason: 'Khách đổi lịch',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.includes(`/api/v1/admin/bookings/${MOCK_BOOKINGS[0].id}`)) {
        return new Response(
          JSON.stringify({
            data: {
              ...MOCK_BOOKINGS[0],
              cancellationReason: null,
              checkedInBy: null,
              seats: [
                { seatCode: 'E5', seatType: 'vip', unitPrice: 120000 },
                { seatCode: 'E6', seatType: 'vip', unitPrice: 120000 },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          data: MOCK_BOOKINGS,
          meta: { page: 1, pageSize: 10, total: 2, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    renderPage({
      id: '10000000-0000-4000-8000-000000000001',
      role: 'admin',
      cinemaId: null,
      fullName: 'Quản Trị Viên',
      email: 'admin@cinema.vn',
    });

    expect(await screen.findByText('PAID_FUTURE_A_000000001')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('Đã soát vé')).toBeInTheDocument();

    // Checked-in / started booking cancel button must be disabled
    const cancelButtons = screen.getAllByRole('button', { name: 'Hủy vé' });
    expect(cancelButtons[0]).not.toBeDisabled();
    expect(cancelButtons[1]).toBeDisabled();

    // Open detail modal on first booking
    const detailButtons = screen.getAllByRole('button', { name: 'Chi tiết' });
    fireEvent.click(detailButtons[0]);

    expect(await screen.findByText('Chi tiết đơn đặt chỗ')).toBeInTheDocument();
    expect(await screen.findByText('Danh sách ghế (2)')).toBeInTheDocument();

    // Trigger cancellation from detail modal
    fireEvent.click(screen.getByRole('button', { name: 'Hủy đặt chỗ' }));
    expect(await screen.findByText('Xác nhận hủy đơn đặt chỗ')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Lý do hủy (tùy chọn)'), {
      target: { value: 'Khách đổi lịch' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/v1/admin/bookings/${MOCK_BOOKINGS[0].id}/cancel`),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ reason: 'Khách đổi lịch' }),
        })
      );
    });

    expect(await screen.findByRole('status')).toHaveTextContent('PAID_FUTURE_A_000000001');
  });

  it('locks cinema filter to manager assigned cinema and displays cinema badge', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/api/v1/cinemas')) {
        return new Response(
          JSON.stringify({
            data: MOCK_CINEMAS,
            meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          data: [MOCK_BOOKINGS[0]],
          meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    renderPage({
      id: '10000000-0000-4000-8000-000000000002',
      role: 'manager',
      cinemaId: CINEMA_A,
      fullName: 'Quản Lý Rạp',
      email: 'manager@cinema.vn',
    });

    expect(await screen.findByText('PAID_FUTURE_A_000000001')).toBeInTheDocument();
    const cinemaSelect = screen.getByLabelText('Lọc theo cụm rạp');
    expect(cinemaSelect).toBeDisabled();
    expect(cinemaSelect).toHaveValue(CINEMA_A);
  });

  it('reads initial filters from URL and marks overdue pending bookings as expired', async () => {
    const overduePending = {
      ...MOCK_BOOKINGS[0],
      id: '30000000-0000-4000-8000-000000000099',
      bookingCode: 'OVERDUE_PENDING_00000099',
      status: 'pending',
      expiresAt: PAST_ISO,
      paidAt: null,
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/api/v1/cinemas')) {
        return new Response(
          JSON.stringify({
            data: MOCK_CINEMAS,
            meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          data: [overduePending],
          meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    renderPage(
      {
        id: '10000000-0000-4000-8000-000000000001',
        role: 'admin',
        cinemaId: null,
        fullName: 'Quản Trị Viên',
        email: 'admin@cinema.vn',
      },
      ['/admin/bookings?status=pending&q=OVERDUE']
    );

    expect(await screen.findByText('OVERDUE_PENDING_00000099')).toBeInTheDocument();
    expect(screen.getByLabelText('Tìm kiếm đặt chỗ')).toHaveValue('OVERDUE');
    expect(screen.getByLabelText('Lọc theo trạng thái')).toHaveValue('pending');
    expect(screen.getByRole('button', { name: 'Hủy vé' })).toBeDisabled();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('status=pending'),
        expect.anything()
      );
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('q=OVERDUE'),
        expect.anything()
      );
    });
  });

  it('builds UTF-8 BOM CSV and neutralizes formula injection cells', () => {
    const csv = buildCsv(
      ['Mã', 'Khách hàng', 'Ghi chú'],
      [['BK01', 'Nguyễn, "An"', '=SUM(A1:A2)']]
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Nguyễn, ""An"""');
    expect(csv).toContain("'=SUM(A1:A2)");
  });
});

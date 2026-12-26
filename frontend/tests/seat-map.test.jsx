import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SeatSelectionPage } from '../src/features/seat-booking/SeatSelectionPage.jsx';
import { BookingDetailPage } from '../src/features/seat-booking/BookingDetailPage.jsx';
import { HoldCountdown } from '../src/features/seat-booking/HoldCountdown.jsx';
import { SeatMap } from '../src/features/seat-booking/SeatMap.jsx';
import { resetTokenStore, setGuestToken } from '../src/features/seat-booking/tokenStore.js';

const SHOWTIME_ID = '11111111-1111-4111-8111-111111111101';
const BOOKING_ID = '22222222-2222-4222-8222-222222222201';

const sampleSeats = [
  {
    id: 'seat-a1',
    seatCode: 'A1',
    rowLabel: 'A',
    colNumber: 1,
    seatType: 'standard',
    coupleGroup: null,
    price: 75000,
    status: 'available',
  },
  {
    id: 'seat-a2',
    seatCode: 'A2',
    rowLabel: 'A',
    colNumber: 2,
    seatType: 'standard',
    coupleGroup: null,
    price: 75000,
    status: 'held',
  },
  {
    id: 'seat-e1',
    seatCode: 'E1',
    rowLabel: 'E',
    colNumber: 1,
    seatType: 'vip',
    coupleGroup: null,
    price: 95000,
    status: 'booked',
  },
  {
    id: 'seat-h1',
    seatCode: 'H1',
    rowLabel: 'H',
    colNumber: 1,
    seatType: 'couple',
    coupleGroup: 'H1-H2',
    price: 110000,
    status: 'available',
  },
  {
    id: 'seat-h2',
    seatCode: 'H2',
    rowLabel: 'H',
    colNumber: 2,
    seatType: 'couple',
    coupleGroup: 'H1-H2',
    price: 110000,
    status: 'available',
  },
];

const sampleSeatMapResponse = {
  data: {
    showtime: {
      id: SHOWTIME_ID,
      movieTitle: 'Đào, Phở và Piano (IMAX)',
      cinemaName: 'CGV Vincom Đồng Khởi',
      screenName: 'Phòng IMAX 01',
      startsAt: '2026-12-20T12:30:00.000Z',
      status: 'scheduled',
    },
    seats: sampleSeats,
    meta: { maxSeatsPerHold: 8, holdTtlSeconds: 600 },
  },
};

const sampleBooking = {
  id: BOOKING_ID,
  bookingCode: 'aB3dEf9_GhIjKlMnOpQrSt',
  status: 'pending',
  showtimeId: SHOWTIME_ID,
  showtime: sampleSeatMapResponse.data.showtime,
  totalAmount: 75000,
  expiresAt: '2026-12-31T12:00:00.000Z',
  paidAt: null,
  cancelledAt: null,
  customerName: 'Nguyễn Văn A',
  customerEmail: 'a@example.com',
  customerPhone: '0901234567',
  seats: [{ seatCode: 'A1', seatType: 'standard', unitPrice: 75000 }],
};

function renderRoute(
  initialEntry,
  path,
  element,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={path} element={element} />
          <Route path="/checkout" element={<div>Trang thanh toán</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  resetTokenStore();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('SeatMap & SeatSelectionPage', () => {
  it('renders seat statuses, legend, aria-labels, and supports keyboard navigation', () => {
    const onToggle = vi.fn();
    render(<SeatMap seats={sampleSeats} selectedIds={['seat-a1']} onToggleSeat={onToggle} />);

    expect(screen.getByLabelText('Chú thích loại ghế và trạng thái')).toBeInTheDocument();
    expect(screen.getByText(/75\.000/)).toBeInTheDocument();
    expect(screen.getByText(/95\.000/)).toBeInTheDocument();
    expect(screen.getByText(/220\.000/)).toBeInTheDocument();
    const a1 = screen.getByRole('gridcell', { name: /Ghế A1, Ghế thường, .*Đang chọn/ });
    const a2 = screen.getByRole('gridcell', { name: /Ghế A2, Ghế thường, .*Đang giữ/ });
    const e1 = screen.getByRole('gridcell', { name: /Ghế E1, Ghế VIP, .*Đã đặt/ });

    expect(a1).toHaveAttribute('aria-selected', 'true');
    expect(a2).toBeDisabled();
    expect(e1).toBeDisabled();

    const hPair = screen.getByRole('gridcell', { name: /Ghế H1-H2, Ghế đôi/ });
    a1.focus();
    fireEvent.keyDown(a1, { key: 'ArrowDown' });
    expect(hPair).toHaveFocus();

    fireEvent.click(a1);
    expect(onToggle).toHaveBeenCalledWith(sampleSeats[0]);
  });

  it('selects/deselects seats (including couple pair) and holds seats', async () => {
    const fetchMock = vi.fn(async (url, init) => {
      if (url.endsWith(`/api/v1/showtimes/${SHOWTIME_ID}/seats`)) {
        return Response.json(sampleSeatMapResponse, { status: 200 });
      }
      if (url.endsWith('/api/v1/seat-holds') && init?.method === 'POST') {
        return Response.json(
          {
            data: {
              holdId: '33333333-3333-4333-8333-333333333301',
              holdToken: 'mem-hold-token',
              showtimeId: SHOWTIME_ID,
              expiresAt: new Date(Date.now() + 600_000).toISOString(),
              totalAmount: 220000,
              seats: [
                { id: 'seat-h1', seatCode: 'H1', seatType: 'couple', price: 110000 },
                { id: 'seat-h2', seatCode: 'H2', seatType: 'couple', price: 110000 },
              ],
            },
          },
          { status: 201 }
        );
      }
      return Response.json({ title: 'Not Found' }, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRoute(
      `/showtimes/${SHOWTIME_ID}/seats`,
      '/showtimes/:showtimeId/seats',
      <SeatSelectionPage />
    );

    const hPair = await screen.findByRole('gridcell', { name: /Ghế H1-H2, Ghế đôi, .*Trống/ });
    expect(screen.queryByText(/Thời gian giữ ghế:/)).not.toBeInTheDocument();

    fireEvent.click(hPair);
    expect(hPair).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText(/Thời gian giữ ghế:/)).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Giữ ghế' })[0]);
    expect(await screen.findByText(/Đã giữ ghế thành công/)).toBeVisible();
    expect(screen.getAllByText(/Thời gian giữ ghế:/).length).toBeGreaterThanOrEqual(1);

    // Deselect couple pair -> shows unsaved changes notice while hold is active
    fireEvent.click(hPair);
    expect(hPair).toHaveAttribute('aria-selected', 'false');
    expect(screen.getAllByText(/Lựa chọn ghế đã thay đổi/).length).toBeGreaterThanOrEqual(1);
  });

  it('handles hold expiration countdown and clears active hold', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async (url, init) => {
      if (url.endsWith(`/api/v1/showtimes/${SHOWTIME_ID}/seats`)) {
        return Response.json(sampleSeatMapResponse, { status: 200 });
      }
      if (url.endsWith('/api/v1/seat-holds') && init?.method === 'POST') {
        return Response.json(
          {
            data: {
              holdId: '33333333-3333-4333-8333-333333333301',
              holdToken: 'mem-hold-token',
              showtimeId: SHOWTIME_ID,
              expiresAt: new Date(Date.now() + 2000).toISOString(),
              totalAmount: 75000,
              seats: [{ id: 'seat-a1', seatCode: 'A1', seatType: 'standard', price: 75000 }],
            },
          },
          { status: 201 }
        );
      }
      return Response.json({ title: 'Not Found' }, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRoute(
      `/showtimes/${SHOWTIME_ID}/seats`,
      '/showtimes/:showtimeId/seats',
      <SeatSelectionPage />
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });

    const a1 = screen.getByRole('gridcell', { name: /Ghế A1, Ghế thường, .*Trống/ });
    fireEvent.click(a1);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Giữ ghế' })[0]);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(screen.getAllByText(/Sắp hết giờ giữ ghế:/).length).toBeGreaterThanOrEqual(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(
      screen.getByText('Thời gian giữ ghế đã hết hạn. Vui lòng chọn lại ghế.')
    ).toBeInTheDocument();
    const expiredDialog = screen.getByRole('dialog');
    expect(expiredDialog).toBeInTheDocument();
    expect(screen.getByText('Hết thời gian giữ ghế')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Đóng hộp thoại' })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Chọn lại ghế' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('switches HoldCountdown to warning state under 60 seconds', () => {
    vi.useFakeTimers();
    const expiresAt = new Date(Date.now() + 45_000).toISOString();
    render(<HoldCountdown expiresAt={expiresAt} />);
    expect(screen.getByText(/Sắp hết giờ giữ ghế: 00:45/)).toBeInTheDocument();
  });

  it('shows clear Vietnamese alert and refreshes seat map on 409 Conflict', async () => {
    let mapFetchCount = 0;
    const fetchMock = vi.fn(async (url, init) => {
      if (url.endsWith(`/api/v1/showtimes/${SHOWTIME_ID}/seats`)) {
        mapFetchCount += 1;
        return Response.json(sampleSeatMapResponse, { status: 200 });
      }
      if (url.endsWith('/api/v1/seat-holds') && init?.method === 'POST') {
        return Response.json({ title: 'Ghế A1 hiện không khả dụng', status: 409 }, { status: 409 });
      }
      return Response.json({ title: 'Not Found' }, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderRoute(
      `/showtimes/${SHOWTIME_ID}/seats`,
      '/showtimes/:showtimeId/seats',
      <SeatSelectionPage />
    );

    const a1 = await screen.findByRole('gridcell', { name: /Ghế A1, Ghế thường, .*Trống/ });
    fireEvent.click(a1);
    fireEvent.click(screen.getAllByRole('button', { name: 'Giữ ghế' })[0]);

    expect(
      await screen.findByText(
        'Ghế bạn chọn vừa có người khác giữ hoặc đặt. Sơ đồ ghế đã được làm mới.'
      )
    ).toBeVisible();
    await waitFor(() => expect(mapFetchCount).toBeGreaterThanOrEqual(2));
  });

  it('updates detail and invalidates history and the seat map only after confirmation', async () => {
    setGuestToken(BOOKING_ID, 'guest-secret-token');
    const cancelledAt = '2026-12-22T09:00:00.000Z';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: sampleBooking }))
      .mockResolvedValueOnce(
        Response.json({
          data: {
            id: BOOKING_ID,
            bookingCode: sampleBooking.bookingCode,
            status: 'cancelled',
            cancelledAt,
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const historyKey = ['booking-history', 'customer-a', 1];
    const seatMapKey = ['seat-map', SHOWTIME_ID];
    client.setQueryData(historyKey, { data: [sampleBooking] });
    client.setQueryData(seatMapKey, sampleSeatMapResponse.data);
    renderRoute(`/bookings/${BOOKING_ID}`, '/bookings/:id', <BookingDetailPage />, client);

    const cancelButton = await screen.findByRole('button', { name: 'Hủy đặt chỗ' });
    fireEvent.click(cancelButton);
    expect(screen.getByRole('dialog', { name: 'Xác nhận hủy đặt chỗ' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Giữ lại vé' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(cancelButton);

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }));
    expect(await screen.findByText('Đã hủy đơn đặt chỗ và nhả ghế thành công.')).toBeVisible();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Hủy đặt chỗ' })).toBeDisabled();
    });
    expect(screen.getByText('Đơn đặt chỗ này đã được hủy trước đó.')).toBeVisible();
    expect(client.getQueryData(['booking', BOOKING_ID])).toMatchObject({
      status: 'cancelled',
      cancelledAt,
    });
    expect(client.getQueryState(historyKey).isInvalidated).toBe(true);
    expect(client.getQueryState(seatMapKey).isInvalidated).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [cancelUrl, options] = fetchMock.mock.calls[1];
    expect(cancelUrl).toBe(`/api/v1/bookings/${BOOKING_ID}/cancel`);
    expect(options.method).toBe('POST');
    expect(options.headers.get('x-guest-token')).toBe('guest-secret-token');
  });

  it('reports the server cancellation cutoff and leaves the booking status unchanged', async () => {
    const detail = 'Chỉ có thể hủy vé trước giờ chiếu tối thiểu 60 phút';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: sampleBooking }))
      .mockResolvedValueOnce(Response.json({ detail }, { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    renderRoute(`/bookings/${BOOKING_ID}`, '/bookings/:id', <BookingDetailPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Hủy đặt chỗ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(detail);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Chờ thanh toán')).toBeVisible();
    expect(screen.queryByText('Đã hủy')).not.toBeInTheDocument();
  });
});

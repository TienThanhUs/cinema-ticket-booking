import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('renders CustomerLayout and lazy home placeholder route', async () => {
    render(
      <App
        authInitialState={{ status: 'unauthenticated', user: null, error: null }}
        disableAutoRefresh
      />
    );
    expect(await screen.findByText('Cinema Ticket Booking')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Phim đang chiếu' })).toBeInTheDocument();
  });

  it('opens the actual lookup page from desktop and mobile navigation and preserves both URLs', async () => {
    // Keep loading the real route module outside the navigation assertion timeout.
    await import('../src/features/checkout/lookup.jsx');
    render(
      <App
        authInitialState={{ status: 'unauthenticated', user: null, error: null }}
        disableAutoRefresh
      />
    );

    const lookupInput = () => screen.findByLabelText('Mã đặt chỗ');
    const navigateTo = (path) => {
      act(() => {
        window.history.pushState({}, '', path);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    };

    const desktopNav = screen.getByRole('navigation', { name: 'Điều hướng chính phải' });
    fireEvent.click(within(desktopNav).getByRole('link', { name: 'Tra cứu vé' }));
    expect(await lookupInput()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /CINEMA VN/ }));
    expect(await screen.findByRole('heading', { name: 'Phim đang chiếu' })).toBeInTheDocument();

    const mobileNav = screen.getByRole('navigation', { name: 'Điều hướng nhanh di động' });
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Tra cứu vé' }));
    expect(await lookupInput()).toBeInTheDocument();

    navigateTo('/booking-lookup');
    expect(await lookupInput()).toBeInTheDocument();

    navigateTo('/tickets/lookup');
    expect(await lookupInput()).toBeInTheDocument();
    expect(window.location.pathname).toBe('/booking-lookup');
  });

  it('opens the public schedule and follows its real seat-selection route', async () => {
    const id = '11111111-1111-4111-8111-111111111101';
    const showtime = {
      id,
      movieTitle: 'Đào, Phở và Piano',
      cinemaName: 'CGV Vincom Đồng Khởi',
      roomName: 'Phòng IMAX 01',
      format: 'imax',
      startsAt: '2026-12-20T12:30:00Z',
    };
    const fetchMock = vi.fn(async (path) => {
      const { pathname } = new URL(path, 'http://localhost');
      if (pathname === '/api/v1/cinemas')
        return Response.json({ data: [], meta: { totalPages: 1 } });
      if (pathname === '/api/v1/showtimes')
        return Response.json({ data: [showtime], meta: { totalPages: 1 } });
      if (pathname === `/api/v1/showtimes/${id}/seats`) {
        return Response.json({ data: { showtime, seats: [], meta: {} } });
      }
      return Response.json({ title: 'Not Found' }, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <App
        authInitialState={{ status: 'unauthenticated', user: null, error: null }}
        disableAutoRefresh
      />
    );
    act(() => {
      window.history.pushState({}, '', '/showtimes');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    fireEvent.click(await screen.findByRole('link', { name: /Chọn ghế Đào, Phở và Piano/ }));
    expect(await screen.findByText(/Chưa có dữ liệu ghế cho suất chiếu này/)).toBeVisible();
    expect(window.location.pathname).toBe(`/showtimes/${id}/seats`);
    expect(
      fetchMock.mock.calls.some(([path]) => path.endsWith(`/api/v1/showtimes/${id}/seats`))
    ).toBe(true);
  });
});

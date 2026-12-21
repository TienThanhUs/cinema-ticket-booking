import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PublicShowtimesPage from '../src/features/showtimes/pages/PublicShowtimesPage.jsx';

const cinemaId = '22222222-2222-4222-8222-222222222401';
const showtimeId = '11111111-1111-4111-8111-111111111101';
const cinema = { id: cinemaId, name: 'CGV Vincom Đồng Khởi' };
const sample = {
  id: showtimeId,
  movieTitle: 'Đào, Phở và Piano',
  cinemaId,
  cinemaName: cinema.name,
  roomName: 'Phòng IMAX 01',
  format: 'imax',
  startsAt: '2026-12-20T12:30:00.000Z',
};

function response(data, totalPages = 1) {
  return Response.json({ data, meta: { totalPages } });
}

function mockApi(showtimes, cinemas = () => response([cinema])) {
  const fetchMock = vi.fn(async (path) => {
    const url = new URL(path, 'http://localhost');
    if (url.pathname === '/api/v1/cinemas') return cinemas(url.searchParams);
    if (url.pathname === '/api/v1/showtimes') return showtimes(url.searchParams);
    throw new Error(`Unexpected endpoint ${url.pathname}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function SeatRoute() {
  return <div>Chọn ghế cho {useParams().showtimeId}</div>;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/showtimes']}>
        <Routes>
          <Route path="/showtimes" element={<PublicShowtimesPage />} />
          <Route path="/showtimes/:showtimeId/seats" element={<SeatRoute />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Public showtimes', () => {
  it('loads every cinema page and sends combined server filters, then clears them', async () => {
    const otherCinema = { id: '22222222-2222-4222-8222-222222222402', name: 'CGV Sư Vạn Hạnh' };
    const fetchMock = mockApi(
      (params) => response(params.get('format') === '3d' ? [] : [sample]),
      (params) => response(params.get('page') === '1' ? [otherCinema] : [cinema], 2)
    );
    renderPage();
    await screen.findByRole('option', { name: cinema.name });
    await screen.findByRole('heading', { name: sample.movieTitle });
    fireEvent.change(screen.getByLabelText('Cụm rạp'), { target: { value: cinemaId } });
    fireEvent.change(screen.getByLabelText('Ngày chiếu'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText('Định dạng'), { target: { value: '3d' } });
    expect(await screen.findByText('Không có suất chiếu phù hợp')).toBeVisible();
    const queries = fetchMock.mock.calls.map(([path]) => new URL(path, 'http://localhost'));
    expect(
      queries.some(
        ({ searchParams: p }) =>
          p.get('cinemaId') === cinemaId &&
          p.get('dateFrom') === '2026-12-20' &&
          p.get('dateTo') === '2026-12-20' &&
          p.get('format') === '3d'
      )
    ).toBe(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa bộ lọc' })[0]);
    expect(await screen.findByRole('heading', { name: sample.movieTitle })).toBeVisible();
    for (const label of ['Cụm rạp', 'Ngày chiếu', 'Định dạng', 'Khung giờ']) {
      expect(screen.getByLabelText(label)).toHaveValue('');
    }
  });

  it('waits for subsequent pages, filters Vietnam time and navigates using the matching ID', async () => {
    let finishPage;
    const nextPage = new Promise((resolve) => {
      finishPage = resolve;
    });
    const fetchMock = mockApi((params) =>
      params.get('page') === '1'
        ? response(
            [{ ...sample, id: 'other', movieTitle: 'Mai', startsAt: '2026-12-20T04:59:00Z' }],
            2
          )
        : nextPage
    );
    renderPage();
    fireEvent.change(screen.getByLabelText('Khung giờ'), { target: { value: 'evening' } });
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([path]) => path.includes('page=2') && path.includes('/showtimes?')
        )
      ).toBe(true)
    );
    expect(screen.getByText('Đang tải lịch chiếu…')).toBeVisible();
    expect(screen.queryByText('Không có suất chiếu phù hợp')).not.toBeInTheDocument();
    finishPage(response([sample], 2));
    const link = await screen.findByRole('link', { name: /Chọn ghế Đào, Phở và Piano/ });
    expect(screen.getByText('19:30')).toBeVisible();
    expect(screen.getByText('20/12/2026')).toBeVisible();
    expect(screen.queryByText('Mai')).not.toBeInTheDocument();
    expect(link).toHaveAttribute('href', `/showtimes/${showtimeId}/seats`);
    fireEvent.click(link);
    expect(await screen.findByText(`Chọn ghế cho ${showtimeId}`)).toBeVisible();
  });

  it.each([
    ['2026-12-19T17:00:00Z', 'morning', '00:00'],
    ['2026-12-20T04:59:59Z', 'morning', '11:59'],
    ['2026-12-20T05:00:00Z', 'afternoon', '12:00'],
    ['2026-12-20T10:59:59Z', 'afternoon', '17:59'],
    ['2026-12-20T11:00:00Z', 'evening', '18:00'],
    ['2026-12-20T16:59:59Z', 'evening', '23:59'],
  ])('classifies %s in exactly one Vietnam time range', async (startsAt, range, time) => {
    mockApi(() => response([{ ...sample, startsAt }]));
    renderPage();
    await screen.findByText(time);
    for (const choice of ['morning', 'afternoon', 'evening']) {
      fireEvent.change(screen.getByLabelText('Khung giờ'), { target: { value: choice } });
      if (choice === range) expect(screen.getByText(time)).toBeVisible();
      else expect(screen.getByText('Không có suất chiếu phù hợp')).toBeVisible();
    }
  });

  it('reports a later-page failure and retries instead of showing partial results', async () => {
    let fail = true;
    mockApi((params) => {
      if (params.get('page') === '1') return response([], 2);
      return fail
        ? Response.json({ title: 'Unavailable' }, { status: 503 })
        : response([sample], 2);
    });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải lịch chiếu.');
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('heading', { name: sample.movieTitle })).toBeVisible();
  });
});

import { createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Component as Lookup } from '../src/features/checkout/lookup.jsx';
import { Component as Admin } from '../src/features/checkout/concessions-admin.jsx';
import { cartReducer, priceSelection } from '../src/features/checkout/cart.js';

function show(Component) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{createElement(Component)}</MemoryRouter>
    </QueryClientProvider>
  );
}
const item = { id: 'popcorn', name: 'Bắp rang bơ', price: 45000, active: true };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('checkout components', () => {
  it('shows lookup field and server validation errors', async () => {
    const fetch = vi.fn(async () => Response.json({ title: 'Không tìm thấy vé' }, { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    show(Lookup);
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu' }));
    expect(await screen.findByText('Mã đặt chỗ không hợp lệ')).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Mã đặt chỗ'), { target: { value: 'm'.repeat(22) } });
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu' }));
    expect(await screen.findByText('Không tìm thấy vé')).toBeVisible();
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ code: 'm'.repeat(22) });
  });

  it.each([
    ['confirmed', 'Vé đã xác nhận'],
    ['pending', 'Đang chờ thanh toán'],
    ['expired', 'Đã hết hạn'],
    ['cancelled', 'Đã hủy'],
  ])('renders the %s booking status as %s', async (status, expectedLabel) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          data: {
            movieTitle: 'Phim kiểm thử',
            cinemaName: 'Rạp kiểm thử',
            startsAt: '2026-12-14T10:00:00.000Z',
            seats: ['A1', 'A2'],
            status,
            maskedEmail: 'g***@example.test',
          },
        })
      )
    );
    show(Lookup);
    fireEvent.change(screen.getByLabelText('Mã đặt chỗ'), {
      target: { value: 'm'.repeat(22) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu' }));

    expect(await screen.findByRole('heading', { name: expectedLabel })).toBeVisible();
  });

  it('renders a management table and displays save errors', async () => {
    const fetch = vi.fn(async (_url, request) =>
      request?.method === 'POST'
        ? Response.json({ title: 'Không thể lưu món' }, { status: 409 })
        : Response.json({ data: [item], meta: { total: 1, page: 1, pageSize: 20 } })
    );
    vi.stubGlobal('fetch', fetch);
    show(Admin);
    expect(await screen.findByRole('rowheader', { name: item.name })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm món' }));
    fireEvent.change(screen.getByLabelText('Tên món'), { target: { value: 'Món mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu món' }));
    expect(await screen.findByText('Không thể lưu món')).toBeVisible();
  });
});

describe('checkout cart reducer', () => {
  it.each([
    [0, 0],
    [1, 1],
    [20, 20],
    [21, 20],
    [-1, 0],
    ['2', 2],
    [1.5, 0],
    ['invalid', 0],
  ])('sets quantity %s to %s', (quantity, expected) => {
    const draft = cartReducer({}, { type: 'quantity', id: item.id, quantity });
    expect(draft[item.id]).toBe(expected);
  });
  it('prices only available items without mutating the draft', () => {
    const draft = Object.freeze({ [item.id]: 2, unavailable: 3 });
    expect(priceSelection(draft, [item])).toEqual([
      { concessionId: item.id, quantity: 2, subtotal: 90000 },
    ]);
  });
});

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AssistantWidget from '../src/features/assistant/AssistantWidget.jsx';

function renderWidget() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AssistantWidget />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('AssistantWidget', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('opens chat panel, validates empty input, and displays grounded showtime links', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        data: {
          reply: 'Bạn có thể xem suất IMAX lúc 19:30.',
          mode: 'gemini',
          suggestions: [
            {
              id: '11111111-1111-4111-8111-111111111101',
              movieTitle: 'Đào, Phở và Piano (IMAX)',
              cinemaName: 'CGV Vincom Đồng Khởi',
              screenName: 'Phòng IMAX 01',
              format: 'imax',
              startsAt: '2026-12-24T12:30:00.000Z',
              minPrice: 125000,
            },
          ],
        },
      }),
    });

    renderWidget();

    fireEvent.click(screen.getByRole('button', { name: 'Mở Trợ lý Cinema AI' }));
    expect(screen.getByRole('dialog', { name: 'Trợ lý gợi ý suất chiếu AI' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vui lòng nhập câu hỏi');

    fireEvent.change(screen.getByLabelText('Câu hỏi cho trợ lý AI'), {
      target: { value: 'Tối nay có suất IMAX nào không?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));

    await waitFor(() => {
      expect(screen.getByText('Bạn có thể xem suất IMAX lúc 19:30.')).toBeInTheDocument();
    });
    const link = screen.getByRole('link', { name: /Chọn ghế/i });
    expect(link).toHaveAttribute('href', '/showtimes/11111111-1111-4111-8111-111111111101/seats');
  });
});

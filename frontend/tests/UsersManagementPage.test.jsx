import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/features/auth/AuthContext';
import UsersManagementPage from '../src/features/users/pages/UsersManagementPage';

const MOCK_USERS = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    email: 'admin@cinema.vn',
    fullName: 'Quản Trị Viên',
    phone: null,
    role: 'admin',
    cinemaId: null,
    isActive: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    email: 'staff@cinema.vn',
    fullName: 'Nhân Viên A',
    phone: '0912345678',
    role: 'staff',
    cinemaId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    isActive: true,
    createdAt: '2026-12-02T08:00:00.000Z',
  },
];

function renderUsersPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        initialState={{
          status: 'authenticated',
          user: MOCK_USERS[0],
          error: null,
        }}
        disableAutoRefresh
      >
        <MemoryRouter>
          <UsersManagementPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('UsersManagementPage component', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders user table and requires confirmation dialog before locking an account', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).includes('/api/v1/admin/cinemas')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                name: 'CGV Vincom Đồng Khởi',
                city: 'TP.HCM',
              },
            ],
            meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (init?.method === 'PATCH') {
        return new Response(JSON.stringify({ data: { ...MOCK_USERS[1], isActive: false } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          data: MOCK_USERS,
          meta: { page: 1, pageSize: 10, total: 2, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    renderUsersPage();

    expect(await screen.findByText('Nhân Viên A')).toBeInTheDocument();
    expect(screen.getByText('staff@cinema.vn')).toBeInTheDocument();

    // Click "Khóa" on staff row (admin self-lock button is disabled)
    const lockButtons = screen.getAllByRole('button', { name: /Khóa/ });
    const enabledLockBtn = lockButtons.find((btn) => !btn.disabled);
    fireEvent.click(enabledLockBtn);

    // Confirmation dialog must appear
    expect(await screen.findByText('Xác nhận khóa tài khoản')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận khóa' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/v1/users/${MOCK_USERS[1].id}`),
        expect.objectContaining({ method: 'PATCH' })
      );
    });
  });
});

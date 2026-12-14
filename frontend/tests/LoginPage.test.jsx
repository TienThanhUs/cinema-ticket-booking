import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/features/auth/AuthContext';
import LoginPage from '../src/features/auth/pages/LoginPage';

function renderLogin() {
  return render(
    <AuthProvider
      initialState={{ status: 'unauthenticated', user: null, error: null }}
      disableAutoRefresh
    >
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Trang chủ thành công</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('LoginPage component', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows Vietnamese client-side Zod validation errors on empty submit', async () => {
    renderLogin();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByText('Địa chỉ email không hợp lệ')).toBeInTheDocument();
    expect(await screen.findByText('Vui lòng nhập mật khẩu')).toBeInTheDocument();
  });

  it('displays server error message when login API returns 401', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          title: 'Đăng nhập thất bại',
          detail: 'Email hoặc mật khẩu không chính xác.',
          code: 'INVALID_CREDENTIALS',
        }),
        { status: 401, headers: { 'Content-Type': 'application/problem+json' } }
      )
    );

    renderLogin();

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'tien@cinema.vn' } });
    fireEvent.change(screen.getByLabelText(/Mật khẩu/i, { selector: 'input' }), {
      target: { value: 'WrongPass1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByText('Email hoặc mật khẩu không chính xác.')).toBeInTheDocument();
  });

  it('navigates to home page on successful customer login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            accessToken: 'fake-jwt-in-memory',
            expiresIn: 900,
            user: {
              id: '11111111-1111-4111-8111-111111111111',
              email: 'customer@cinema.vn',
              fullName: 'Khách Hàng A',
              role: 'customer',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    renderLogin();

    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'customer@cinema.vn' },
    });
    fireEvent.change(screen.getByLabelText(/Mật khẩu/i, { selector: 'input' }), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => {
      expect(screen.getByText('Trang chủ thành công')).toBeInTheDocument();
    });
  });
});

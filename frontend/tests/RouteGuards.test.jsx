import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../src/features/auth/AuthContext';
import { GuestOnly, RequireAuth, RequireRole } from '../src/features/auth/RouteGuards';

function renderWithAuth(initialEntries, authState) {
  return render(
    <AuthProvider initialState={authState} disableAutoRefresh>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/" element={<div>Trang chủ</div>} />
          <Route
            path="/login"
            element={
              <GuestOnly>
                <div>Form Đăng nhập</div>
              </GuestOnly>
            }
          />
          <Route
            path="/profile"
            element={
              <RequireAuth>
                <div>Trang Hồ sơ</div>
              </RequireAuth>
            }
          />
          <Route
            path="/admin/users"
            element={
              <RequireRole allowedRoles={['admin']}>
                <div>Quản lý người dùng</div>
              </RequireRole>
            }
          />
          <Route path="/admin/reports" element={<div>Trang Thống kê</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('RouteGuards', () => {
  it('redirects unauthenticated users from RequireAuth to /login', () => {
    renderWithAuth(['/profile'], { status: 'unauthenticated', user: null, error: null });
    expect(screen.getByText('Form Đăng nhập')).toBeInTheDocument();
  });

  it('renders protected content for authenticated user in RequireAuth', () => {
    renderWithAuth(['/profile'], {
      status: 'authenticated',
      user: { id: 'u1', role: 'customer', fullName: 'Khách A' },
      error: null,
    });
    expect(screen.getByText('Trang Hồ sơ')).toBeInTheDocument();
  });

  it('renders 403 Forbidden screen when customer accesses admin route', () => {
    renderWithAuth(['/admin/users'], {
      status: 'authenticated',
      user: { id: 'u1', role: 'customer', fullName: 'Khách A' },
      error: null,
    });
    expect(screen.getByText(/403 — Không có quyền truy cập/)).toBeInTheDocument();
  });

  it('allows admin to access RequireRole admin route', () => {
    renderWithAuth(['/admin/users'], {
      status: 'authenticated',
      user: { id: 'a1', role: 'admin', fullName: 'Admin' },
      error: null,
    });
    expect(screen.getByText('Quản lý người dùng')).toBeInTheDocument();
  });

  it('redirects authenticated admin away from GuestOnly /login to /admin/reports', () => {
    renderWithAuth(['/login'], {
      status: 'authenticated',
      user: { id: 'a1', role: 'admin', fullName: 'Admin' },
      error: null,
    });
    expect(screen.getByText('Trang Thống kê')).toBeInTheDocument();
  });
});

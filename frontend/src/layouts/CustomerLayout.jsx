import { Suspense, lazy, useState } from 'react';
import {
  CalendarClock,
  Film,
  Home,
  LogOut,
  Menu,
  ShieldCheck,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';
import { useAuthActions, useAuthState } from '@/features/auth/useAuth';
import { cn } from '@/lib/utils';

const LEFT_NAV = [
  { to: '/', label: 'Phim', end: true },
  { to: '/showtimes', label: 'Lịch chiếu' },
];

const RIGHT_NAV = [{ to: '/booking-lookup', label: 'Tra cứu vé' }];
const AssistantWidget = lazy(() => import('@/features/assistant/AssistantWidget'));

const FOOTER_LINKS = [
  'Câu hỏi thường gặp',
  'Chính sách hoạt động',
  'Chính sách thanh toán',
  'Chính sách hủy vé',
  'Điều khoản sử dụng',
  'Chính sách bảo mật',
];

const ADMIN_ROLES = ['staff', 'manager', 'admin'];

export default function CustomerLayout() {
  const { status, user } = useAuthState();
  const { logout } = useAuthActions();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const hideMobileBottomNav =
    /^\/showtimes\/[^/]+\/seats/.test(pathname) || pathname.startsWith('/checkout');

  const isAuthenticated = status === 'authenticated' && Boolean(user);
  const canAccessAdmin = isAuthenticated && ADMIN_ROLES.includes(user.role);
  const adminHome = user?.role === 'staff' ? '/admin/checkin' : '/admin/reports';

  async function handleLogout() {
    await logout();
    setMobileMenuOpen(false);
    navigate('/');
  }

  const desktopLinkClass = ({ isActive }) =>
    cn(
      'relative inline-flex h-20 items-center px-3 text-sm font-medium tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
      isActive
        ? 'text-white after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-white'
        : 'text-neutral-400 hover:text-white'
    );

  const mobileBottomClass = ({ isActive }) =>
    cn(
      'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
      isActive ? 'bg-[#0D0D0D] text-white' : 'bg-white text-neutral-600 hover:text-black'
    );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-black focus:outline-none focus:ring-2 focus:ring-black"
      >
        Chuyển đến nội dung chính
      </a>
      {/* AEON Beta-inspired #0D0D0D 80px editorial header with center-anchored brand */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0D0D0D] text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 md:h-20 lg:px-8">
          {/* Desktop Left Nav */}
          <nav
            aria-label="Điều hướng chính trái"
            className="hidden flex-1 items-center gap-4 md:flex"
          >
            {LEFT_NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={desktopLinkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Center-Anchored Brand Wordmark */}
          <Link
            to="/"
            className="flex flex-col items-start md:items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span className="text-lg font-black uppercase tracking-[0.18em] text-white md:text-xl">
              CINEMA VN
            </span>
            <span className="text-[10px] font-medium tracking-[0.22em] text-neutral-400 uppercase">
              Cinema Ticket Booking
            </span>
          </Link>

          {/* Desktop Right Nav + Auth Utilities */}
          <div className="hidden flex-1 items-center justify-end gap-3 md:flex">
            <nav aria-label="Điều hướng chính phải" className="flex items-center gap-2">
              {RIGHT_NAV.map((item) => (
                <NavLink key={item.to} to={item.to} className={desktopLinkClass}>
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <span className="h-4 w-px bg-white/20" aria-hidden="true" />

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                {canAccessAdmin && (
                  <Link
                    to={adminHome}
                    className={buttonClasses({ variant: 'outlineLight', size: 'sm' })}
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Quản trị
                  </Link>
                )}
                <Link
                  to="/profile"
                  className="inline-flex min-h-10 items-center gap-1.5 px-2.5 text-sm font-medium text-neutral-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <User className="h-4 w-4" aria-hidden="true" />
                  <span className="max-w-28 truncate">{user.fullName}</span>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  className="text-neutral-300 hover:bg-white/10 hover:text-white"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Thoát
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className={buttonClasses({
                    variant: 'ghost',
                    size: 'sm',
                    className: 'text-neutral-200 hover:bg-white/10 hover:text-white',
                  })}
                >
                  Đăng nhập
                </Link>
                <Link to="/register" className={buttonClasses({ variant: 'invert', size: 'sm' })}>
                  Đăng ký
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:hidden"
            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-customer-drawer"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? (
              <X className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Menu className="h-6 w-6" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            id="mobile-customer-drawer"
            className="border-t border-white/10 bg-[#0D0D0D] px-4 pb-5 pt-3 md:hidden"
          >
            {isAuthenticated ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-white/10 pb-3 text-sm">
                  <span className="truncate font-semibold text-white">{user.fullName}</span>
                  <Badge variant="outline" className="border-white/40 bg-transparent text-white">
                    {user.role}
                  </Badge>
                </div>
                {canAccessAdmin && (
                  <Link
                    to={adminHome}
                    onClick={() => setMobileMenuOpen(false)}
                    className={buttonClasses({
                      variant: 'outlineLight',
                      className: 'w-full justify-start',
                    })}
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Khu vực quản trị
                  </Link>
                )}
                <Link
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonClasses({
                    variant: 'ghost',
                    className: 'w-full justify-start text-white hover:bg-white/10',
                  })}
                >
                  <User className="h-4 w-4" aria-hidden="true" />
                  Hồ sơ cá nhân
                </Link>
                <Button
                  variant="ghost"
                  onClick={handleLogout}
                  className="w-full justify-start text-[#FA6E66] hover:bg-white/10"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Đăng xuất
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonClasses({ variant: 'outlineLight', className: 'w-full' })}
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonClasses({ variant: 'invert', className: 'w-full' })}
                >
                  Đăng ký
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        className="mx-auto min-h-[85vh] w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12 lg:px-8"
      >
        <Outlet />
      </main>

      {/* AEON Beta-inspired #000000 Editorial Footer */}
      <footer className="bg-black pb-20 pt-14 text-white md:pb-10">
        <div className="mx-auto flex max-w-5xl flex-col items-center px-4 text-center">
          <ul className="flex flex-col items-center gap-3 text-sm text-neutral-300">
            {FOOTER_LINKS.map((label) => (
              <li key={label}>
                <span className="transition-colors hover:text-white">{label}</span>
              </li>
            ))}
          </ul>

          <p className="mt-8 text-xs tracking-wider text-neutral-400 uppercase">
            Múi giờ Asia/Ho_Chi_Minh · Tiền tệ VND
          </p>

          <div
            aria-hidden="true"
            className="mt-10 select-none text-4xl font-black tracking-[0.22em] text-white sm:text-6xl md:text-7xl"
          >
            CINEMA VN
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (hidden on focused seat/checkout steps) */}
      {!hideMobileBottomNav && (
        <nav
          aria-label="Điều hướng nhanh di động"
          className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-white md:hidden"
        >
          <NavLink to="/" end className={mobileBottomClass}>
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Trang chủ</span>
          </NavLink>
          <NavLink to="/showtimes" className={mobileBottomClass}>
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            <span>Lịch chiếu</span>
          </NavLink>
          <NavLink to="/booking-lookup" className={mobileBottomClass}>
            <Ticket className="h-4 w-4" aria-hidden="true" />
            <span>Tra cứu vé</span>
          </NavLink>
          <NavLink to={isAuthenticated ? '/profile' : '/login'} className={mobileBottomClass}>
            {isAuthenticated ? (
              <User className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Film className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isAuthenticated ? 'Tài khoản' : 'Đăng nhập'}</span>
          </NavLink>
        </nav>
      )}

      {!hideMobileBottomNav && (
        <Suspense fallback={null}>
          <AssistantWidget />
        </Suspense>
      )}
    </div>
  );
}

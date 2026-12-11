import { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CalendarClock,
  DoorOpen,
  Film,
  LogOut,
  Menu,
  Popcorn,
  QrCode,
  Receipt,
  Tags,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuthActions, useAuthState } from '@/features/auth/useAuth';
import { cn } from '@/lib/utils';

const ADMIN_NAV_ITEMS = [
  { to: '/admin/reports', label: 'Thống kê', icon: BarChart3, roles: ['admin', 'manager'] },
  {
    to: '/admin/checkin',
    label: 'Soát vé (Check-in)',
    icon: QrCode,
    roles: ['admin', 'manager', 'staff'],
  },
  { to: '/admin/showtimes', label: 'Suất chiếu', icon: CalendarClock, roles: ['admin', 'manager'] },
  { to: '/admin/bookings', label: 'Đặt chỗ', icon: Receipt, roles: ['admin', 'manager'] },
  { to: '/admin/movies', label: 'Phim', icon: Film, roles: ['admin'] },
  { to: '/admin/cinemas', label: 'Cụm rạp', icon: Building2, roles: ['admin'] },
  { to: '/admin/rooms', label: 'Phòng chiếu', icon: DoorOpen, roles: ['admin'] },
  { to: '/admin/pricing', label: 'Bảng giá', icon: Tags, roles: ['admin'] },
  { to: '/admin/concessions', label: 'Bắp nước', icon: Popcorn, roles: ['admin'] },
  { to: '/admin/users', label: 'Người dùng', icon: Users, roles: ['admin'] },
];

const ROLE_LABELS = {
  admin: 'Quản trị viên',
  manager: 'Quản lý rạp',
  staff: 'Nhân viên rạp',
};

export default function AdminLayout() {
  const { user } = useAuthState();
  const { logout } = useAuthActions();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleNav = ADMIN_NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen bg-[#F3F4F6] text-foreground">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Menu quản trị"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-white/10 bg-[#0D0D0D] text-white transition-transform md:static md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-5">
          <Link to="/admin/reports" className="flex flex-col">
            <span className="text-base font-black tracking-[0.18em] text-white uppercase">
              CINEMA VN
            </span>
            <span className="text-[10px] tracking-[0.2em] text-neutral-400 uppercase">
              Quản trị hệ thống
            </span>
          </Link>
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center text-neutral-300 hover:bg-white/10 md:hidden"
            aria-label="Đóng thanh bên"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 items-center gap-3 px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
                    isActive
                      ? 'bg-white text-black font-bold'
                      : 'text-neutral-300 hover:bg-white/10 hover:text-white'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-white/10 p-3">
          <Link
            to="/"
            className="flex min-h-10 items-center gap-2 px-3.5 text-sm text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Về trang đặt vé
          </Link>
          <Button
            variant="ghost"
            onClick={handleLogout}
            className="w-full justify-start px-3.5 text-[#FA6E66] hover:bg-white/10 hover:text-[#FA6E66]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Đăng xuất
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-20 items-center justify-between border-b border-border bg-white px-4 sm:px-6">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center border border-foreground text-foreground hover:bg-muted md:hidden"
            aria-label="Mở menu quản trị"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="ml-auto flex items-center gap-3">
            {user && (
              <>
                <div className="text-right">
                  <p className="text-sm font-semibold text-foreground">{user.fullName}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
                <Badge variant="default">{ROLE_LABELS[user.role] || user.role}</Badge>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Pencil, Plus, Search, Unlock } from 'lucide-react';
import { formatDate } from '@cinema/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuthState } from '@/features/auth/useAuth';
import { apiFetch } from '@/lib/api';
import { useDebounce } from '@/lib/useDebounce';
import UserFormDialog from '../UserFormDialog';

const ROLE_LABELS = {
  admin: 'Quản trị viên',
  manager: 'Quản lý rạp',
  staff: 'Nhân viên rạp',
  customer: 'Khách hàng',
};

export default function UsersManagementPage() {
  const { user: currentUser } = useAuthState();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [confirmToggleUser, setConfirmToggleUser] = useState(null);
  const [actionBanner, setActionBanner] = useState(null);

  const debouncedSearch = useDebounce(search.trim(), 300);

  const queryParams = new URLSearchParams({
    page: String(page),
    pageSize: '10',
    sort: 'createdAt',
    order: 'desc',
  });
  if (debouncedSearch) queryParams.set('q', debouncedSearch);
  if (roleFilter) queryParams.set('role', roleFilter);
  if (activeFilter) queryParams.set('isActive', activeFilter);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['users', { page, search: debouncedSearch, roleFilter, activeFilter }],
    queryFn: () => apiFetch(`/api/v1/users?${queryParams.toString()}`),
  });

  const { data: cinemasRes } = useQuery({
    queryKey: ['admin-cinemas-options'],
    queryFn: () => apiFetch('/api/v1/admin/cinemas?pageSize=100'),
    staleTime: 5 * 60_000,
  });

  const cinemas = cinemasRes?.data || [];
  const cinemaNameById = new Map(cinemas.map((c) => [c.id, c.name]));

  const createMutation = useMutation({
    mutationFn: (payload) =>
      apiFetch('/api/v1/users', {
        method: 'POST',
        body: payload,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setActionBanner({ type: 'success', text: 'Đã tạo tài khoản người dùng mới.' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      apiFetch(`/api/v1/users/${id}`, {
        method: 'PATCH',
        body: payload,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setActionBanner({ type: 'success', text: 'Đã cập nhật thông tin người dùng.' });
    },
  });

  async function handleConfirmToggleActive() {
    if (!confirmToggleUser) return;
    try {
      await updateMutation.mutateAsync({
        id: confirmToggleUser.id,
        payload: { isActive: !confirmToggleUser.isActive },
      });
      setConfirmToggleUser(null);
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err?.detail || 'Không thể thay đổi trạng thái tài khoản.',
      });
      setConfirmToggleUser(null);
    }
  }

  const users = data?.data || [];
  const meta = data?.meta || { page: 1, pageSize: 10, total: 0, totalPages: 1 };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-foreground pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Quản trị hệ thống
          </p>
          <h1 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-3xl">
            Quản lý người dùng
          </h1>
        </div>
        <Button
          onClick={() => {
            setEditingUser(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo tài khoản
        </Button>
      </div>

      {actionBanner && (
        <Alert variant={actionBanner.type === 'error' ? 'destructive' : 'success'}>
          <AlertDescription>{actionBanner.text}</AlertDescription>
        </Alert>
      )}

      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search
                className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                aria-label="Tìm kiếm người dùng"
                placeholder="Tìm theo tên, email hoặc số điện thoại..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <Select
              aria-label="Lọc theo vai trò"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả vai trò</option>
              <option value="customer">Khách hàng</option>
              <option value="staff">Nhân viên rạp</option>
              <option value="manager">Quản lý rạp</option>
              <option value="admin">Quản trị viên</option>
            </Select>

            <Select
              aria-label="Lọc theo trạng thái"
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="true">Đang hoạt động</option>
              <option value="false">Đã khóa</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table Area with 4 states */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-6" aria-busy="true">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : isError ? (
            <div className="p-6">
              <Alert variant="destructive">
                <AlertTitle>Không thể tải danh sách người dùng</AlertTitle>
                <AlertDescription className="mt-2 flex items-center justify-between gap-4">
                  <span>{error?.detail || 'Vui lòng thử lại sau.'}</span>
                  <Button variant="outline" size="sm" onClick={() => refetch()}>
                    Thử lại
                  </Button>
                </AlertDescription>
              </Alert>
            </div>
          ) : users.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-semibold text-foreground">Không tìm thấy người dùng phù hợp</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc vai trò.
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Họ và tên</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Vai trò</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Ngày tạo</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => {
                    const isSelf = currentUser && String(currentUser.id) === String(u.id);
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">{u.fullName}</TableCell>
                        <TableCell>{u.email}</TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <Badge variant="outline">{ROLE_LABELS[u.role] || u.role}</Badge>
                            {u.cinemaId && (
                              <span className="text-xs text-muted-foreground">
                                {cinemaNameById.get(u.cinemaId) || u.cinemaId}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={u.isActive ? 'success' : 'destructive'}>
                            {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {u.createdAt ? formatDate(u.createdAt) : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingUser(u);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Sửa
                            </Button>
                            <Button
                              variant={u.isActive ? 'destructive' : 'secondary'}
                              size="sm"
                              disabled={isSelf}
                              onClick={() => setConfirmToggleUser(u)}
                            >
                              {u.isActive ? (
                                <>
                                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                  Khóa
                                </>
                              ) : (
                                <>
                                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                                  Mở khóa
                                </>
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <div className="flex items-center justify-between border-t border-border px-6 py-4 text-sm">
                <p className="text-muted-foreground">
                  Trang <strong>{meta.page}</strong> / {meta.totalPages} · Tổng{' '}
                  <strong>{meta.total}</strong> tài khoản
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <UserFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        user={editingUser}
        cinemas={cinemas}
        onSubmitUser={(payload) =>
          editingUser
            ? updateMutation.mutateAsync({ id: editingUser.id, payload })
            : createMutation.mutateAsync(payload)
        }
      />

      {/* Confirmation Dialog for locking/unlocking account */}
      <Dialog
        open={Boolean(confirmToggleUser)}
        onOpenChange={(open) => {
          if (!open) setConfirmToggleUser(null);
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {confirmToggleUser?.isActive ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản'}
          </DialogTitle>
          <DialogDescription>
            {confirmToggleUser?.isActive
              ? `Bạn có chắc muốn khóa tài khoản ${confirmToggleUser?.email}? Toàn bộ phiên đăng nhập hiện tại của người dùng này sẽ bị thu hồi ngay lập tức.`
              : `Bạn có chắc muốn mở khóa tài khoản ${confirmToggleUser?.email}?`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setConfirmToggleUser(null)}>
            Hủy
          </Button>
          <Button
            variant={confirmToggleUser?.isActive ? 'destructive' : 'default'}
            disabled={updateMutation.isPending}
            onClick={handleConfirmToggleActive}
          >
            {updateMutation.isPending
              ? 'Đang xử lý...'
              : confirmToggleUser?.isActive
                ? 'Xác nhận khóa'
                : 'Xác nhận mở khóa'}
          </Button>
        </DialogFooter>
      </Dialog>
    </section>
  );
}

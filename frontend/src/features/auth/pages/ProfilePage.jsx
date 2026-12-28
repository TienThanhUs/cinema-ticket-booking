import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { changePasswordSchema, updateProfileSchema } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthActions, useAuthState } from '@/features/auth/useAuth';
import { BookingHistory } from '@/features/bookings/components/BookingHistory';
import { apiFetch } from '@/lib/api';

export default function ProfilePage() {
  const { user } = useAuthState();
  const { updateUser, logout } = useAuthActions();
  const navigate = useNavigate();
  const [profileSuccess, setProfileSuccess] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  const profileForm = useForm({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      fullName: user?.fullName || '',
      phone: user?.phone || '',
    },
  });

  const passwordForm = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
    },
  });

  async function onUpdateProfile(values) {
    setProfileSuccess('');
    try {
      const res = await apiFetch('/api/v1/auth/me', {
        method: 'PATCH',
        body: values,
      });
      updateUser(res.data);
      setProfileSuccess('Đã cập nhật thông tin hồ sơ thành công.');
    } catch (err) {
      profileForm.setError('root.server', {
        type: 'server',
        message: err?.detail || 'Không thể cập nhật hồ sơ.',
      });
    }
  }

  async function onChangePassword(values) {
    setPasswordSuccess('');
    try {
      const res = await apiFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: values,
      });
      setPasswordSuccess(
        res?.data?.message || 'Đổi mật khẩu thành công. Đang chuyển về trang đăng nhập...'
      );
      passwordForm.reset();
      await logout();
      navigate('/login');
    } catch (err) {
      passwordForm.setError('root.server', {
        type: 'server',
        message: err?.detail || 'Không thể đổi mật khẩu.',
      });
    }
  }

  return (
    <section className="mx-auto max-w-4xl space-y-6 py-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-foreground pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Tài khoản cá nhân
          </p>
          <h1 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-3xl">
            Hồ sơ của tôi
          </h1>
        </div>
        {user && <Badge variant="default">{user.role}</Badge>}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Thông tin cá nhân</CardTitle>
            <CardDescription>Email tài khoản: {user?.email}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={profileForm.handleSubmit(onUpdateProfile)}
              noValidate
              className="space-y-4"
            >
              {profileSuccess && (
                <Alert variant="success">
                  <AlertDescription>{profileSuccess}</AlertDescription>
                </Alert>
              )}
              {profileForm.formState.errors.root?.server && (
                <Alert variant="destructive">
                  <AlertDescription>
                    {profileForm.formState.errors.root.server.message}
                  </AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="profile-fullname">Họ và tên</Label>
                <Input
                  id="profile-fullname"
                  aria-invalid={Boolean(profileForm.formState.errors.fullName)}
                  {...profileForm.register('fullName')}
                />
                {profileForm.formState.errors.fullName && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {profileForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-phone">Số điện thoại</Label>
                <Input
                  id="profile-phone"
                  type="tel"
                  placeholder="0912345678"
                  aria-invalid={Boolean(profileForm.formState.errors.phone)}
                  {...profileForm.register('phone')}
                />
                {profileForm.formState.errors.phone && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {profileForm.formState.errors.phone.message}
                  </p>
                )}
              </div>

              <Button type="submit" disabled={profileForm.formState.isSubmitting}>
                {profileForm.formState.isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Đổi mật khẩu</CardTitle>
            <CardDescription>
              Sau khi đổi mật khẩu, tất cả phiên đăng nhập cũ sẽ tự động đăng xuất.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={passwordForm.handleSubmit(onChangePassword)}
              noValidate
              className="space-y-4"
            >
              {passwordSuccess && (
                <Alert variant="success">
                  <AlertDescription>{passwordSuccess}</AlertDescription>
                </Alert>
              )}
              {passwordForm.formState.errors.root?.server && (
                <Alert variant="destructive">
                  <AlertDescription>
                    {passwordForm.formState.errors.root.server.message}
                  </AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="current-password">Mật khẩu hiện tại</Label>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={Boolean(passwordForm.formState.errors.currentPassword)}
                  {...passwordForm.register('currentPassword')}
                />
                {passwordForm.formState.errors.currentPassword && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {passwordForm.formState.errors.currentPassword.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-password">Mật khẩu mới</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  aria-invalid={Boolean(passwordForm.formState.errors.newPassword)}
                  {...passwordForm.register('newPassword')}
                />
                {passwordForm.formState.errors.newPassword && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {passwordForm.formState.errors.newPassword.message}
                  </p>
                )}
              </div>

              <Button type="submit" disabled={passwordForm.formState.isSubmitting}>
                {passwordForm.formState.isSubmitting ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
      {user?.role === 'customer' && <BookingHistory key={user.id} userId={user.id} />}
    </section>
  );
}

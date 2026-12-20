import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { createUserSchema, updateUserSchema } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

export default function UserFormDialog({
  open,
  onOpenChange,
  user = null,
  cinemas = [],
  onSubmitUser,
}) {
  const isEdit = Boolean(user);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(isEdit ? updateUserSchema : createUserSchema),
    defaultValues: isEdit
      ? {
          fullName: user.fullName || '',
          phone: user.phone || '',
          role: user.role || 'staff',
          cinemaId: user.cinemaId || '',
        }
      : {
          email: '',
          password: '',
          fullName: '',
          phone: '',
          role: 'staff',
          cinemaId: '',
        },
  });

  useEffect(() => {
    if (!open) return;
    reset(
      isEdit
        ? {
            fullName: user.fullName || '',
            phone: user.phone || '',
            role: user.role || 'staff',
            cinemaId: user.cinemaId || '',
          }
        : {
            email: '',
            password: '',
            fullName: '',
            phone: '',
            role: 'staff',
            cinemaId: '',
          }
    );
  }, [open, isEdit, user, reset]);

  const selectedRole = watch('role');
  const needsCinema = ['staff', 'manager'].includes(selectedRole);

  async function onSubmit(values) {
    try {
      const payload = {
        ...values,
        cinemaId: needsCinema ? values.cinemaId || null : null,
      };
      await onSubmitUser(payload);
      onOpenChange(false);
    } catch (err) {
      if (err?.errors) {
        Object.entries(err.errors).forEach(([field, messages]) => {
          if (messages?.[0]) {
            setError(field, { type: 'server', message: messages[0] });
          }
        });
      }
      setError('root.server', {
        type: 'server',
        message: err?.detail || 'Không thể lưu thông tin người dùng.',
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>{isEdit ? 'Chỉnh sửa người dùng' : 'Tạo tài khoản mới'}</DialogTitle>
        <DialogDescription>
          {isEdit
            ? `Cập nhật vai trò và thông tin cho ${user.email}.`
            : 'Tạo tài khoản nhân viên rạp, quản lý rạp hoặc quản trị viên.'}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {errors.root?.server && (
          <Alert variant="destructive">
            <AlertDescription>{errors.root.server.message}</AlertDescription>
          </Alert>
        )}

        {!isEdit && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="user-email">Email</Label>
              <Input
                id="user-email"
                type="email"
                placeholder="staff@cinema.vn"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="user-password">Mật khẩu tạm</Label>
              <Input
                id="user-password"
                type="password"
                placeholder="Tối thiểu 8 ký tự gồm chữ hoa, thường, số"
                aria-invalid={Boolean(errors.password)}
                {...register('password')}
              />
              {errors.password && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
          </>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="user-fullname">Họ và tên</Label>
          <Input
            id="user-fullname"
            aria-invalid={Boolean(errors.fullName)}
            {...register('fullName')}
          />
          {errors.fullName && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {errors.fullName.message}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="user-phone">Số điện thoại</Label>
            <Input
              id="user-phone"
              type="tel"
              placeholder="0912345678"
              aria-invalid={Boolean(errors.phone)}
              {...register('phone')}
            />
            {errors.phone && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.phone.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="user-role">Vai trò</Label>
            <Select id="user-role" aria-invalid={Boolean(errors.role)} {...register('role')}>
              <option value="customer">Khách hàng (customer)</option>
              <option value="staff">Nhân viên rạp (staff)</option>
              <option value="manager">Quản lý rạp (manager)</option>
              <option value="admin">Quản trị viên (admin)</option>
            </Select>
            {errors.role && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.role.message}
              </p>
            )}
          </div>
        </div>

        {needsCinema && (
          <div className="space-y-1.5">
            <Label htmlFor="user-cinema-id">Cụm rạp phụ trách</Label>
            {cinemas.length > 0 ? (
              <Select
                id="user-cinema-id"
                aria-invalid={Boolean(errors.cinemaId)}
                {...register('cinemaId')}
              >
                <option value="">-- Chọn cụm rạp --</option>
                {cinemas.map((cinema) => (
                  <option key={cinema.id} value={cinema.id}>
                    {cinema.name} ({cinema.city})
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                id="user-cinema-id"
                placeholder="22222222-2222-4222-8222-222222222401"
                aria-invalid={Boolean(errors.cinemaId)}
                {...register('cinemaId')}
              />
            )}
            {errors.cinemaId && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.cinemaId.message}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

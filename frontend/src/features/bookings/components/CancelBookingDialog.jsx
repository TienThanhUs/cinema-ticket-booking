import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { apiFetch } from '@/lib/api';

export function CancelBookingDialog({ booking, onOpenChange, onSuccess }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const open = Boolean(booking);

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/admin/bookings/${booking.id}/cancel`, {
        method: 'POST',
        body: reason.trim() ? { reason: reason.trim() } : {},
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['admin-booking', booking.id] });
      setReason('');
      onOpenChange(false);
      onSuccess?.(res?.data ?? { bookingCode: booking.bookingCode });
    },
  });

  function handleOpenChange(nextOpen) {
    if (!nextOpen) {
      setReason('');
      cancelMutation.reset();
    }
    onOpenChange(nextOpen);
  }

  function handleSubmit(event) {
    event.preventDefault();
    cancelMutation.mutate();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      labelledBy="cancel-booking-dialog-title"
      className="max-w-md"
    >
      <DialogHeader>
        <DialogTitle id="cancel-booking-dialog-title">Xác nhận hủy đơn đặt chỗ</DialogTitle>
        <DialogDescription>
          Hủy đơn <strong className="font-mono text-foreground">{booking?.bookingCode}</strong> của
          khách hàng <strong className="text-foreground">{booking?.customerName}</strong>? Các ghế
          trong đơn sẽ được mở bán lại ngay lập tức.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        {cancelMutation.isError && (
          <Alert variant="destructive">
            <AlertDescription>
              {cancelMutation.error?.detail ||
                cancelMutation.error?.message ||
                'Không thể hủy đơn đặt chỗ.'}
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="cancel-booking-reason">Lý do hủy (tùy chọn)</Label>
          <Input
            id="cancel-booking-reason"
            maxLength={255}
            placeholder="Ví dụ: Khách yêu cầu hủy tại quầy"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={cancelMutation.isPending}
          />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={cancelMutation.isPending}
          >
            Giữ lại vé
          </Button>
          <Button type="submit" variant="destructive" disabled={cancelMutation.isPending}>
            {cancelMutation.isPending ? 'Đang xử lý…' : 'Xác nhận hủy'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

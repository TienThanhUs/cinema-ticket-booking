import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { formatCurrency, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { SEAT_BOOKING_THEME } from './theme.js';
import { BOOKING_HISTORY_QUERY_KEY, cancelBooking, fetchBooking } from './api.js';
import { getGuestToken } from './tokenStore.js';

const STATUS_META = {
  pending: { label: 'Chờ thanh toán', variant: 'warning', Icon: Clock },
  paid: { label: 'Đã thanh toán', variant: 'success', Icon: CheckCircle2 },
  cancelled: { label: 'Đã hủy', variant: 'destructive', Icon: XCircle },
  expired: { label: 'Đã hết hạn', variant: 'secondary', Icon: AlertCircle },
};

export function BookingDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState(null);
  const guestToken = getGuestToken(id);
  const bookingQueryKey = ['booking', id];

  const bookingQuery = useQuery({
    queryKey: bookingQueryKey,
    queryFn: async () => {
      const res = await fetchBooking({ bookingId: id, guestToken });
      return res.data;
    },
    enabled: Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: cancelBooking,
    onSuccess: async ({ data: { status, cancelledAt } }, { bookingId, showtimeId }) => {
      const detailKey = ['booking', bookingId];
      await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
      queryClient.setQueryData(detailKey, (booking) =>
        booking ? { ...booking, status, cancelledAt } : undefined
      );
      void queryClient.invalidateQueries({ queryKey: BOOKING_HISTORY_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });
      setConfirmOpen(false);
      setCancelFeedback({ type: 'success', text: 'Đã hủy đơn đặt chỗ và nhả ghế thành công.' });
    },
    onError: (err) => {
      setConfirmOpen(false);
      setCancelFeedback({ type: 'destructive', text: err.message || 'Không thể hủy đơn đặt chỗ.' });
    },
  });

  const booking = bookingQuery.data;
  const statusInfo = STATUS_META[booking?.status] ?? {
    label: booking?.status,
    variant: 'secondary',
    Icon: AlertCircle,
  };
  const StatusIcon = statusInfo.Icon;
  const canCancel = Boolean(booking && (booking.status === 'pending' || booking.status === 'paid'));
  const cancelDisabledReason =
    booking?.status === 'cancelled'
      ? 'Đơn đặt chỗ này đã được hủy trước đó.'
      : booking?.status === 'expired'
        ? 'Đơn đặt chỗ đã hết hạn thanh toán nên không thể hủy.'
        : null;

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-foreground pb-3">
        <h1 className="text-2xl font-black uppercase tracking-tight text-foreground sm:text-3xl">
          Chi tiết đơn đặt chỗ
        </h1>
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Trang chủ</span>
          </Button>
        </Link>
      </div>

      {bookingQuery.isLoading && (
        <Card aria-busy="true" aria-label="Đang tải đơn đặt chỗ" className="grid gap-4 p-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-24 w-full" />
        </Card>
      )}

      {bookingQuery.isError && (
        <Alert variant="destructive">
          <AlertDescription className="grid gap-3">
            <p className="font-medium">
              {bookingQuery.error?.message || 'Không tìm thấy đơn đặt chỗ hoặc phiên đã hết hạn.'}
            </p>
            <div>
              <Button variant="outline" onClick={() => bookingQuery.refetch()}>
                Thử lại
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {booking && (
        <Card>
          <CardHeader className={cn('flex-row flex-wrap items-center justify-between gap-3 border-b', SEAT_BOOKING_THEME.divider)}>
            <div className="grid gap-1">
              <p className={cn('text-xs font-medium uppercase', SEAT_BOOKING_THEME.textMuted)}>
                Mã đặt chỗ
              </p>
              <p className={cn('text-xl font-black tracking-tight', SEAT_BOOKING_THEME.textPrimary)}>
                {booking.bookingCode}
              </p>
            </div>
            <Badge variant={statusInfo.variant}>
              <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{statusInfo.label}</span>
            </Badge>
          </CardHeader>

          <CardContent className="grid gap-6 pt-6">
            {cancelFeedback && (
              <Alert
                variant={cancelFeedback.type}
                role={cancelFeedback.type === 'success' ? 'status' : 'alert'}
              >
                <AlertDescription>{cancelFeedback.text}</AlertDescription>
              </Alert>
            )}

            {booking.showtime && (
              <section className={cn(SEAT_BOOKING_THEME.surfaceSubtle, 'grid gap-1 p-4 text-sm')}>
                <h2 className={cn('text-lg font-bold uppercase tracking-tight', SEAT_BOOKING_THEME.textPrimary)}>
                  {booking.showtime.movieTitle}
                </h2>
                <p className={SEAT_BOOKING_THEME.textSecondary}>
                  {booking.showtime.cinemaName} • {booking.showtime.screenName}
                </p>
                <p className={SEAT_BOOKING_THEME.textMuted}>
                  Suất chiếu: {formatDateTime(booking.showtime.startsAt)}
                </p>
              </section>
            )}

            <section className="grid gap-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className={SEAT_BOOKING_THEME.textMuted}>Khách hàng</span>
                <span className={cn('font-medium', SEAT_BOOKING_THEME.textPrimary)}>
                  {booking.customerName}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className={SEAT_BOOKING_THEME.textMuted}>Email</span>
                <span className={cn('font-medium', SEAT_BOOKING_THEME.textPrimary)}>
                  {booking.customerEmail}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className={SEAT_BOOKING_THEME.textMuted}>Số điện thoại</span>
                <span className={cn('font-medium', SEAT_BOOKING_THEME.textPrimary)}>
                  {booking.customerPhone}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className={SEAT_BOOKING_THEME.textMuted}>Ghế đã đặt</span>
                <span className={cn('font-medium', SEAT_BOOKING_THEME.textPrimary)}>
                  {booking.seats.map((s) => s.seatCode).join(', ')}
                </span>
              </div>
              {booking.status === 'pending' && booking.expiresAt && (
                <div className="flex justify-between gap-4">
                  <span className={SEAT_BOOKING_THEME.textMuted}>Hạn thanh toán</span>
                  <span className={cn('font-medium tabular-nums', SEAT_BOOKING_THEME.textPrimary)}>
                    {formatDateTime(booking.expiresAt)}
                  </span>
                </div>
              )}
              <div
                className={cn(
                  'flex justify-between gap-4 border-t pt-3 text-base font-bold tabular-nums',
                  SEAT_BOOKING_THEME.divider,
                  SEAT_BOOKING_THEME.textPrimary
                )}
              >
                <span>Tổng tiền</span>
                <span>{formatCurrency(booking.totalAmount)}</span>
              </div>
            </section>
          </CardContent>

          <CardFooter className={cn('grid gap-3 border-t pt-6', SEAT_BOOKING_THEME.divider)}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link to={`/showtimes/${booking.showtimeId}/seats`}>
                <Button>Quay lại sơ đồ ghế</Button>
              </Link>
              <Button
                variant="outline"
                disabled={!canCancel || cancelMutation.isPending}
                onClick={() => {
                  setCancelFeedback(null);
                  setConfirmOpen(true);
                }}
                className={canCancel ? SEAT_BOOKING_THEME.dangerOutlineButton : undefined}
              >
                Hủy đặt chỗ
              </Button>
            </div>
            {cancelDisabledReason && (
              <p className={cn('text-right text-xs', SEAT_BOOKING_THEME.textMuted)}>
                {cancelDisabledReason}
              </p>
            )}
          </CardFooter>
        </Card>
      )}

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!cancelMutation.isPending) setConfirmOpen(open);
        }}
        labelledBy="cancel-booking-title"
        hideCloseButton={cancelMutation.isPending}
      >
        <DialogHeader>
          <DialogTitle id="cancel-booking-title">Xác nhận hủy đặt chỗ</DialogTitle>
          <DialogDescription>
            Bạn có chắc chắn muốn hủy đơn đặt chỗ này? Thao tác này không thể hoàn tác và các ghế
            sẽ được mở bán lại.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setConfirmOpen(false)}
            disabled={cancelMutation.isPending}
          >
            Giữ lại vé
          </Button>
          <Button
            variant="destructive"
            onClick={() =>
              cancelMutation.mutate({ bookingId: id, guestToken, showtimeId: booking.showtimeId })
            }
            disabled={cancelMutation.isPending}
          >
            {cancelMutation.isPending ? 'Đang xử lý...' : 'Xác nhận hủy'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

export const Component = BookingDetailPage;
export default BookingDetailPage;

import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { formatCurrency, formatDateTime } from '@cinema/shared';
import { Button, Card, Page } from '../../components/ui/checkout-controls.jsx';
import { Alert, Badge, ConfirmDialog } from '../../components/ui/seat-booking-ui.jsx';
import { cn } from '../../lib/utils.js';
import { SEAT_BOOKING_THEME } from './theme.js';
import { cancelBooking, fetchBooking } from './api.js';
import { getGuestToken } from './tokenStore.js';

const STATUS_META = {
  pending: { label: 'Chờ thanh toán', variant: 'warning', Icon: Clock },
  paid: { label: 'Đã thanh toán', variant: 'success', Icon: CheckCircle2 },
  cancelled: { label: 'Đã hủy', variant: 'danger', Icon: XCircle },
  expired: { label: 'Đã hết hạn', variant: 'neutral', Icon: AlertCircle },
};

export function BookingDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState(null);
  const guestToken = getGuestToken(id);

  const bookingQuery = useQuery({
    queryKey: ['booking', id],
    queryFn: async () => {
      const res = await fetchBooking({ bookingId: id, guestToken });
      return res.data;
    },
    enabled: Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelBooking({ bookingId: id, guestToken }),
    onSuccess: () => {
      setConfirmOpen(false);
      setCancelFeedback({ type: 'success', text: 'Đã hủy đơn đặt chỗ và nhả ghế thành công.' });
      queryClient.invalidateQueries({ queryKey: ['booking', id] });
    },
    onError: (err) => {
      setConfirmOpen(false);
      setCancelFeedback({ type: 'error', text: err.message || 'Không thể hủy đơn đặt chỗ.' });
    },
  });

  const booking = bookingQuery.data;
  const statusInfo = STATUS_META[booking?.status] ?? {
    label: booking?.status,
    variant: 'neutral',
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
    <Page title="Chi tiết đơn đặt chỗ">
      <div className="mx-auto grid w-full max-w-3xl gap-6">
        <nav aria-label="Điều hướng quay lại">
          <Link to="/" className={SEAT_BOOKING_THEME.ghostButton}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Trang chủ</span>
          </Link>
        </nav>

        {bookingQuery.isLoading && (
          <Card aria-busy="true" aria-label="Đang tải đơn đặt chỗ" className="grid gap-4">
            <div className={cn('h-6 w-48', SEAT_BOOKING_THEME.skeletonStrong)} />
            <div className={cn('h-24 w-full', SEAT_BOOKING_THEME.skeletonSoft)} />
          </Card>
        )}

        {bookingQuery.isError && (
          <Alert variant="error">
            <p className="font-medium">
              {bookingQuery.error?.message || 'Không tìm thấy đơn đặt chỗ hoặc phiên đã hết hạn.'}
            </p>
            <div className="mt-3">
              <Button variant="secondary" onClick={() => bookingQuery.refetch()}>
                Thử lại
              </Button>
            </div>
          </Alert>
        )}

        {booking && (
          <Card className="grid gap-6">
            <header
              className={cn(
                'flex flex-wrap items-center justify-between gap-3 border-b pb-4',
                SEAT_BOOKING_THEME.divider
              )}
            >
              <div className="grid gap-1">
                <p className={cn('text-xs font-medium uppercase', SEAT_BOOKING_THEME.textMuted)}>
                  Mã đặt chỗ
                </p>
                <p className={cn('text-xl font-bold tracking-tight', SEAT_BOOKING_THEME.textPrimary)}>
                  {booking.bookingCode}
                </p>
              </div>
              <Badge variant={statusInfo.variant}>
                <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{statusInfo.label}</span>
              </Badge>
            </header>

            {cancelFeedback && (
              <Alert
                variant={cancelFeedback.type}
                role={cancelFeedback.type === 'success' ? 'status' : 'alert'}
              >
                {cancelFeedback.text}
              </Alert>
            )}

            {booking.showtime && (
              <section className={cn(SEAT_BOOKING_THEME.surfaceSubtle, 'grid gap-1 p-4 text-sm')}>
                <h2 className={cn('text-lg font-semibold', SEAT_BOOKING_THEME.textPrimary)}>
                  {booking.showtime.movieTitle}
                </h2>
                <p className={SEAT_BOOKING_THEME.textSecondary}>
                  {booking.showtime.cinemaName} • {booking.showtime.screenName}
                </p>
                <p className={SEAT_BOOKING_THEME.textSecondary}>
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
                  <span className={cn('font-medium', SEAT_BOOKING_THEME.textPrimary)}>
                    {formatDateTime(booking.expiresAt)}
                  </span>
                </div>
              )}
              <div
                className={cn(
                  'flex justify-between gap-4 border-t pt-3 text-base font-semibold',
                  SEAT_BOOKING_THEME.divider,
                  SEAT_BOOKING_THEME.textPrimary
                )}
              >
                <span>Tổng tiền</span>
                <span>{formatCurrency(booking.totalAmount)}</span>
              </div>
            </section>

            <footer
              className={cn(
                'grid gap-3 border-t pt-4',
                SEAT_BOOKING_THEME.divider
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  to={`/showtimes/${booking.showtimeId}/seats`}
                  className={SEAT_BOOKING_THEME.primaryLinkButton}
                >
                  Quay lại sơ đồ ghế
                </Link>
                <Button
                  variant="secondary"
                  disabled={!canCancel}
                  onClick={() => setConfirmOpen(true)}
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
            </footer>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Xác nhận hủy đặt chỗ"
        description="Bạn có chắc chắn muốn hủy đơn đặt chỗ này? Thao tác này không thể hoàn tác và các ghế sẽ được mở bán lại."
        confirmLabel="Xác nhận hủy"
        cancelLabel="Giữ lại vé"
        pending={cancelMutation.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => cancelMutation.mutate()}
      />
    </Page>
  );
}

export const Component = BookingDetailPage;
export default BookingDetailPage;

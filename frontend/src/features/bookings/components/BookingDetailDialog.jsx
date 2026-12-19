import { useQuery } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import {
  BOOKING_STATUS_META,
  FORMAT_LABELS,
  SEAT_TYPE_LABELS,
  getCancelBlockReason,
  resolveEffectiveBookingStatus,
} from '../bookingMeta';

export function BookingDetailDialog({ bookingId, onOpenChange, onRequestCancel }) {
  const open = Boolean(bookingId);

  const detailQuery = useQuery({
    queryKey: ['admin-booking', bookingId],
    queryFn: ({ signal }) => apiFetch(`/api/v1/admin/bookings/${bookingId}`, { signal }),
    enabled: open,
  });

  const booking = detailQuery.data?.data ?? null;
  const effectiveStatus = resolveEffectiveBookingStatus(booking);
  const statusInfo = booking
    ? (BOOKING_STATUS_META[effectiveStatus] ?? { label: effectiveStatus, variant: 'secondary' })
    : null;
  const cancelBlockReason = booking ? getCancelBlockReason(booking) : null;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy="booking-detail-dialog-title"
      className="max-h-[90vh] max-w-2xl overflow-y-auto"
    >
      <DialogHeader>
        <DialogTitle id="booking-detail-dialog-title">Chi tiết đơn đặt chỗ</DialogTitle>
        <DialogDescription>
          Thông tin suất chiếu, khách hàng, danh sách ghế và trạng thái soát vé.
        </DialogDescription>
      </DialogHeader>

      {detailQuery.isLoading && (
        <div className="space-y-3" aria-busy="true" aria-label="Đang tải chi tiết đặt chỗ">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}

      {detailQuery.isError && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {detailQuery.error?.detail ||
                detailQuery.error?.message ||
                'Không thể tải chi tiết đơn đặt chỗ.'}
            </span>
            <Button variant="outline" size="sm" onClick={() => detailQuery.refetch()}>
              Thử lại
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {booking && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Mã đặt chỗ
              </p>
              <p className="font-mono text-lg font-black tracking-tight text-foreground">
                {booking.bookingCode}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
              {booking.checkedInAt && <Badge variant="outline">Đã soát vé</Badge>}
            </div>
          </div>

          <section className="space-y-1 border border-border bg-muted/40 p-4 text-sm">
            <h3 className="text-base font-bold uppercase tracking-tight text-foreground">
              {booking.showtime.movieTitle}
              {booking.showtime.format
                ? ` (${FORMAT_LABELS[booking.showtime.format] ?? booking.showtime.format})`
                : ''}
            </h3>
            <p className="text-muted-foreground">
              {booking.showtime.cinemaName} · {booking.showtime.screenName}
            </p>
            <p className="font-medium text-foreground">
              Suất chiếu: {formatDateTime(booking.showtime.startsAt)}
            </p>
          </section>

          <section className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground uppercase">Khách hàng</p>
              <p className="font-semibold text-foreground">{booking.customerName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase">Số điện thoại</p>
              <p className="font-medium text-foreground">{booking.customerPhone}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-muted-foreground uppercase">Email</p>
              <p className="font-medium text-foreground">{booking.customerEmail}</p>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              Danh sách ghế ({booking.seats.length})
            </h3>
            <div className="border border-border">
              <Table aria-label="Danh sách ghế trong đơn đặt chỗ">
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã ghế</TableHead>
                    <TableHead>Loại ghế</TableHead>
                    <TableHead className="text-right">Đơn giá</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {booking.seats.map((seat) => (
                    <TableRow key={seat.seatCode}>
                      <TableCell className="font-mono font-semibold">{seat.seatCode}</TableCell>
                      <TableCell>{SEAT_TYPE_LABELS[seat.seatType] ?? seat.seatType}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(seat.unitPrice)}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell colSpan={2} className="font-bold">
                      Tổng tiền
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums">
                      {formatCurrency(booking.totalAmount)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </section>

          <section className="space-y-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
            <p>
              Tạo đơn:{' '}
              <span className="font-medium text-foreground">
                {formatDateTime(booking.createdAt)}
              </span>
            </p>
            {effectiveStatus === 'pending' && booking.expiresAt && (
              <p>
                Hạn thanh toán:{' '}
                <span className="font-medium text-foreground">
                  {formatDateTime(booking.expiresAt)}
                </span>
              </p>
            )}
            {booking.paidAt && (
              <p>
                Thanh toán lúc:{' '}
                <span className="font-medium text-foreground">
                  {formatDateTime(booking.paidAt)}
                </span>
              </p>
            )}
            {booking.checkedInAt && (
              <p>
                Soát vé lúc:{' '}
                <span className="font-medium text-foreground">
                  {formatDateTime(booking.checkedInAt)}
                </span>
              </p>
            )}
            {booking.cancelledAt && (
              <p>
                Hủy lúc:{' '}
                <span className="font-medium text-foreground">
                  {formatDateTime(booking.cancelledAt)}
                </span>
              </p>
            )}
            {booking.cancellationReason && (
              <p>
                Lý do hủy:{' '}
                <span className="font-medium text-foreground">{booking.cancellationReason}</span>
              </p>
            )}
          </section>

          {cancelBlockReason && (
            <p className="text-xs text-muted-foreground">{cancelBlockReason}</p>
          )}
        </div>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Đóng
        </Button>
        {booking && (
          <Button
            type="button"
            variant="destructive"
            disabled={Boolean(cancelBlockReason)}
            onClick={() => onRequestCancel(booking)}
          >
            Hủy đặt chỗ
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
}

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatCurrency, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { BOOKING_HISTORY_QUERY_KEY, fetchBookingHistory } from '@/features/seat-booking/api';
import { BOOKING_STATUS_META } from '../bookingMeta';

const PAGE_SIZE = 20;

function BookingHistoryItem({ booking }) {
  const { id, bookingCode, status, showtime, totalAmount } = booking;
  const statusInfo = BOOKING_STATUS_META[status];

  return (
    <li className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
      <div className="grid min-w-0 gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-bold wrap-anywhere">{showtime.movieTitle}</h3>
          <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
        </div>
        <p className="text-xs text-muted-foreground wrap-anywhere">
          {showtime.cinemaName} · {showtime.screenName}
        </p>
        <p className="text-xs text-muted-foreground">{formatDateTime(showtime.startsAt)}</p>
        <p className="font-mono text-xs text-muted-foreground break-all">{bookingCode}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
        <p className="font-bold tabular-nums">{formatCurrency(totalAmount)}</p>
        <Link
          to={`/bookings/${id}`}
          aria-label={`Xem chi tiết vé ${bookingCode}`}
          className="inline-flex min-h-11 items-center border border-foreground px-3 text-xs font-bold text-foreground transition-colors hover:bg-foreground hover:text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Xem chi tiết
        </Link>
      </div>
    </li>
  );
}

export function BookingHistory({ userId }) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: [...BOOKING_HISTORY_QUERY_KEY, userId, page],
    queryFn: ({ signal }) => fetchBookingHistory({ page, pageSize: PAGE_SIZE, signal }),
    refetchOnMount: 'always',
    gcTime: 0,
  });
  const { data: bookings = [], meta } = history.data ?? {};
  const totalPages = meta ? Math.ceil(meta.total / meta.pageSize) : 0;

  return (
    <Card role="region" aria-labelledby="booking-history-title">
      <CardHeader>
        <CardTitle id="booking-history-title">Lịch sử đặt vé</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {history.isPending && (
          <div
            aria-busy="true"
            aria-label="Đang tải lịch sử đặt vé"
            role="status"
            className="grid gap-3"
          >
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        )}

        {history.isError && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-3">
              <span>Không thể tải lịch sử đặt vé.</span>
              <Button
                variant="outline"
                onClick={() => history.refetch()}
                disabled={history.isFetching}
              >
                Thử lại
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {history.isSuccess && bookings.length === 0 && (
          <div className="grid justify-items-start border border-border p-4 text-sm text-muted-foreground">
            <p>{meta.total === 0 ? 'Bạn chưa có vé nào.' : 'Trang này không có vé.'}</p>
            {meta.total === 0 && (
              <Link
                to="/"
                className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Xem phim đang chiếu
              </Link>
            )}
          </div>
        )}

        {history.isSuccess && bookings.length > 0 && (
          <ul className="divide-y divide-border border border-border">
            {bookings.map((booking) => (
              <BookingHistoryItem key={booking.id} booking={booking} />
            ))}
          </ul>
        )}

        {(page > 1 || totalPages > 1) && (
          <nav
            aria-label="Phân trang lịch sử đặt vé"
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span role="status" className="text-sm text-muted-foreground">
              Trang {page}
              {totalPages >= page ? ` / ${totalPages}` : ''}
            </span>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
                Trang trước
              </Button>
              <Button
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </Button>
            </div>
          </nav>
        )}
      </CardContent>
    </Card>
  );
}

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatDate, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';

const TIME_RANGES = [
  { value: 'morning', label: 'Sáng (00:00–12:00)', from: 0, to: 12 },
  { value: 'afternoon', label: 'Chiều (12:00–18:00)', from: 12, to: 18 },
  { value: 'evening', label: 'Tối (18:00–24:00)', from: 18, to: 24 },
];
const EMPTY_FILTERS = { cinemaId: '', date: '', format: '', timeRange: '' };

async function fetchAllPages(path, filters, signal) {
  const items = new Map();
  let page = 1;
  let totalPages;
  do {
    const params = new URLSearchParams({ ...filters, page: String(page), pageSize: '100' });
    const response = await apiFetch(`${path}?${params}`, { signal });
    for (const item of response.data) items.set(item.id, item);
    totalPages = response.meta.totalPages;
    page += 1;
  } while (page <= totalPages);
  return [...items.values()];
}

function fetchShowtimes({ cinemaId, date, format }, signal) {
  const filters = { sort: 'startsAt', order: 'asc' };
  if (cinemaId) filters.cinemaId = cinemaId;
  if (date) {
    filters.dateFrom = date;
    filters.dateTo = date;
  }
  if (format) filters.format = format;
  return fetchAllPages('/api/v1/showtimes', filters, signal);
}

export default function PublicShowtimesPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const { cinemaId, date, format, timeRange } = filters;
  const cinemas = useQuery({
    queryKey: ['public-showtimes-cinemas'],
    queryFn: ({ signal }) => fetchAllPages('/api/v1/cinemas', {}, signal),
  });
  const showtimes = useQuery({
    queryKey: ['public-showtimes', cinemaId, date, format],
    queryFn: ({ signal }) => fetchShowtimes({ cinemaId, date, format }, signal),
  });

  const range = TIME_RANGES.find((item) => item.value === timeRange);
  const matches = (showtimes.data ?? []).filter((item) => {
    if (!range) return true;
    const hour = Number(formatDateTime(item.startsAt).slice(-5, -3));
    return hour >= range.from && hour < range.to;
  });
  const loading = cinemas.isPending || showtimes.isPending;
  const error = cinemas.isError || showtimes.isError;

  function changeFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function retry() {
    if (cinemas.isError) cinemas.refetch();
    if (showtimes.isError) showtimes.refetch();
  }

  return (
    <section className="space-y-6" aria-labelledby="showtimes-heading">
      <h1
        id="showtimes-heading"
        className="border-b-[3px] border-foreground pb-3 text-2xl font-black uppercase tracking-tight sm:text-3xl"
      >
        Lịch chiếu theo rạp
      </h1>
      <div className="border-2 border-foreground bg-muted/40 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0 space-y-2">
            <Label htmlFor="showtimes-cinema">Cụm rạp</Label>
            <Select
              id="showtimes-cinema"
              name="cinemaId"
              value={cinemaId}
              onChange={changeFilter}
              disabled={cinemas.isPending || cinemas.isError}
            >
              <option value="">Tất cả rạp</option>
              {cinemas.data?.map((cinema) => (
                <option key={cinema.id} value={cinema.id}>
                  {cinema.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="showtimes-date">Ngày chiếu</Label>
            <Input
              id="showtimes-date"
              name="date"
              type="date"
              value={date}
              onChange={changeFilter}
            />
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="showtimes-format">Định dạng</Label>
            <Select id="showtimes-format" name="format" value={format} onChange={changeFilter}>
              <option value="">Tất cả định dạng</option>
              <option value="2d">2D</option>
              <option value="3d">3D</option>
              <option value="imax">IMAX</option>
            </Select>
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="showtimes-time">Khung giờ</Label>
            <Select
              id="showtimes-time"
              name="timeRange"
              value={timeRange}
              onChange={changeFilter}
              aria-describedby="showtimes-time-note"
            >
              <option value="">Tất cả khung giờ</option>
              {TIME_RANGES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p id="showtimes-time-note" className="text-xs text-muted-foreground sm:text-sm">
            Giờ Việt Nam (UTC+7), tính từ giờ bắt đầu đến trước giờ kết thúc khung giờ.
          </p>
          <Button variant="outline" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
            Xóa bộ lọc
          </Button>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>
            {cinemas.isError ? 'Không thể tải danh sách rạp.' : 'Không thể tải lịch chiếu.'}
          </AlertDescription>
          <Button className="mt-3" variant="outline" onClick={retry}>
            Thử lại
          </Button>
        </Alert>
      ) : loading ? (
        <div role="status" className="space-y-3">
          <p>Đang tải lịch chiếu…</p>
          <Skeleton className="h-24 motion-reduce:animate-none" />
          <Skeleton className="h-24 motion-reduce:animate-none" />
        </div>
      ) : (
        <>
          <p role="status" className="text-sm text-muted-foreground">
            {matches.length} suất chiếu
          </p>
          {matches.length === 0 ? (
            <div className="border border-border p-6 text-center">
              <h2 className="font-bold">Không có suất chiếu phù hợp</h2>
              <p className="mt-2 text-sm text-muted-foreground">Thử chọn ngày hoặc cụm rạp khác.</p>
              <Button className="mt-4" variant="outline" onClick={() => setFilters(EMPTY_FILTERS)}>
                Xóa bộ lọc
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border border-y border-border">
              {matches.map((item) => (
                <li
                  key={item.id}
                  className="grid gap-3 py-4 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-center sm:gap-5"
                >
                  <div>
                    <time
                      dateTime={item.startsAt}
                      className="block text-2xl font-black tabular-nums"
                    >
                      {formatDateTime(item.startsAt).slice(-5)}
                    </time>
                    <p className="text-sm text-muted-foreground">{formatDate(item.startsAt)}</p>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h2 className="break-words text-lg font-bold">{item.movieTitle}</h2>
                    <p className="break-words text-sm text-muted-foreground">
                      {item.cinemaName} / {item.roomName}
                    </p>
                    <Badge variant="outline">{item.format.toUpperCase()}</Badge>
                  </div>
                  <Link
                    to={`/showtimes/${item.id}/seats`}
                    aria-label={`Chọn ghế ${item.movieTitle}, ${item.cinemaName}, ${item.roomName}, ${item.format.toUpperCase()}, ${formatDateTime(item.startsAt)}`}
                    className="inline-flex min-h-11 items-center justify-center bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Chọn ghế
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

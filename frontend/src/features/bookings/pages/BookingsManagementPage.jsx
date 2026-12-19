import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, RotateCcw, Search } from 'lucide-react';
import { formatCurrency, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DataTable } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useAuthState } from '@/features/auth/useAuth';
import { apiFetch } from '@/lib/api';
import { BOOKING_STATUS_META, FORMAT_LABELS, getCancelBlockReason } from '../bookingMeta';
import { BookingDetailDialog } from '../components/BookingDetailDialog';
import { CancelBookingDialog } from '../components/CancelBookingDialog';

const ADMIN_BOOKINGS_URL = '/api/v1/admin/bookings';

export default function BookingsManagementPage() {
  const { user } = useAuthState();
  const isManager = user?.role === 'manager';

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [cinemaId, setCinemaId] = useState(isManager ? (user?.cinemaId ?? '') : '');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState('createdAt');
  const [order, setOrder] = useState('desc');
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [notice, setNotice] = useState('');

  const isDateRangeInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const cinemasQuery = useQuery({
    queryKey: ['public-cinemas'],
    queryFn: ({ signal }) => apiFetch('/api/v1/cinemas?pageSize=100', { signal }),
  });

  const cinemas = useMemo(() => cinemasQuery.data?.data ?? [], [cinemasQuery.data]);
  const effectiveCinemaId = isManager ? (user?.cinemaId ?? '') : cinemaId;
  const managedCinema = useMemo(
    () => cinemas.find((item) => item.id === user?.cinemaId),
    [cinemas, user?.cinemaId]
  );

  const queryParams = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '10',
      sort,
      order,
    });
    if (search.trim()) params.set('q', search.trim());
    if (status) params.set('status', status);
    if (!isManager && cinemaId) params.set('cinemaId', cinemaId);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    return params.toString();
  }, [page, search, status, isManager, cinemaId, dateFrom, dateTo, sort, order]);

  const bookingsQuery = useQuery({
    queryKey: [
      'admin-bookings',
      page,
      search,
      status,
      effectiveCinemaId,
      dateFrom,
      dateTo,
      sort,
      order,
    ],
    queryFn: ({ signal }) => apiFetch(`${ADMIN_BOOKINGS_URL}?${queryParams}`, { signal }),
    enabled: !isDateRangeInvalid,
  });

  const hasActiveFilters = Boolean(
    search.trim() || status || (!isManager && cinemaId) || dateFrom || dateTo
  );

  function resetFilters() {
    setSearch('');
    setStatus('');
    if (!isManager) setCinemaId('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  function handleSortChange(nextSort, nextOrder) {
    setSort(nextSort);
    setOrder(nextOrder);
    setPage(1);
  }

  const columns = [
    {
      key: 'bookingCode',
      label: 'Mã đặt chỗ',
      render: (item) => (
        <div className="space-y-0.5">
          <p className="font-mono text-xs font-bold tracking-tight text-foreground">
            {item.bookingCode}
          </p>
          <p className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Khách hàng',
      render: (item) => (
        <div className="space-y-0.5">
          <p className="font-semibold text-foreground">{item.customerName}</p>
          <p className="text-xs text-muted-foreground">{item.customerPhone}</p>
          <p className="text-xs text-muted-foreground">{item.customerEmail}</p>
        </div>
      ),
    },
    {
      key: 'showtime',
      label: 'Phim & Suất chiếu',
      sortKey: 'startsAt',
      render: (item) => (
        <div className="space-y-0.5">
          <p className="font-semibold text-foreground">
            {item.showtime.movieTitle}
            {item.showtime.format
              ? ` (${FORMAT_LABELS[item.showtime.format] ?? item.showtime.format})`
              : ''}
          </p>
          <p className="text-xs text-muted-foreground">
            {item.showtime.cinemaName} · {item.showtime.screenName}
          </p>
          <p className="text-xs font-medium text-foreground">
            {formatDateTime(item.showtime.startsAt)}
          </p>
        </div>
      ),
    },
    {
      key: 'seats',
      label: 'Ghế',
      render: (item) => (
        <div className="space-y-0.5">
          <p className="text-sm font-semibold tabular-nums">{item.seatCount} ghế</p>
          <p
            className="max-w-36 truncate text-xs text-muted-foreground"
            title={item.seatCodes.join(', ')}
          >
            {item.seatCodes.join(', ')}
          </p>
        </div>
      ),
    },
    {
      key: 'totalAmount',
      label: 'Tổng tiền',
      sortKey: 'totalAmount',
      cellClassName: 'font-semibold tabular-nums whitespace-nowrap',
      render: (item) => formatCurrency(item.totalAmount),
    },
    {
      key: 'status',
      label: 'Trạng thái',
      sortKey: 'status',
      render: (item) => {
        const meta = BOOKING_STATUS_META[item.status] ?? {
          label: item.status,
          variant: 'secondary',
        };
        return (
          <div className="flex flex-col items-start gap-1">
            <Badge variant={meta.variant}>{meta.label}</Badge>
            {item.checkedInAt && <Badge variant="outline">Đã soát vé</Badge>}
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'Thao tác',
      cellClassName: 'text-right whitespace-nowrap',
      render: (item) => {
        const blockReason = getCancelBlockReason(item);
        return (
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setNotice('');
                setSelectedBookingId(item.id);
              }}
            >
              Chi tiết
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={Boolean(blockReason)}
              title={blockReason ?? 'Hủy đơn đặt chỗ'}
              onClick={() => {
                setNotice('');
                setCancelTarget(item);
              }}
            >
              Hủy vé
            </Button>
          </div>
        );
      },
    },
  ];

  const rows = bookingsQuery.data?.data ?? [];
  const meta = bookingsQuery.data?.meta ?? { page, pageSize: 10, total: 0, totalPages: 1 };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-foreground pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Vận hành
          </p>
          <h1 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-3xl">
            Quản lý đặt chỗ
          </h1>
        </div>

        {isManager && (
          <Badge variant="outline" className="gap-1.5 py-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{managedCinema?.name ?? 'Cụm rạp được phân công'}</span>
          </Badge>
        )}
      </div>

      {notice && (
        <Alert variant="success" role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}

      {isDateRangeInvalid && (
        <Alert variant="destructive">
          <AlertDescription>
            Ngày chiếu bắt đầu không được lớn hơn ngày chiếu kết thúc.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="space-y-3 pt-6">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search
                className="pointer-events-none absolute top-3.5 left-3 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                aria-label="Tìm kiếm đặt chỗ"
                placeholder="Tìm mã đặt chỗ, khách hàng, SĐT, email, phim…"
                className="pl-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Select
              aria-label="Lọc theo trạng thái"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(BOOKING_STATUS_META).map(([value, info]) => (
                <option key={value} value={value}>
                  {info.label}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Lọc theo cụm rạp"
              value={effectiveCinemaId}
              disabled={isManager}
              onChange={(e) => {
                setCinemaId(e.target.value);
                setPage(1);
              }}
            >
              {!isManager && <option value="">Tất cả cụm rạp</option>}
              {cinemas.map((cinema) => (
                <option key={cinema.id} value={cinema.id}>
                  {cinema.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <span>Từ ngày chiếu</span>
              <Input
                aria-label="Từ ngày chiếu"
                type="date"
                className="w-44"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
              />
            </label>

            <label className="space-y-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <span>Đến ngày chiếu</span>
              <Input
                aria-label="Đến ngày chiếu"
                type="date"
                className="w-44"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />
            </label>

            {hasActiveFilters && (
              <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Đặt lại bộ lọc</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <DataTable
            label="Danh sách đơn đặt chỗ"
            columns={columns}
            rows={rows}
            getRowId={(item) => item.id}
            isLoading={bookingsQuery.isLoading}
            error={bookingsQuery.error}
            onRetry={() => bookingsQuery.refetch()}
            emptyTitle="Chưa có đơn đặt chỗ nào"
            emptyDescription="Thử thay đổi từ khóa tìm kiếm, trạng thái hoặc khoảng ngày chiếu."
            meta={meta}
            onPageChange={setPage}
            sort={sort}
            order={order}
            onSortChange={handleSortChange}
          />
        </CardContent>
      </Card>

      <BookingDetailDialog
        bookingId={selectedBookingId}
        onOpenChange={(open) => {
          if (!open) setSelectedBookingId(null);
        }}
        onRequestCancel={(booking) => {
          setSelectedBookingId(null);
          setCancelTarget(booking);
        }}
      />

      <CancelBookingDialog
        booking={cancelTarget}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        onSuccess={(result) => {
          setNotice(
            `Đã hủy đơn đặt chỗ ${result?.bookingCode ?? ''} và mở bán lại ghế thành công.`
          );
        }}
      />
    </section>
  );
}

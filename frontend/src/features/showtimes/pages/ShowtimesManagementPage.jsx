import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useAuthState } from '@/features/auth/useAuth';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DataTable } from '@/components/ui/DataTable';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { apiFetch } from '@/lib/api';

const URL = '/api/v1/admin/showtimes';
const formatLabels = { '2d': '2D', '3d': '3D', imax: 'IMAX' };
const statusLabels = {
  scheduled: 'Đã lập lịch',
  on_sale: 'Đang mở bán',
  started: 'Đang chiếu',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã hủy',
};
const statusVariants = {
  scheduled: 'outline',
  on_sale: 'success',
  started: 'default',
  completed: 'secondary',
  cancelled: 'destructive',
};
const toLocalDateTimeInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const dateTime = (value) =>
  new Date(value).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });

function ShowtimeDialog({ open, onOpenChange, cinemas, movies, rooms, onSave, user, showtime }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [cinemaId, setCinemaId] = useState(
    showtime?.cinemaId ?? user?.cinemaId ?? cinemas[0]?.id ?? ''
  );
  const [movieId, setMovieId] = useState(showtime?.movieId ?? movies[0]?.id ?? '');
  const [roomId, setRoomId] = useState(showtime?.roomId ?? '');
  const [format, setFormat] = useState(showtime?.format ?? '2d');
  const [startsAt, setStartsAt] = useState(toLocalDateTimeInput(showtime?.startsAt));
  const availableRooms = rooms.filter(
    (room) => room.cinemaId === cinemaId && room.status === 'active'
  );

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave(
        {
          cinemaId,
          movieId,
          roomId,
          format,
          startsAt: new Date(startsAt).toISOString(),
          status: showtime?.status ?? 'scheduled',
        },
        showtime?.id
      );
      onOpenChange(false);
    } catch (err) {
      setError(err?.detail || 'Không thể lưu suất chiếu.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy="showtime-dialog-title"
      className="max-h-[90vh] max-w-2xl overflow-y-auto"
    >
      <DialogHeader>
        <DialogTitle id="showtime-dialog-title">
          {showtime ? 'Sửa suất chiếu' : 'Lập suất chiếu'}
        </DialogTitle>
        <DialogDescription>
          Chọn phim, cụm rạp, phòng, định dạng và thời điểm bắt đầu. Giá ghế được chụp tại lúc lập
          lịch.
        </DialogDescription>
      </DialogHeader>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <label className="space-y-1 text-sm font-medium">
          Cụm rạp
          <Select
            required
            value={cinemaId}
            disabled={user?.role !== 'admin'}
            onChange={(e) => {
              setCinemaId(e.target.value);
              setRoomId('');
            }}
          >
            {cinemas.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Phim
          <Select required value={movieId} onChange={(e) => setMovieId(e.target.value)}>
            {movies
              .filter((movie) => movie.status === 'published')
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Phòng chiếu
          <Select required value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">Chọn phòng</option>
            {availableRooms.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.seatCount} ghế
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Định dạng
          <Select value={format} onChange={(e) => setFormat(e.target.value)}>
            {Object.entries(formatLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium sm:col-span-2">
          Ngày giờ bắt đầu
          <Input
            required
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
        </label>
        {error && (
          <Alert variant="destructive" className="sm:col-span-2">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter className="sm:col-span-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
          <Button type="submit" disabled={saving || !availableRooms.length}>
            {saving ? 'Đang lưu…' : 'Lưu suất chiếu'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

export default function ShowtimesManagementPage() {
  const { user } = useAuthState();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [format, setFormat] = useState('');
  const [date, setDate] = useState('');
  const [sort, setSort] = useState('startsAt');
  const [order, setOrder] = useState('asc');
  const [editor, setEditor] = useState(undefined);
  const [notice, setNotice] = useState('');
  const params = useMemo(() => {
    const value = new URLSearchParams({ page: String(page), pageSize: '10', sort, order });
    if (search.trim()) value.set('q', search.trim());
    if (status) value.set('status', status);
    if (format) value.set('format', format);
    if (date) {
      value.set('dateFrom', date);
      value.set('dateTo', date);
    }
    return value.toString();
  }, [page, search, status, format, date, sort, order]);
  const showtimesQuery = useQuery({
    queryKey: ['admin-showtimes', page, search, status, format, date, sort, order],
    queryFn: ({ signal }) => apiFetch(`${URL}?${params}`, { signal }),
  });
  const cinemasQuery = useQuery({
    queryKey: ['public-cinemas'],
    queryFn: ({ signal }) => apiFetch('/api/v1/cinemas?pageSize=100', { signal }),
  });
  const moviesQuery = useQuery({
    queryKey: ['public-movies-select'],
    queryFn: ({ signal }) => apiFetch('/api/v1/movies?pageSize=100&sort=title', { signal }),
  });
  const roomsQuery = useQuery({
    queryKey: ['admin-rooms-select'],
    queryFn: ({ signal }) => apiFetch('/api/v1/admin/rooms?pageSize=100&status=active', { signal }),
  });
  const mutation = useMutation({
    mutationFn: ({ payload, id }) =>
      apiFetch(id ? `${URL}/${id}` : URL, { method: id ? 'PUT' : 'POST', body: payload }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin-showtimes'] });
      setEditor(undefined);
      setNotice('Đã lưu suất chiếu.');
    },
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, status: next }) =>
      apiFetch(`${URL}/${id}/status`, { method: 'PATCH', body: { status: next } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin-showtimes'] }),
  });
  const cancelMutation = useMutation({
    mutationFn: (id) => apiFetch(`${URL}/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin-showtimes'] }),
  });
  const cinemas = cinemasQuery.data?.data ?? [];
  const movies = moviesQuery.data?.data ?? [];
  const rooms = roomsQuery.data?.data ?? [];
  const canCreate = ![cinemasQuery, moviesQuery, roomsQuery].some(
    (query) => query.isLoading || query.isError
  );
  const actions = (showtime) => (
    <div className="flex flex-wrap justify-end gap-2">
      {showtime.status === 'scheduled' && (
        <>
          <Button size="sm" variant="outline" onClick={() => setEditor(showtime)}>
            Sửa
          </Button>
          <Button
            size="sm"
            onClick={() => statusMutation.mutate({ id: showtime.id, status: 'on_sale' })}
          >
            Mở bán
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => cancelMutation.mutate(showtime.id)}
          >
            Hủy
          </Button>
        </>
      )}
      {showtime.status === 'on_sale' && (
        <>
          <Button
            size="sm"
            onClick={() => statusMutation.mutate({ id: showtime.id, status: 'started' })}
          >
            Bắt đầu
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => cancelMutation.mutate(showtime.id)}
          >
            Hủy
          </Button>
        </>
      )}
      {showtime.status === 'started' && (
        <Button
          size="sm"
          onClick={() => statusMutation.mutate({ id: showtime.id, status: 'completed' })}
        >
          Hoàn tất
        </Button>
      )}
    </div>
  );
  const columns = [
    {
      key: 'startsAt',
      label: 'Ngày giờ',
      sortKey: 'startsAt',
      render: (item) => <strong>{dateTime(item.startsAt)}</strong>,
    },
    { key: 'movieTitle', label: 'Phim', sortKey: 'movieTitle' },
    { key: 'cinemaName', label: 'Cụm rạp', sortKey: 'cinemaName' },
    { key: 'roomName', label: 'Phòng' },
    { key: 'format', label: 'Định dạng', render: (item) => formatLabels[item.format] },
    { key: 'seatCount', label: 'Ghế' },
    {
      key: 'status',
      label: 'Trạng thái',
      render: (item) => (
        <Badge variant={statusVariants[item.status]}>{statusLabels[item.status]}</Badge>
      ),
    },
    { key: 'actions', label: 'Thao tác', cellClassName: 'text-right', render: actions },
  ];
  const meta = showtimesQuery.data?.meta ?? { page, pageSize: 10, total: 0, totalPages: 1 };
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-foreground pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Vận hành
          </p>
          <h1 className="mt-1 text-2xl font-black uppercase sm:text-3xl">Quản lý suất chiếu</h1>
        </div>
        <Button disabled={!canCreate} onClick={() => setEditor(null)}>
          <Plus className="h-4 w-4" /> Lập suất chiếu
        </Button>
      </div>
      {notice && (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      {(mutation.error || statusMutation.error || cancelMutation.error) && (
        <Alert variant="destructive">
          <AlertDescription>
            {(mutation.error || statusMutation.error || cancelMutation.error)?.detail ||
              'Không thể cập nhật suất chiếu.'}
          </AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute top-3.5 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Tìm suất chiếu"
              placeholder="Tìm phim, cụm rạp, phòng…"
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            aria-label="Lọc trạng thái"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Mọi trạng thái</option>
            {Object.entries(statusLabels).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Lọc định dạng"
            value={format}
            onChange={(e) => {
              setFormat(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Mọi định dạng</option>
            {Object.entries(formatLabels).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Lọc theo ngày"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>
      <Card>
        <DataTable
          label="Danh sách suất chiếu"
          columns={columns}
          rows={showtimesQuery.data?.data ?? []}
          getRowId={(item) => item.id}
          isLoading={showtimesQuery.isLoading}
          error={showtimesQuery.error}
          onRetry={() => showtimesQuery.refetch()}
          meta={meta}
          onPageChange={setPage}
          sort={sort}
          order={order}
          onSortChange={(nextSort, nextOrder) => {
            setSort(nextSort);
            setOrder(nextOrder);
            setPage(1);
          }}
          emptyTitle="Chưa có suất chiếu"
          emptyAction={
            <Button disabled={!canCreate} onClick={() => setEditor(null)}>
              Lập suất đầu tiên
            </Button>
          }
        />
      </Card>
      {editor !== undefined && (
        <ShowtimeDialog
          key={editor?.id ?? 'new'}
          open
          onOpenChange={(open) => !open && setEditor(undefined)}
          showtime={editor}
          cinemas={cinemas}
          movies={movies}
          rooms={rooms}
          user={user}
          onSave={(payload, id) => mutation.mutateAsync({ payload, id })}
        />
      )}
    </section>
  );
}

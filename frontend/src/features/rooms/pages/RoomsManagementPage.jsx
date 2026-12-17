import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { roomInputSchema } from '@cinema/shared';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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

const ROOMS_URL = '/api/v1/admin/rooms';
const ROOM_TYPES = [
  { value: 'standard', label: 'Thường' },
  { value: 'vip', label: 'VIP' },
  { value: 'couple', label: 'Đôi' },
];

function roomToRows(room) {
  if (!room?.seats?.length) return [];
  const grouped = new Map();
  for (const seat of room.seats) {
    if (!grouped.has(seat.rowLabel)) grouped.set(seat.rowLabel, []);
    grouped.get(seat.rowLabel).push(seat);
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, seats]) => ({
      label,
      type: seats[0].seatType,
      count: seats.length,
    }));
}

function buildSeatLayout(rows) {
  return rows.flatMap((row) => {
    const count = Number(row.count);
    if (!row.label.trim() || !Number.isInteger(count) || count < 1) return [];
    return Array.from({ length: count }, (_, index) => {
      const colNumber = index + 1;
      const coupleGroup =
        row.type === 'couple' ? `${row.label.trim()}-${Math.ceil(colNumber / 2)}` : null;
      return {
        seatCode: `${row.label.trim()}${colNumber}`,
        rowLabel: row.label.trim(),
        colNumber,
        seatType: row.type,
        coupleGroup,
        isBlocked: false,
      };
    });
  });
}

function RoomFormDialog({ open, onOpenChange, room, cinemas, onSave }) {
  const initialRows = roomToRows(room);
  const [rows, setRows] = useState(initialRows);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(roomInputSchema),
    defaultValues: room
      ? {
          cinemaId: room.cinemaId,
          name: room.name,
          screenType: room.screenType,
          status: room.status,
          seats: room.seats,
        }
      : {
          cinemaId: cinemas[0]?.id ?? '',
          name: '',
          screenType: 'standard',
          status: 'active',
          seats: [],
        },
  });

  function updateRows(nextRows) {
    setRows(nextRows);
    setValue('seats', buildSeatLayout(nextRows), { shouldValidate: true, shouldDirty: true });
  }

  function addRow() {
    const nextIndex = rows.length;
    const defaultLabel = String.fromCharCode(65 + (nextIndex % 26));
    updateRows([...rows, { label: defaultLabel, type: 'standard', count: 10 }]);
  }

  async function submit(values) {
    try {
      await onSave({ ...values, seats: buildSeatLayout(rows) });
      onOpenChange(false);
    } catch (error) {
      setError('root.server', { message: error?.detail || 'Không thể lưu phòng chiếu.' });
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy="room-form-title"
      className="max-h-[92vh] max-w-4xl overflow-y-auto"
    >
      <DialogHeader>
        <DialogTitle id="room-form-title">
          {room ? 'Chỉnh sửa phòng chiếu' : 'Thêm phòng chiếu'}
        </DialogTitle>
        <DialogDescription>
          Thiết lập thông tin phòng và sơ đồ ghế theo từng hàng.
        </DialogDescription>
      </DialogHeader>
      <form noValidate className="space-y-5" onSubmit={handleSubmit(submit)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="room-cinema" className="text-sm font-medium">
              Cụm rạp
            </label>
            <Select
              id="room-cinema"
              aria-invalid={Boolean(errors.cinemaId)}
              {...register('cinemaId')}
            >
              <option value="">Chọn cụm rạp</option>
              {cinemas.map((cinema) => (
                <option key={cinema.id} value={cinema.id}>
                  {cinema.name} · {cinema.city}
                </option>
              ))}
            </Select>
            {errors.cinemaId && (
              <p role="alert" className="text-sm text-destructive">
                Vui lòng chọn cụm rạp.
              </p>
            )}
          </div>
          <div className="space-y-1">
            <label htmlFor="room-name" className="text-sm font-medium">
              Tên phòng
            </label>
            <Input
              id="room-name"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'room-name-error' : undefined}
              {...register('name')}
            />
            {errors.name && (
              <p id="room-name-error" role="alert" className="text-sm text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <label htmlFor="room-screen-type" className="text-sm font-medium">
              Loại màn hình
            </label>
            <Select id="room-screen-type" {...register('screenType')}>
              <option value="standard">Thường</option>
              <option value="imax">IMAX</option>
            </Select>
          </div>
          <div className="space-y-1">
            <label htmlFor="room-status" className="text-sm font-medium">
              Trạng thái
            </label>
            <Select id="room-status" {...register('status')}>
              <option value="active">Đang hoạt động</option>
              <option value="inactive">Ngừng hoạt động</option>
            </Select>
          </div>
        </div>

        <section
          className="space-y-3 border-t border-border pt-4"
          aria-labelledby="room-layout-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 id="room-layout-heading" className="font-bold uppercase">
                Sơ đồ ghế
              </h3>
              <p className="text-sm text-muted-foreground">
                Mỗi hàng có số ghế và loại ghế riêng. Ghế đôi cần số lượng chẵn.
              </p>
            </div>
            <Button type="button" variant="outline" onClick={addRow}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Thêm hàng
            </Button>
          </div>

          {rows.length === 0 ? (
            <div className="border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Chưa có hàng ghế. Thêm hàng để bắt đầu tạo sơ đồ.
            </div>
          ) : (
            <div className="space-y-3">
              {rows.map((row, index) => (
                <div
                  key={`${row.label}-${index}`}
                  className="grid items-end gap-3 border border-border p-3 sm:grid-cols-[minmax(5rem,0.7fr)_minmax(7rem,1fr)_minmax(8rem,1fr)_auto]"
                >
                  <div className="space-y-1">
                    <label htmlFor={`room-row-${index}`} className="text-xs font-medium">
                      Hàng
                    </label>
                    <Input
                      id={`room-row-${index}`}
                      maxLength={8}
                      value={row.label}
                      onChange={(event) =>
                        updateRows(
                          rows.map((item, i) =>
                            i === index
                              ? { ...item, label: event.target.value.toUpperCase() }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`room-row-count-${index}`} className="text-xs font-medium">
                      Số ghế
                    </label>
                    <Input
                      id={`room-row-count-${index}`}
                      type="number"
                      min="1"
                      max="100"
                      value={row.count}
                      onChange={(event) =>
                        updateRows(
                          rows.map((item, i) =>
                            i === index ? { ...item, count: Number(event.target.value) } : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`room-row-type-${index}`} className="text-xs font-medium">
                      Loại ghế của hàng
                    </label>
                    <Select
                      id={`room-row-type-${index}`}
                      value={row.type}
                      onChange={(event) =>
                        updateRows(
                          rows.map((item, i) =>
                            i === index ? { ...item, type: event.target.value } : item
                          )
                        )
                      }
                    >
                      {ROOM_TYPES.map((type) => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Xóa hàng ${row.label}`}
                    onClick={() => updateRows(rows.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <div
                    className="flex flex-wrap items-center justify-center gap-1 border-t border-border pt-3 sm:col-span-4"
                    aria-label={`Bản xem trước hàng ${row.label}`}
                  >
                    {Array.from(
                      { length: Math.min(Number(row.count) || 0, 100) },
                      (_, seatIndex) => (
                        <span
                          key={seatIndex}
                          title={`${row.label}${seatIndex + 1} · ${ROOM_TYPES.find((type) => type.value === row.type)?.label}`}
                          className={`flex h-7 min-w-7 items-center justify-center border px-1 text-[10px] font-bold ${row.type === 'couple' ? 'border-[#FAAB67] bg-[#FFF7ED]' : row.type === 'vip' ? 'border-foreground bg-muted' : 'border-border bg-white'}`}
                        >
                          {row.label}
                          {seatIndex + 1}
                        </span>
                      )
                    )}
                  </div>
                  {row.type === 'couple' && Number(row.count) % 2 !== 0 && (
                    <p role="alert" className="text-sm text-destructive sm:col-span-4">
                      Hàng ghế đôi phải có số ghế chẵn để ghép thành cặp.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
          {errors.seats && (
            <p role="alert" className="text-sm text-destructive">
              {errors.seats.message || 'Sơ đồ ghế chưa hợp lệ.'}
            </p>
          )}
        </section>

        {errors.root?.server && (
          <Alert variant="destructive">
            <AlertDescription>{errors.root.server.message}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Hủy
          </Button>
          <Button type="submit" disabled={isSubmitting || cinemas.length === 0}>
            {isSubmitting ? 'Đang lưu…' : 'Lưu phòng và sơ đồ ghế'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

export default function RoomsManagementPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [cinemaId, setCinemaId] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState('asc');
  const [editor, setEditor] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [notice, setNotice] = useState(null);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '10', sort, order });
    if (q.trim()) params.set('q', q.trim());
    if (cinemaId) params.set('cinemaId', cinemaId);
    if (status) params.set('status', status);
    return params.toString();
  }, [page, q, cinemaId, status, sort, order]);

  const roomsQuery = useQuery({
    queryKey: ['admin-rooms', page, q, cinemaId, status, sort, order],
    queryFn: ({ signal }) => apiFetch(`${ROOMS_URL}?${queryString}`, { signal }),
  });
  const cinemasQuery = useQuery({
    queryKey: ['active-cinemas-for-rooms'],
    queryFn: ({ signal }) => apiFetch('/api/v1/cinemas?pageSize=100', { signal }),
  });
  const cinemas = cinemasQuery.data?.data ?? [];

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      apiFetch(id ? `${ROOMS_URL}/${id}` : ROOMS_URL, {
        method: id ? 'PUT' : 'POST',
        body: payload,
      }),
    onSuccess: (_data, variables) => {
      client.invalidateQueries({ queryKey: ['admin-rooms'] });
      setNotice({
        type: 'success',
        text: variables.id ? 'Đã cập nhật phòng và sơ đồ ghế.' : 'Đã tạo phòng và sơ đồ ghế.',
      });
    },
  });
  const archiveMutation = useMutation({
    mutationFn: (id) => apiFetch(`${ROOMS_URL}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin-rooms'] });
      setArchiveTarget(null);
      setNotice({ type: 'success', text: 'Đã ngừng hoạt động phòng chiếu.' });
    },
  });

  const openCreate = () => {
    setEditor(null);
    setEditorOpen(true);
  };
  const rows = roomsQuery.data?.data ?? [];
  const meta = roomsQuery.data?.meta ?? { page, pageSize: 10, total: 0, totalPages: 1 };
  const columns = [
    {
      key: 'name',
      label: 'Phòng chiếu',
      sortKey: 'name',
      render: (room) => (
        <>
          <strong className="block">{room.name}</strong>
          <span className="text-xs text-muted-foreground">{room.cinemaName}</span>
        </>
      ),
    },
    {
      key: 'screenType',
      label: 'Màn hình',
      render: (room) => (room.screenType === 'imax' ? 'IMAX' : 'Thường'),
    },
    { key: 'seatCount', label: 'Số ghế', render: (room) => `${room.seatCount} ghế` },
    {
      key: 'status',
      label: 'Trạng thái',
      render: (room) => (
        <Badge variant={room.status === 'active' ? 'success' : 'outline'}>
          {room.status === 'active' ? 'Đang hoạt động' : 'Ngừng hoạt động'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      cellClassName: 'text-right',
      render: (room) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={async () => {
              try {
                const response = await apiFetch(`${ROOMS_URL}/${room.id}`);
                setEditor(response.data);
                setEditorOpen(true);
              } catch (error) {
                setNotice({
                  type: 'destructive',
                  text: error?.detail || 'Không thể tải sơ đồ ghế.',
                });
              }
            }}
          >
            Sửa sơ đồ
          </Button>
          {room.status === 'active' && (
            <Button
              variant="destructive"
              size="sm"
              className="min-h-11"
              onClick={() => setArchiveTarget(room)}
            >
              Ngừng hoạt động
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-foreground pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Danh mục vận hành
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight uppercase sm:text-3xl">
            Phòng chiếu
          </h1>
        </div>
        <Button
          onClick={openCreate}
          disabled={cinemasQuery.isLoading || cinemasQuery.isError || cinemas.length === 0}
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Thêm phòng
        </Button>
      </div>
      {notice && (
        <Alert variant={notice.type}>
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      )}
      {cinemasQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>Không tải được cụm rạp</AlertTitle>
          <AlertDescription>{cinemasQuery.error?.detail || 'Vui lòng thử lại.'}</AlertDescription>
        </Alert>
      )}
      {archiveMutation.isError && (
        <Alert variant="destructive">
          <AlertTitle>Không thể ngừng hoạt động phòng chiếu</AlertTitle>
          <AlertDescription>
            {archiveMutation.error?.detail || 'Vui lòng thử lại.'}
          </AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-3">
          <Input
            aria-label="Tìm phòng hoặc cụm rạp"
            placeholder="Tên phòng hoặc cụm rạp…"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
          />
          <Select
            aria-label="Lọc theo cụm rạp"
            value={cinemaId}
            onChange={(event) => {
              setCinemaId(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả cụm rạp</option>
            {cinemas.map((cinema) => (
              <option key={cinema.id} value={cinema.id}>
                {cinema.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Lọc trạng thái phòng"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </Select>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            rows={rows}
            getRowId={(room) => room.id}
            isLoading={roomsQuery.isLoading}
            error={roomsQuery.isError ? roomsQuery.error : null}
            onRetry={() => roomsQuery.refetch()}
            emptyTitle="Chưa có phòng chiếu phù hợp"
            emptyDescription="Thử thay đổi bộ lọc hoặc thêm phòng mới."
            emptyAction={
              <Button onClick={openCreate} disabled={cinemas.length === 0}>
                Thêm phòng
              </Button>
            }
            meta={meta}
            onPageChange={setPage}
            sort={sort}
            order={order}
            onSortChange={(nextSort, nextOrder) => {
              setSort(nextSort);
              setOrder(nextOrder);
              setPage(1);
            }}
            label="Danh sách phòng chiếu"
          />
        </CardContent>
      </Card>
      <RoomFormDialog
        key={`${editor?.id ?? 'new'}-${editorOpen}`}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        room={editor}
        cinemas={cinemas}
        onSave={(payload) => saveMutation.mutateAsync({ id: editor?.id, payload })}
      />
      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        labelledBy="archive-room-title"
      >
        <DialogHeader>
          <DialogTitle id="archive-room-title">Xác nhận ngừng hoạt động phòng</DialogTitle>
          <DialogDescription>
            Phòng “{archiveTarget?.name}” sẽ không được dùng cho suất chiếu mới.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setArchiveTarget(null)}
            disabled={archiveMutation.isPending}
          >
            Hủy
          </Button>
          <Button
            variant="destructive"
            onClick={() => archiveTarget && archiveMutation.mutate(archiveTarget.id)}
            disabled={archiveMutation.isPending}
          >
            {archiveMutation.isPending ? 'Đang lưu…' : 'Ngừng hoạt động'}
          </Button>
        </DialogFooter>
      </Dialog>
    </section>
  );
}

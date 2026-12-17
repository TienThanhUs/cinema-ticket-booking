import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { cinemaInputSchema } from '@cinema/shared';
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

const URL = '/api/v1/admin/cinemas';
const EMPTY_CINEMA = { name: '', slug: '', address: '', city: '', status: 'active' };

function CinemaFormDialog({ open, onOpenChange, cinema, onSave }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(cinemaInputSchema),
    defaultValues: cinema ?? EMPTY_CINEMA,
  });

  async function submit(values) {
    try {
      await onSave(values);
      onOpenChange(false);
    } catch (error) {
      setError('root.server', { message: error?.detail || 'Không thể lưu cụm rạp.' });
    }
  }

  const errorText = (field, message) =>
    message && (
      <p id={`cinema-${field}-error`} role="alert" className="text-sm text-destructive">
        {message}
      </p>
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange} labelledBy="cinema-form-title">
      <DialogHeader>
        <DialogTitle id="cinema-form-title">
          {cinema ? 'Chỉnh sửa cụm rạp' : 'Thêm cụm rạp'}
        </DialogTitle>
        <DialogDescription>Nhập tên và địa chỉ cụm rạp.</DialogDescription>
      </DialogHeader>
      <form noValidate className="grid gap-4" onSubmit={handleSubmit(submit)}>
        {[
          ['name', 'Tên cụm rạp', 'Ví dụ: CGV Vincom Đồng Khởi'],
          ['slug', 'Slug', 'cgv-vincom-dong-khoi'],
          ['address', 'Địa chỉ', 'Số nhà, đường, phường'],
          ['city', 'Tỉnh / thành phố', 'Thành phố Hồ Chí Minh'],
        ].map(([field, label, placeholder]) => (
          <div key={field} className="space-y-1">
            <label htmlFor={`cinema-${field}`} className="text-sm font-medium">
              {label}
            </label>
            <Input
              id={`cinema-${field}`}
              placeholder={placeholder}
              aria-invalid={Boolean(errors[field])}
              aria-describedby={errors[field] ? `cinema-${field}-error` : undefined}
              {...register(field)}
            />
            {errorText(field, errors[field]?.message)}
          </div>
        ))}
        <div className="space-y-1">
          <label htmlFor="cinema-status" className="text-sm font-medium">
            Trạng thái
          </label>
          <Select id="cinema-status" {...register('status')}>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </Select>
        </div>
        {errors.root?.server && (
          <Alert variant="destructive">
            <AlertDescription>{errors.root.server.message}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang lưu…' : 'Lưu cụm rạp'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

export default function CinemasManagementPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState('asc');
  const [editor, setEditor] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [notice, setNotice] = useState(null);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '10', sort, order });
    if (q.trim()) params.set('q', q.trim());
    if (city.trim()) params.set('city', city.trim());
    if (status) params.set('status', status);
    return params.toString();
  }, [page, q, city, status, sort, order]);

  const query = useQuery({
    queryKey: ['admin-cinemas', page, q, city, status, sort, order],
    queryFn: ({ signal }) => apiFetch(`${URL}?${queryString}`, { signal }),
  });
  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      apiFetch(id ? `${URL}/${id}` : URL, {
        method: id ? 'PUT' : 'POST',
        body: payload,
      }),
    onSuccess: (_data, variables) => {
      client.invalidateQueries({ queryKey: ['admin-cinemas'] });
      setNotice({
        type: 'success',
        text: variables.id ? 'Đã cập nhật cụm rạp.' : 'Đã thêm cụm rạp.',
      });
    },
  });
  const deactivateMutation = useMutation({
    mutationFn: (id) => apiFetch(`${URL}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin-cinemas'] });
      setDeactivateTarget(null);
      setNotice({ type: 'success', text: 'Đã ngừng hoạt động cụm rạp.' });
    },
  });

  const openCreate = () => {
    setEditor(null);
    setEditorOpen(true);
  };
  const rows = query.data?.data ?? [];
  const meta = query.data?.meta ?? { page, pageSize: 10, total: 0, totalPages: 1 };
  const columns = [
    {
      key: 'name',
      label: 'Cụm rạp',
      sortKey: 'name',
      render: (cinema) => (
        <>
          <strong className="block">{cinema.name}</strong>
          <span className="text-xs text-muted-foreground">{cinema.slug}</span>
        </>
      ),
    },
    { key: 'address', label: 'Địa chỉ' },
    { key: 'city', label: 'Tỉnh / thành phố', sortKey: 'city' },
    {
      key: 'status',
      label: 'Trạng thái',
      render: (cinema) => (
        <Badge variant={cinema.status === 'active' ? 'success' : 'outline'}>
          {cinema.status === 'active' ? 'Đang hoạt động' : 'Ngừng hoạt động'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      cellClassName: 'text-right',
      render: (cinema) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={() => {
              setEditor(cinema);
              setEditorOpen(true);
            }}
          >
            Sửa
          </Button>
          {cinema.status === 'active' && (
            <Button
              variant="destructive"
              size="sm"
              className="min-h-11"
              onClick={() => setDeactivateTarget(cinema)}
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
          <h1 className="mt-1 text-2xl font-black tracking-tight uppercase sm:text-3xl">Cụm rạp</h1>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Thêm cụm rạp
        </Button>
      </div>

      {notice && (
        <Alert variant={notice.type}>
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      )}
      {deactivateMutation.isError && (
        <Alert variant="destructive">
          <AlertTitle>Không thể ngừng hoạt động cụm rạp</AlertTitle>
          <AlertDescription>
            {deactivateMutation.error?.detail || 'Vui lòng thử lại.'}
          </AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-3">
          <Input
            aria-label="Tìm cụm rạp"
            placeholder="Tên hoặc địa chỉ…"
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
          />
          <Input
            aria-label="Lọc theo tỉnh thành"
            placeholder="Tỉnh / thành phố"
            value={city}
            onChange={(event) => {
              setCity(event.target.value);
              setPage(1);
            }}
          />
          <Select
            aria-label="Lọc trạng thái"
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
            getRowId={(cinema) => cinema.id}
            isLoading={query.isLoading}
            error={query.isError ? query.error : null}
            onRetry={() => query.refetch()}
            emptyTitle="Chưa có cụm rạp phù hợp"
            emptyDescription="Thử thay đổi từ khóa hoặc bộ lọc."
            emptyAction={<Button onClick={openCreate}>Thêm cụm rạp</Button>}
            meta={meta}
            onPageChange={setPage}
            sort={sort}
            order={order}
            onSortChange={(nextSort, nextOrder) => {
              setSort(nextSort);
              setOrder(nextOrder);
              setPage(1);
            }}
            label="Danh sách cụm rạp"
          />
        </CardContent>
      </Card>

      <CinemaFormDialog
        key={`${editor?.id ?? 'new'}-${editorOpen}`}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        cinema={editor}
        onSave={(payload) => saveMutation.mutateAsync({ id: editor?.id, payload })}
      />
      <Dialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        labelledBy="deactivate-cinema-title"
      >
        <DialogHeader>
          <DialogTitle id="deactivate-cinema-title">Xác nhận ngừng hoạt động</DialogTitle>
          <DialogDescription>
            Cụm rạp “{deactivateTarget?.name}” sẽ không xuất hiện trong danh sách công khai.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setDeactivateTarget(null)}
            disabled={deactivateMutation.isPending}
          >
            Hủy
          </Button>
          <Button
            variant="destructive"
            onClick={() => deactivateTarget && deactivateMutation.mutate(deactivateTarget.id)}
            disabled={deactivateMutation.isPending}
          >
            {deactivateMutation.isPending ? 'Đang lưu…' : 'Ngừng hoạt động'}
          </Button>
        </DialogFooter>
      </Dialog>
    </section>
  );
}

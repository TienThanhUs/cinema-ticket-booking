import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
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

const URL = '/api/v1/admin/pricing';
const formats = { '2d': '2D', '3d': '3D', imax: 'IMAX' };
const seats = { standard: 'Ghế thường', vip: 'Ghế VIP', couple: 'Ghế đôi' };
const money = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);

function PricingDialog({ open, onClose, cinemas, rule, onSave }) {
  const [cinemaId, setCinemaId] = useState(rule?.cinemaId ?? cinemas[0]?.id ?? '');
  const [format, setFormat] = useState(rule?.format ?? '2d');
  const [seatType, setSeatType] = useState(rule?.seatType ?? 'standard');
  const [unitPrice, setUnitPrice] = useState(String(rule?.unitPrice ?? ''));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave({ cinemaId, format, seatType, unitPrice: Number(unitPrice) }, rule?.id);
      onClose();
    } catch (err) {
      setError(err?.detail || 'Không thể lưu đơn giá.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => !value && onClose()}
      labelledBy="pricing-dialog-title"
      className="max-w-xl"
    >
      <DialogHeader>
        <DialogTitle id="pricing-dialog-title">{rule ? 'Sửa đơn giá' : 'Thêm đơn giá'}</DialogTitle>
        <DialogDescription>
          Giá được áp dụng theo cụm rạp, định dạng phim và loại ghế. Ghế đôi tính theo hai ghế.
        </DialogDescription>
      </DialogHeader>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <label className="space-y-1 text-sm font-medium sm:col-span-2">
          Cụm rạp
          <Select required value={cinemaId} onChange={(e) => setCinemaId(e.target.value)}>
            {cinemas
              .filter((item) => item.status === 'active')
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Định dạng
          <Select value={format} onChange={(e) => setFormat(e.target.value)}>
            {Object.entries(formats).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Loại ghế
          <Select value={seatType} onChange={(e) => setSeatType(e.target.value)}>
            {Object.entries(seats).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium sm:col-span-2">
          Giá một ghế (VND)
          <Input
            required
            type="number"
            min="0"
            max="100000000"
            step="1000"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
          />
        </label>
        {error && (
          <Alert variant="destructive" className="sm:col-span-2">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter className="sm:col-span-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" disabled={saving || !cinemas.length}>
            {saving ? 'Đang lưu…' : 'Lưu đơn giá'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

export default function PricingManagementPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [cinemaId, setCinemaId] = useState('');
  const [format, setFormat] = useState('');
  const [sort, setSort] = useState('cinemaName');
  const [order, setOrder] = useState('asc');
  const [editor, setEditor] = useState(undefined);
  const [notice, setNotice] = useState('');
  const cinemasQuery = useQuery({
    queryKey: ['pricing-cinemas'],
    queryFn: ({ signal }) => apiFetch('/api/v1/cinemas?pageSize=100', { signal }),
  });
  const cinemas = cinemasQuery.data?.data ?? [];
  const params = useMemo(() => {
    const value = new URLSearchParams({ page: String(page), pageSize: '10', sort, order });
    if (cinemaId) value.set('cinemaId', cinemaId);
    if (format) value.set('format', format);
    if (search) value.set('seatType', search);
    return value.toString();
  }, [page, cinemaId, format, search, sort, order]);
  const query = useQuery({
    queryKey: ['pricing-rules', page, cinemaId, format, search, sort, order],
    queryFn: ({ signal }) => apiFetch(`${URL}?${params}`, { signal }),
  });
  const save = useMutation({
    mutationFn: ({ payload, id }) =>
      apiFetch(id ? `${URL}/${id}` : URL, { method: id ? 'PUT' : 'POST', body: payload }),
    onSuccess: (_data, { id }) => {
      client.invalidateQueries({ queryKey: ['pricing-rules'] });
      setEditor(undefined);
      setNotice(id ? 'Đã cập nhật đơn giá.' : 'Đã tạo đơn giá.');
    },
  });
  const remove = useMutation({
    mutationFn: (id) => apiFetch(`${URL}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['pricing-rules'] });
      setNotice('Đã xóa đơn giá.');
    },
  });
  const columns = [
    { key: 'cinemaName', label: 'Cụm rạp', sortKey: 'cinemaName' },
    { key: 'format', label: 'Định dạng', render: (row) => formats[row.format] },
    { key: 'seatType', label: 'Loại ghế', render: (row) => seats[row.seatType] },
    {
      key: 'unitPrice',
      label: 'Giá một ghế',
      render: (row) => <strong>{money(row.unitPrice)}</strong>,
    },
    {
      key: 'actions',
      label: 'Thao tác',
      cellClassName: 'text-right',
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditor(row)}>
            Sửa
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => {
              if (
                window.confirm(
                  `Xóa giá ${seats[row.seatType]} · ${formats[row.format]} tại ${row.cinemaName}?`
                )
              )
                remove.mutate(row.id);
            }}
          >
            Xóa
          </Button>
        </div>
      ),
    },
  ];
  const meta = query.data?.meta ?? { page, pageSize: 10, total: 0, totalPages: 1 };
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-foreground pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-muted-foreground uppercase">
            Cấu hình bán vé
          </p>
          <h1 className="mt-1 text-2xl font-black uppercase sm:text-3xl">Bảng giá</h1>
        </div>
        <Button
          disabled={cinemasQuery.isLoading || cinemasQuery.isError || !cinemas.length}
          onClick={() => setEditor(null)}
        >
          <Plus className="h-4 w-4" /> Thêm đơn giá
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Mỗi tổ hợp cụm rạp + định dạng + loại ghế có một giá. Vé ghế đôi bằng tổng giá của hai ghế
        đôi trong nhóm.
      </p>
      {notice && (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      {(save.error || remove.error) && (
        <Alert variant="destructive">
          <AlertDescription>
            {(save.error || remove.error)?.detail || 'Không thể cập nhật bảng giá.'}
          </AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-3">
          <div className="relative">
            <Search className="absolute top-3.5 left-3 h-4 w-4 text-muted-foreground" />
            <Select
              aria-label="Lọc loại ghế"
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Mọi loại ghế</option>
              {Object.entries(seats).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <Select
            aria-label="Lọc cụm rạp"
            value={cinemaId}
            onChange={(e) => {
              setCinemaId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Mọi cụm rạp</option>
            {cinemas.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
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
            {Object.entries(formats).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>
      <Card>
        <DataTable
          label="Bảng đơn giá vé"
          columns={columns}
          rows={query.data?.data ?? []}
          getRowId={(row) => row.id}
          isLoading={query.isLoading}
          error={query.error}
          onRetry={() => query.refetch()}
          meta={meta}
          onPageChange={setPage}
          sort={sort}
          order={order}
          onSortChange={(nextSort, nextOrder) => {
            setSort(nextSort);
            setOrder(nextOrder);
            setPage(1);
          }}
          emptyTitle="Chưa cấu hình đơn giá"
          emptyAction={<Button onClick={() => setEditor(null)}>Thêm đơn giá đầu tiên</Button>}
        />
      </Card>
      {editor !== undefined && (
        <PricingDialog
          key={editor?.id ?? 'new'}
          open
          onClose={() => setEditor(undefined)}
          rule={editor}
          cinemas={cinemas}
          onSave={(payload, id) => save.mutateAsync({ payload, id })}
        />
      )}
    </section>
  );
}

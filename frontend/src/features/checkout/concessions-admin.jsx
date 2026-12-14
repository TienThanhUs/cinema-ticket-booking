import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { concessionInput, formatCurrency } from '@cinema/shared';
import { apiFetch } from '../../lib/api.js';
import { Button, Card, Field, Page } from '../../components/ui/checkout-controls.jsx';

const base = '/api/v1/admin/concessions';
const empty = { name: '', description: '', price: 0, active: true };

function Editor({ item, onSave, onCancel }) {
  const { id, ...initial } = item ?? empty;
  const {
    register,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm({
    resolver: zodResolver(concessionInput),
    defaultValues: initial,
  });
  const mutation = useMutation({
    mutationFn: (body) =>
      apiFetch(id ? base + '/' + id : base, {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: onSave,
    onError: (error) => setError('root.server', { message: error.message }),
  });

  return (
    <Card className="grid gap-4">
      <h2 className="text-lg font-semibold">{id ? 'Sửa món' : 'Thêm món'}</h2>
      <form
        noValidate
        className="grid gap-3"
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
      >
        <Field
          id="concession-name"
          label="Tên món"
          inputProps={register('name')}
          error={errors.name?.message}
        />
        <Field
          id="concession-description"
          label="Mô tả"
          inputProps={register('description')}
          error={errors.description?.message}
        />
        <Field
          id="concession-price"
          label="Giá (VND)"
          type="number"
          inputProps={{ min: 0, ...register('price', { valueAsNumber: true }) }}
          error={errors.price ? 'Nhập giá bằng số nguyên từ 0 đến 100.000.000 đ' : undefined}
        />
        <label htmlFor="concession-active" className="flex min-h-11 items-center gap-2">
          <input id="concession-active" type="checkbox" {...register('active')} /> Đang bán
        </label>
        {errors.root?.server && <p role="alert">{errors.root.server.message}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Đang lưu…' : 'Lưu món'}
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={mutation.isPending}>
            Quay lại
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ConfirmStop({ name, onConfirm, onClose, pending, error }) {
  return (
    <dialog
      ref={(element) => {
        if (element && !element.open) element.showModal();
      }}
      onClose={onClose}
      aria-labelledby="stop-title"
      className="m-auto w-full max-w-md rounded-none border border-foreground bg-card p-6 text-card-foreground backdrop:bg-black/70"
    >
      <h2 id="stop-title" className="text-lg font-semibold">
        Ngừng bán {name}?
      </h2>
      {error && (
        <p role="alert" className="mt-3">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="secondary" autoFocus onClick={onClose} disabled={pending}>
          Quay lại
        </Button>
        <Button onClick={onConfirm} disabled={pending}>
          {pending ? 'Đang lưu…' : 'Ngừng bán'}
        </Button>
      </div>
    </dialog>
  );
}

export function Component() {
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState(null);
  const [target, setTarget] = useState(null);
  const [notice, setNotice] = useState('');
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['admin-concessions', page],
    gcTime: 0,
    retry: false,
    queryFn: ({ signal }) => apiFetch(base + '?page=' + page, { signal }),
  });
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['admin-concessions'] }),
      client.invalidateQueries({ queryKey: ['concessions'] }),
    ]);
  const stop = useMutation({
    mutationFn: (id) => apiFetch(base + '/' + id, { method: 'DELETE' }),
    onSuccess: async () => {
      await refresh();
      setTarget(null);
      setNotice('Đã ngừng bán món');
    },
  });
  const list = query.data?.data;
  const meta = query.data?.meta;

  return (
    <Page title="Quản lý bắp nước">
      {editor && (
        <Editor
          key={editor.id ?? 'new'}
          item={editor}
          onCancel={() => setEditor(null)}
          onSave={async () => {
            await refresh();
            setEditor(null);
            setNotice('Đã lưu món');
          }}
        />
      )}
      <Card className="grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Danh mục</h2>
          <Button disabled={!list} onClick={() => setEditor({ ...empty })}>
            Thêm món
          </Button>
        </div>
        {notice && <p role="status">{notice}</p>}
        {query.isPending && <p role="status">Đang tải danh mục…</p>}
        {query.isError && (
          <div>
            <p role="alert">{query.error.message}</p>
            <Button onClick={() => query.refetch()}>Thử lại</Button>
          </div>
        )}
        {list?.length === 0 && <p>Chưa có món trong danh mục.</p>}
        {!!list?.length && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-300">
                  {['Tên món', 'Giá', 'Trạng thái', 'Thao tác'].map((label) => (
                    <th key={label} scope="col" className="p-2">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((item) => (
                  <tr key={item.id} className="border-b border-slate-200">
                    <th scope="row" className="p-2 font-medium">
                      {item.name}
                    </th>
                    <td className="p-2">{formatCurrency(item.price)}</td>
                    <td className="p-2">{item.active ? 'Đang bán' : 'Ngừng bán'}</td>
                    <td className="space-x-2 space-y-1 p-2">
                      <Button variant="secondary" onClick={() => setEditor(item)}>
                        Sửa<span className="sr-only"> {item.name}</span>
                      </Button>
                      {item.active && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            stop.reset();
                            setTarget(item);
                          }}
                        >
                          Ngừng bán<span className="sr-only"> {item.name}</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.total > meta.pageSize && (
          <nav aria-label="Trang danh mục" className="flex items-center gap-3">
            <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
              Trước
            </Button>
            <span>
              Trang {page}/{Math.ceil(meta.total / meta.pageSize)}
            </span>
            <Button
              variant="secondary"
              disabled={page * meta.pageSize >= meta.total}
              onClick={() => setPage(page + 1)}
            >
              Sau
            </Button>
          </nav>
        )}
      </Card>
      {target && (
        <ConfirmStop
          name={target.name}
          onClose={() => setTarget(null)}
          onConfirm={() => stop.mutate(target.id)}
          pending={stop.isPending}
          error={stop.error?.message}
        />
      )}
    </Page>
  );
}

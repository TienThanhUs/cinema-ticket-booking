import { createContext, useContext, useReducer, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { contact, formatCurrency, formatDateTime, uuid } from '@cinema/shared';
import { apiFetch } from '../../lib/api.js';
import { Button, Card, Field, Page } from '../../components/ui/checkout-controls.jsx';
import { cartReducer, priceSelection } from './cart.js';

const CartState = createContext({});
const CartDispatch = createContext(() => {});

function Menu({ items }) {
  const quantities = useContext(CartState);
  const dispatch = useContext(CartDispatch);
  if (!items.length) return <p>Hiện không có món đang bán.</p>;
  return (
    <ul className="grid gap-4">
      {items.map((item) => {
        const qty = quantities[item.id] ?? 0;
        const setQuantity = (next) => dispatch({ type: 'quantity', id: item.id, quantity: next });
        return (
          <li
            key={item.id}
            className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-b-0 last:pb-0"
          >
            <div>
              <p className="font-medium">{item.name}</p>
              <p className="text-sm text-muted-foreground">{item.description}</p>
              <p className="text-sm font-semibold tabular-nums">{formatCurrency(item.price)}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <label htmlFor={item.id} className="text-xs font-medium text-muted-foreground">
                Số lượng
              </label>
              <div className="inline-flex items-stretch border border-input bg-background">
                <button
                  type="button"
                  aria-label={`Giảm số lượng ${item.name}`}
                  disabled={qty <= 0}
                  onClick={() => setQuantity(Math.max(0, qty - 1))}
                  className="inline-flex h-10 w-10 items-center justify-center text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <input
                  id={item.id}
                  type="number"
                  inputMode="numeric"
                  aria-label={'Số lượng ' + item.name}
                  min={0}
                  max={20}
                  value={qty}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="h-10 w-12 border-x border-input bg-background text-center text-sm font-semibold tabular-nums text-foreground [appearance:textfield] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  aria-label={`Tăng số lượng ${item.name}`}
                  disabled={qty >= 20}
                  onClick={() => setQuantity(Math.min(20, qty + 1))}
                  className="inline-flex h-10 w-10 items-center justify-center text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function CheckoutForm({ holdId, hold, buyer, menu, reload }) {
  const [page, setPage] = useState(1);
  const [useAccountEmail, setUseAccountEmail] = useState(Boolean(buyer?.email));
  const pageSize = 10;
  const quantities = useContext(CartState);
  const items = priceSelection(quantities, menu);
  const total = items.reduce((sum, item) => sum + item.subtotal, hold.ticketTotal);
  const pages = Math.ceil(menu.length / pageSize);
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(contact),
    defaultValues: buyer ?? { name: '', email: '' },
  });

  function selectRecipientMode(useOwn) {
    setUseAccountEmail(useOwn);
    if (useOwn && buyer) {
      setValue('name', buyer.name ?? '', { shouldValidate: true });
      setValue('email', buyer.email ?? '', { shouldValidate: true });
    } else if (!useOwn) {
      setValue('email', '', { shouldValidate: false });
    }
  }
  const submit = useMutation({
    mutationFn: (values) =>
      apiFetch('/api/v1/checkouts', {
        method: 'POST',
        body: JSON.stringify({
          holdId,
          expectedTotal: total,
          items: items.map(({ concessionId, quantity }) => ({ concessionId, quantity })),
          contact: values,
        }),
      }),
    onSuccess: ({ data }) => navigate('/checkout/' + data.id + '/result'),
    onError: (error) => {
      setError('root.server', { message: error.message });
      if (error.status === 409) reload();
    },
  });

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => submit.mutate(values))}
      className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="grid gap-5">
        <Card aria-labelledby="menu-title">
          <h2 id="menu-title" className="mb-3 text-lg font-semibold">
            Bắp nước tùy chọn
          </h2>
          <Menu items={menu.slice((page - 1) * pageSize, page * pageSize)} />
          {pages > 1 && (
            <div className="mt-3 flex items-center gap-3">
              <Button variant="secondary" onClick={() => setPage(page - 1)} disabled={page === 1}>
                Trước
              </Button>
              <span>
                Trang {page}/{pages}
              </span>
              <Button
                variant="secondary"
                onClick={() => setPage(page + 1)}
                disabled={page >= pages}
              >
                Sau
              </Button>
            </div>
          )}
        </Card>
        <Card aria-labelledby="contact-title" className="grid gap-4">
          <div className="space-y-1">
            <h2 id="contact-title" className="text-lg font-bold uppercase tracking-tight">
              Thông tin nhận vé & mã QR
            </h2>
            <p className="text-xs text-muted-foreground">
              Mã QR và thông tin vé điện tử sẽ được gửi tới địa chỉ email bên dưới.
            </p>
          </div>
          {buyer?.email && (
            <div
              role="radiogroup"
              aria-label="Chọn email nhận vé"
              className="grid gap-2 sm:grid-cols-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={useAccountEmail}
                onClick={() => selectRecipientMode(true)}
                className={`min-h-11 border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  useAccountEmail
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-background text-foreground hover:border-foreground'
                }`}
              >
                <span className="block font-bold">Dùng email tài khoản hiện tại</span>
                <span className="block truncate opacity-80">{buyer.email}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={!useAccountEmail}
                onClick={() => selectRecipientMode(false)}
                className={`min-h-11 border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  !useAccountEmail
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-background text-foreground hover:border-foreground'
                }`}
              >
                <span className="block font-bold">Nhập email người nhận khác</span>
                <span className="block opacity-80">Tự nhập họ tên & email</span>
              </button>
            </div>
          )}
          <Field
            label="Họ và tên"
            id="checkout-name"
            inputProps={{
              ...register('name'),
              autoComplete: 'name',
              readOnly: Boolean(buyer?.email && useAccountEmail),
            }}
            error={errors.name?.message}
          />
          <Field
            label="Email nhận vé"
            id="checkout-email"
            type="email"
            inputProps={{
              ...register('email'),
              autoComplete: 'email',
              readOnly: Boolean(buyer?.email && useAccountEmail),
            }}
            error={errors.email?.message}
          />
        </Card>
      </div>
      <Card aria-labelledby="order-title" className="grid h-fit gap-3 border-2 border-foreground">
        <h2 id="order-title" className="text-lg font-bold uppercase tracking-tight">
          Tóm tắt đặt chỗ
        </h2>
        <div className="space-y-1 border-b border-border pb-3 text-sm">
          <p className="font-bold text-foreground">{hold.movieTitle}</p>
          <p className="text-muted-foreground">{hold.cinemaName}</p>
          <p className="text-muted-foreground">
            {formatDateTime(hold.startsAt)} · Ghế <strong className="text-foreground">{hold.seats.join(', ')}</strong>
          </p>
        </div>
        <div className="grid gap-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Tiền vé</span>
            <span className="tabular-nums">{formatCurrency(hold.ticketTotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Bắp nước</span>
            <span className="tabular-nums">{formatCurrency(total - hold.ticketTotal)}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold tabular-nums" aria-live="polite">
            <span>Tổng tiền</span>
            <span>{formatCurrency(total)}</span>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Giữ ghế đến {formatDateTime(hold.expiresAt)}</p>
        {errors.root?.server && (
          <p role="alert" className="text-sm text-destructive">
            {errors.root.server.message}
          </p>
        )}
        <Button type="submit" disabled={submit.isPending} className="bg-[#E11D48] text-white hover:bg-[#BE123C]">
          {submit.isPending ? 'Đang kiểm tra…' : 'Tiếp tục thanh toán'}
        </Button>
      </Card>
    </form>
  );
}

async function loadMenu(signal) {
  const first = await apiFetch('/api/v1/concessions?pageSize=100', { signal });
  const lists = await Promise.all(
    Array.from({ length: Math.max(0, Math.ceil(first.meta.total / 100) - 1) }, (_unused, index) =>
      apiFetch('/api/v1/concessions?pageSize=100&page=' + (index + 2), { signal })
    )
  );
  return [first, ...lists].flatMap((list) => list.data);
}

function Checkout({ holdId }) {
  const [cart, dispatch] = useReducer(cartReducer, {});
  const hold = useQuery({
    queryKey: ['checkout-hold', holdId],
    gcTime: 0,
    enabled: uuid.safeParse(holdId).success,
    retry: false,
    queryFn: ({ signal }) => apiFetch('/api/v1/checkout-holds/' + holdId, { signal }),
  });
  const menu = useQuery({
    queryKey: ['concessions'],
    queryFn: ({ signal }) => loadMenu(signal),
    staleTime: 60_000,
  });
  const reload = () => Promise.all([hold.refetch(), menu.refetch()]);
  if (!uuid.safeParse(holdId).success)
    return (
      <Card>
        <p>Vui lòng chọn suất chiếu và giữ ghế trước khi đặt vé.</p>
        <Link className="underline" to="/">
          Về trang chủ
        </Link>
      </Card>
    );
  if (hold.isPending || menu.isPending) return <p role="status">Đang tải thông tin đặt chỗ…</p>;
  if (hold.isError || menu.isError)
    return (
      <Card>
        <p role="alert">{hold.error?.message ?? menu.error?.message}</p>
        <Button onClick={reload}>Thử lại</Button>
      </Card>
    );

  return (
    <CartState.Provider value={cart}>
      <CartDispatch.Provider value={dispatch}>
        <CheckoutForm
          holdId={holdId}
          hold={hold.data.data}
          buyer={hold.data.contact}
          menu={menu.data}
          reload={reload}
        />
      </CartDispatch.Provider>
    </CartState.Provider>
  );
}

export function Component() {
  const [parameters] = useSearchParams();
  const holdId = parameters.get('holdId');
  return (
    <Page title="Đặt vé">
      <Checkout key={holdId} holdId={holdId} />
    </Page>
  );
}

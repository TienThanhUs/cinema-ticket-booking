import { createContext, useContext, useReducer, useState } from 'react';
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
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center justify-between gap-4 border-b border-border pb-3"
        >
          <div>
            <p className="font-medium">{item.name}</p>
            <p>{item.description}</p>
            <p>{formatCurrency(item.price)}</p>
          </div>
          <Field
            label="Số lượng"
            id={item.id}
            type="number"
            inputProps={{
              'aria-label': 'Số lượng ' + item.name,
              min: 0,
              max: 20,
              className:
                'min-h-11 w-20 rounded-none border border-input bg-background px-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              value: quantities[item.id] ?? 0,
              onChange: (event) =>
                dispatch({ type: 'quantity', id: item.id, quantity: event.target.value }),
            }}
          />
        </li>
      ))}
    </ul>
  );
}

function CheckoutForm({ holdId, hold, buyer, menu, reload }) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const quantities = useContext(CartState);
  const items = priceSelection(quantities, menu);
  const total = items.reduce((sum, item) => sum + item.subtotal, hold.ticketTotal);
  const pages = Math.ceil(menu.length / pageSize);
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(contact),
    defaultValues: buyer ?? { name: '', email: '' },
  });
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
        <Card aria-labelledby="contact-title" className="grid gap-3">
          <h2 id="contact-title" className="text-lg font-semibold">
            Thông tin nhận vé
          </h2>
          <Field
            label="Họ và tên"
            id="checkout-name"
            inputProps={{ ...register('name'), autoComplete: 'name' }}
            error={errors.name?.message}
          />
          <Field
            label="Email"
            id="checkout-email"
            type="email"
            inputProps={{ ...register('email'), autoComplete: 'email' }}
            error={errors.email?.message}
          />
        </Card>
      </div>
      <Card aria-labelledby="order-title" className="grid h-fit gap-3">
        <h2 id="order-title" className="text-lg font-semibold">
          Tóm tắt đặt chỗ
        </h2>
        <p>
          {hold.movieTitle} · {hold.cinemaName}
        </p>
        <p>
          {formatDateTime(hold.startsAt)} · Ghế {hold.seats.join(', ')}
        </p>
        <p>Hạn giữ ghế {formatDateTime(hold.expiresAt)}</p>
        <p>Tiền vé {formatCurrency(hold.ticketTotal)}</p>
        <p>Bắp nước {formatCurrency(total - hold.ticketTotal)}</p>
        <p className="border-t border-border pt-3 font-bold tabular-nums" aria-live="polite">
          Tổng tiền {formatCurrency(total)}
        </p>
        {errors.root?.server && (
          <p role="alert" className="text-sm text-destructive">
            {errors.root.server.message}
          </p>
        )}
        <Button type="submit" disabled={submit.isPending}>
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

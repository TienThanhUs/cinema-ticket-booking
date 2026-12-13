import { Link, useParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { formatCurrency, formatDateTime } from '@cinema/shared';
import { apiFetch } from '../../lib/api.js';
import { Button, Card, Page } from '../../components/ui/checkout-controls.jsx';

const statusText = {
  ready: 'Chờ thanh toán',
  pending: 'Đang xử lý thanh toán',
  succeeded: 'Thanh toán thành công',
  failed: 'Thanh toán thất bại',
  expired: 'Lượt giữ ghế đã hết hạn',
};

export function Component() {
  const { id } = useParams();
  const path = '/api/v1/checkouts/' + encodeURIComponent(id);
  const checkout = useQuery({
    queryKey: ['checkout', id],
    queryFn: ({ signal }) => apiFetch(path, { signal }),
    refetchInterval: (query) => (query.state.data?.data.status === 'pending' ? 1500 : false),
    retry: false,
    gcTime: 0,
  });
  const payment = useMutation({
    mutationFn: (outcome) =>
      apiFetch(path + '/payment', { method: 'POST', body: JSON.stringify({ outcome }) }),
    onSettled: () => checkout.refetch(),
  });
  const data = checkout.data?.data;

  return (
    <Page title="Thanh toán">
      <Card className="mx-auto grid w-full max-w-2xl gap-4">
        {checkout.isPending && <p role="status">Đang tải giao dịch…</p>}
        {checkout.isError && (
          <div className="grid gap-3">
            <p role="alert">{checkout.error.message}</p>
            <Button variant="secondary" onClick={() => checkout.refetch()}>
              Thử lại
            </Button>
          </div>
        )}
        {data && (
          <>
            <div aria-live="polite">
              <h2 className="text-xl font-bold">{statusText[data.status]}</h2>
            </div>
            <p>
              {data.hold.movieTitle} · {data.hold.cinemaName}
            </p>
            <p>
              {formatDateTime(data.hold.startsAt)} · Ghế {data.hold.seats.join(', ')}
            </p>
            <p className="font-semibold">Tổng tiền {formatCurrency(data.total)}</p>
            {data.status === 'ready' && (
              <>
                <p>Chọn kết quả cho giao dịch giả lập.</p>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={payment.isPending} onClick={() => payment.mutate('succeeded')}>
                    Thanh toán giả lập
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={payment.isPending}
                    onClick={() => payment.mutate('failed')}
                  >
                    Giả lập thất bại
                  </Button>
                </div>
              </>
            )}
            {data.status === 'pending' && <p>Trạng thái sẽ tự cập nhật sau khi có kết quả.</p>}
            {data.bookingCode && (
              <div>
                <p>
                  Mã đặt chỗ{' '}
                  <strong className="break-all" data-testid="booking-code-result">
                    {data.bookingCode}
                  </strong>
                </p>
                <Link className="underline" to="/booking-lookup">
                  Tra cứu vé
                </Link>
              </div>
            )}
            {['failed', 'expired'].includes(data.status) && (
              <Link
                className="underline"
                to={import.meta.env.VITE_CHECKOUT_DEMO === 'true' ? '/demo/checkout' : '/'}
              >
                Chọn lại ghế
              </Link>
            )}
          </>
        )}
        {payment.isError && data?.status === 'ready' && <p role="alert">{payment.error.message}</p>}
      </Card>
    </Page>
  );
}

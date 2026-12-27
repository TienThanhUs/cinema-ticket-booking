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
            <div aria-live="polite" className="border-b border-border pb-3">
              <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                Trạng thái giao dịch
              </p>
              <h2 className="mt-1 text-xl font-black uppercase tracking-tight">
                {statusText[data.status]}
              </h2>
            </div>
            <div className="grid gap-2 border border-border bg-muted/30 p-3 text-sm sm:grid-cols-2">
              <div>
                <p className="font-bold text-foreground">{data.hold.movieTitle}</p>
                <p className="text-xs text-muted-foreground">{data.hold.cinemaName}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-foreground">
                  {formatDateTime(data.hold.startsAt)} · Ghế <strong>{data.hold.seats.join(', ')}</strong>
                </p>
                <p className="font-bold tabular-nums">Tổng {formatCurrency(data.total)}</p>
              </div>
            </div>
            {data.status === 'ready' && (
              <div className="grid gap-3 pt-1">
                <p className="text-xs text-muted-foreground">Chọn kết quả cho giao dịch giả lập.</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={payment.isPending}
                    onClick={() => payment.mutate('succeeded')}
                    className="bg-[#E11D48] text-white hover:bg-[#BE123C]"
                  >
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
              </div>
            )}
            {data.status === 'pending' && (
              <p className="text-sm text-muted-foreground">
                Trạng thái sẽ tự cập nhật sau khi có kết quả.
              </p>
            )}
            {data.bookingCode && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-foreground bg-muted/40 p-3">
                <div>
                  <p className="text-xs font-bold text-muted-foreground uppercase">Mã đặt chỗ</p>
                  <strong className="font-mono text-sm break-all" data-testid="booking-code-result">
                    {data.bookingCode}
                  </strong>
                </div>
                <Link
                  className="inline-flex min-h-11 items-center bg-foreground px-4 text-xs font-bold text-background hover:opacity-90"
                  to="/booking-lookup"
                >
                  Tra cứu vé
                </Link>
              </div>
            )}
            {['failed', 'expired'].includes(data.status) && (
              <Link
                className="inline-flex min-h-11 w-fit items-center border border-foreground px-4 text-sm font-bold hover:bg-muted"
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

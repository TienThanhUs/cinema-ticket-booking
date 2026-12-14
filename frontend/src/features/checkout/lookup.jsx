import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { bookingLookup, formatDateTime } from '@cinema/shared';
import { apiFetch } from '../../lib/api.js';
import { Button, Card, Field, Page } from '../../components/ui/checkout-controls.jsx';

const statusLabels = {
  confirmed: 'Vé đã xác nhận',
  pending: 'Đang chờ thanh toán',
  expired: 'Đã hết hạn',
  cancelled: 'Đã hủy',
};

export function Component() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(bookingLookup),
    defaultValues: { code: '' },
  });
  const lookup = useMutation({
    mutationFn: (values) =>
      apiFetch('/api/v1/bookings/lookup', { method: 'POST', body: JSON.stringify(values) }),
    gcTime: 0,
  });
  const ticket = lookup.data?.data;
  return (
    <Page title="Tra cứu vé">
      <Card className="mx-auto grid w-full max-w-xl gap-5">
        <form
          noValidate
          className="grid gap-3"
          onSubmit={handleSubmit((values) => lookup.mutate(values))}
        >
          <Field
            label="Mã đặt chỗ"
            id="booking-code"
            inputProps={{ ...register('code'), autoComplete: 'off' }}
            error={errors.code?.message}
          />
          <Button type="submit" disabled={lookup.isPending}>
            {lookup.isPending ? 'Đang tra cứu…' : 'Tra cứu'}
          </Button>
        </form>
        {lookup.isError && <p role="alert">{lookup.error.message}</p>}
        {ticket && (
          <section aria-live="polite" className="grid gap-2">
            <h2 className="text-lg font-semibold">{statusLabels[ticket.status]}</h2>
            <p>
              {ticket.movieTitle} · {ticket.cinemaName}
            </p>
            <p>
              {formatDateTime(ticket.startsAt)} · Ghế {ticket.seats.join(', ')}
            </p>
            {ticket.maskedEmail && <p>Email nhận vé {ticket.maskedEmail}</p>}
          </section>
        )}
      </Card>
    </Page>
  );
}

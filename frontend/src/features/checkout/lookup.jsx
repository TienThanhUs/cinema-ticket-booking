import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { bookingLookup, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { BOOKING_HISTORY_QUERY_KEY, cancelBooking } from '@/features/seat-booking/api';
import { getGuestTokenByCode } from '@/features/seat-booking/tokenStore';
import { apiFetch } from '../../lib/api.js';
import { Button, Card, Field, Page } from '../../components/ui/checkout-controls.jsx';

const statusLabels = {
  confirmed: 'Vé đã xác nhận',
  pending: 'Đang chờ thanh toán',
  expired: 'Đã hết hạn',
  cancelled: 'Đã hủy',
};

export function Component() {
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(bookingLookup),
    defaultValues: { code: '' },
  });
  const lookup = useMutation({
    mutationFn: ({ code }) => {
      const guestToken = getGuestTokenByCode(code);
      return apiFetch('/api/v1/bookings/lookup', {
        method: 'POST',
        headers: guestToken ? { 'x-guest-token': guestToken } : undefined,
        body: { code },
      });
    },
    gcTime: 0,
  });
  const cancellation = useMutation({
    mutationFn: cancelBooking,
    gcTime: 0,
    onSuccess: (_result, { bookingId }) => {
      void queryClient.invalidateQueries({ queryKey: ['booking', bookingId] });
      void queryClient.invalidateQueries({ queryKey: BOOKING_HISTORY_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['seat-map'] });
    },
    onSettled: () => setConfirmOpen(false),
  });
  const ticket = lookup.data?.data;
  const canCancel = Boolean(ticket?.cancellation && !cancellation.isSuccess);
  const ticketStatus = cancellation.isSuccess ? cancellation.data.data.status : ticket?.status;

  function searchTicket(values) {
    if (cancellation.isPending) return;
    cancellation.reset();
    lookup.mutate(values);
  }

  return (
    <Page title="Tra cứu vé">
      <Card className="mx-auto grid w-full max-w-xl gap-5">
        <form noValidate className="grid gap-3" onSubmit={handleSubmit(searchTicket)}>
          <Field
            label="Mã đặt chỗ"
            id="booking-code"
            inputProps={{ ...register('code'), autoComplete: 'off' }}
            error={errors.code?.message}
          />
          <Button type="submit" disabled={lookup.isPending || cancellation.isPending}>
            {lookup.isPending ? 'Đang tra cứu…' : 'Tra cứu'}
          </Button>
        </form>
        {lookup.isError && <p role="alert">{lookup.error.message}</p>}
        {ticket && (
          <section aria-live="polite" className="grid gap-2">
            <h2 className="text-lg font-semibold">{statusLabels[ticketStatus]}</h2>
            <p>
              {ticket.movieTitle} · {ticket.cinemaName}
            </p>
            <p>
              {formatDateTime(ticket.startsAt)} · Ghế {ticket.seats.join(', ')}
            </p>
            {ticket.maskedEmail && <p>Email nhận vé {ticket.maskedEmail}</p>}
            {cancellation.isSuccess && (
              <Alert variant="success" role="status">
                <AlertDescription>Đã hủy vé và nhả ghế thành công.</AlertDescription>
              </Alert>
            )}
            {cancellation.isError && (
              <Alert variant="destructive">
                <AlertDescription>{cancellation.error.message}</AlertDescription>
              </Alert>
            )}
            {canCancel && (
              <Button
                variant="destructive"
                className="justify-self-start"
                disabled={cancellation.isPending}
                onClick={() => {
                  cancellation.reset();
                  setConfirmOpen(true);
                }}
              >
                Hủy vé
              </Button>
            )}
          </section>
        )}
      </Card>
      {canCancel && (
        <Dialog
          open={confirmOpen}
          labelledBy="lookup-cancel-title"
          hideCloseButton={cancellation.isPending}
          onOpenChange={(open) => {
            if (!cancellation.isPending) setConfirmOpen(open);
          }}
        >
          <DialogHeader>
            <DialogTitle id="lookup-cancel-title">Xác nhận hủy vé</DialogTitle>
            <DialogDescription>Ghế sẽ được mở bán lại sau khi vé được hủy.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={cancellation.isPending}
            >
              Giữ lại vé
            </Button>
            <Button
              variant="destructive"
              disabled={cancellation.isPending}
              onClick={() =>
                cancellation.mutate({
                  bookingId: ticket.cancellation.bookingId,
                  guestToken: getGuestTokenByCode(lookup.variables.code),
                })
              }
            >
              {cancellation.isPending ? 'Đang hủy…' : 'Xác nhận hủy'}
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </Page>
  );
}

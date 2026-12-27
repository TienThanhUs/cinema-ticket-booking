import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import { createBookingInput, formatDateTime } from '@cinema/shared';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { SeatMap } from './SeatMap.jsx';
import { SeatSummary } from './SeatSummary.jsx';
import { SEAT_BOOKING_THEME } from './theme.js';
import { createBooking, createSeatHold, fetchSeatMap, releaseSeatHold } from './api.js';
import { clearActiveHold, getActiveHold, setActiveHold, setGuestToken } from './tokenStore.js';

const bookingContactSchema = createBookingInput.omit({ holdId: true });

export function SeatSelectionPage() {
  const { showtimeId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedIds, setSelectedIds] = useState([]);
  const [hold, setHold] = useState(() => {
    const existing = getActiveHold();
    return existing?.showtimeId === showtimeId ? existing : null;
  });
  const [statusMessage, setStatusMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [confirmReleaseOpen, setConfirmReleaseOpen] = useState(false);
  const [expiredDialogOpen, setExpiredDialogOpen] = useState(false);

  const seatMapQuery = useQuery({
    queryKey: ['seat-map', showtimeId],
    queryFn: async () => {
      const res = await fetchSeatMap(showtimeId);
      return res.data;
    },
    refetchInterval: 4000,
    enabled: Boolean(showtimeId),
  });

  const seats = useMemo(() => seatMapQuery.data?.seats ?? [], [seatMapQuery.data?.seats]);
  const showtime = seatMapQuery.data?.showtime;
  const maxSeatsPerHold = seatMapQuery.data?.meta?.maxSeatsPerHold ?? 8;

  const selectedSeats = useMemo(() => {
    const set = new Set(selectedIds);
    return seats.filter((s) => set.has(s.id));
  }, [seats, selectedIds]);

  const selectedTotal = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + s.price, 0),
    [selectedSeats]
  );

  const handleToggleSeat = useCallback(
    (seat) => {
      setErrorMessage(null);
      setStatusMessage(null);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        const groupSeats = seat.coupleGroup
          ? seats.filter((s) => s.coupleGroup === seat.coupleGroup)
          : [seat];

        const allSelected = groupSeats.every((s) => next.has(s.id));
        if (allSelected) {
          groupSeats.forEach((s) => next.delete(s.id));
        } else {
          if (next.size + groupSeats.length > maxSeatsPerHold) {
            setErrorMessage(`Mỗi lượt giữ chỉ được chọn tối đa ${maxSeatsPerHold} ghế.`);
            return prev;
          }
          groupSeats.forEach((s) => next.add(s.id));
        }
        return [...next];
      });
    },
    [seats, maxSeatsPerHold]
  );

  const holdMutation = useMutation({
    mutationFn: () =>
      createSeatHold({
        showtimeId,
        seatIds: selectedIds,
        holdToken: hold?.holdToken,
      }),
    onSuccess: ({ data }) => {
      setActiveHold(data);
      setHold(data);
      setExpiredDialogOpen(false);
      setErrorMessage(null);
      setStatusMessage('Đã giữ ghế thành công. Vui lòng hoàn tất đặt chỗ trước khi hết giờ.');
      queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });
    },
    onError: (err) => {
      setStatusMessage(null);
      if (err.status === 409) {
        setErrorMessage('Ghế bạn chọn vừa có người khác giữ hoặc đặt. Sơ đồ ghế đã được làm mới.');
        queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });
      } else {
        setErrorMessage(err.message || 'Không thể giữ ghế. Vui lòng thử lại.');
      }
    },
  });

  const releaseMutation = useMutation({
    mutationFn: () => releaseSeatHold({ holdId: hold.holdId, holdToken: hold.holdToken }),
    onSuccess: () => {
      setConfirmReleaseOpen(false);
      clearActiveHold();
      setHold(null);
      setSelectedIds([]);
      setErrorMessage(null);
      setStatusMessage('Đã nhả lượt giữ ghế.');
      queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });
    },
    onError: (err) => {
      setConfirmReleaseOpen(false);
      setErrorMessage(err.message || 'Không thể nhả ghế.');
    },
  });

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(bookingContactSchema),
    defaultValues: {
      customerName: '',
      customerEmail: '',
      customerPhone: '',
    },
  });

  const bookingMutation = useMutation({
    mutationFn: (values) =>
      createBooking({
        holdId: hold.holdId,
        holdToken: hold.holdToken,
        ...values,
      }),
    onSuccess: ({ data }) => {
      clearActiveHold();
      setHold(null);
      if (data.guestToken) {
        setGuestToken(data.id, data.guestToken, data.bookingCode);
      }
      navigate(`/bookings/${data.id}`);
    },
    onError: (err) => {
      setError('root.server', { message: err.message || 'Không thể tạo đơn đặt chỗ.' });
      if (err.status === 409) {
        clearActiveHold();
        setHold(null);
        queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });
      }
    },
  });

  const handleHoldExpired = useCallback(() => {
    clearActiveHold();
    setHold(null);
    setSelectedIds([]);
    setStatusMessage(null);
    setErrorMessage('Thời gian giữ ghế đã hết hạn. Vui lòng chọn lại ghế.');
    setExpiredDialogOpen(true);
    queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });
  }, [queryClient, showtimeId]);

  const handleReselectAfterExpire = useCallback(() => {
    setExpiredDialogOpen(false);
    setSelectedIds([]);
    queryClient.invalidateQueries({ queryKey: ['seat-map', showtimeId] });
  }, [queryClient, showtimeId]);

  const displayedTotal = selectedSeats.length > 0 ? selectedTotal : (hold?.totalAmount ?? 0);

  const hasUnsavedChanges = useMemo(() => {
    if (!hold) return false;
    const heldIds = (hold.seats ?? []).map((s) => s.id).sort();
    const currentIds = [...selectedIds].sort();
    return (
      heldIds.length !== currentIds.length || heldIds.some((id, idx) => id !== currentIds[idx])
    );
  }, [hold, selectedIds]);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-foreground pb-3">
        <h1 className="text-2xl font-black uppercase tracking-tight text-foreground sm:text-3xl">
          Chọn ghế xem phim
        </h1>
        <Link to="/" className={buttonClasses({ variant: 'outline', size: 'sm' })}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại</span>
        </Link>
      </div>

      {seatMapQuery.isLoading && (
        <div
          aria-busy="true"
          aria-label="Đang tải sơ đồ ghế"
          className="grid gap-6 md:grid-cols-[minmax(0,1fr)_22rem]"
        >
          <Card className="grid gap-4 p-6">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-72" />
            <Skeleton className="h-72 w-full" />
          </Card>
          <Card className="grid h-fit gap-4 p-6">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-11 w-full" />
          </Card>
        </div>
      )}

      {seatMapQuery.isError && (
        <Alert variant="destructive">
          <AlertDescription className="grid gap-3">
            <p className="font-medium">
              {seatMapQuery.error?.message || 'Không thể tải sơ đồ ghế. Vui lòng thử lại.'}
            </p>
            <div>
              <Button variant="outline" onClick={() => seatMapQuery.refetch()}>
                Thử lại
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {seatMapQuery.isSuccess && seats.length === 0 && (
        <Card className="grid gap-3 p-6">
          <p className={cn('text-sm', SEAT_BOOKING_THEME.textSecondary)}>
            Chưa có dữ liệu ghế cho suất chiếu này.
          </p>
          <div>
            <Button variant="outline" onClick={() => seatMapQuery.refetch()}>
              Thử lại
            </Button>
          </div>
        </Card>
      )}

      {seatMapQuery.isSuccess && seats.length > 0 && (
        <div className="grid min-w-0 gap-6 pb-32 md:grid-cols-[minmax(0,1fr)_22rem] md:pb-0">
          {/* 1. Showtime info + 2. Seat map */}
          <div className="grid min-w-0 gap-6">
            {showtime && (
              <Card className="p-4 sm:p-6">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid min-w-0 gap-1">
                    <h2
                      className={cn(
                        'truncate text-lg font-bold uppercase tracking-tight md:whitespace-normal md:overflow-visible',
                        SEAT_BOOKING_THEME.textPrimary
                      )}
                    >
                      {showtime.movieTitle}
                    </h2>
                    <p className={cn('text-sm', SEAT_BOOKING_THEME.textMuted)}>
                      {showtime.cinemaName} • {showtime.screenName} •{' '}
                      {formatDateTime(showtime.startsAt)}
                    </p>
                  </div>
                  <Badge variant="outline">Đồng bộ tự động</Badge>
                </header>
              </Card>
            )}

            <Card className="grid min-w-0 gap-4 p-4 sm:p-6">
              {errorMessage && (
                <Alert variant="destructive">
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}
              {statusMessage && (
                <Alert variant="success" role="status">
                  <AlertDescription>{statusMessage}</AlertDescription>
                </Alert>
              )}

              <SeatMap
                seats={seats}
                selectedIds={selectedIds}
                onToggleSeat={handleToggleSeat}
                disabled={holdMutation.isPending || bookingMutation.isPending}
              />
            </Card>
          </div>

          {/* 3. Summary + Single primary CTA */}
          <aside className="grid h-fit min-w-0 gap-6">
            <SeatSummary
              selectedSeats={selectedSeats}
              hold={hold}
              totalAmount={displayedTotal}
              hasUnsavedChanges={hasUnsavedChanges}
              onHoldSeats={() => holdMutation.mutate()}
              onProceedCheckout={() => navigate(`/checkout?holdId=${hold.holdId}`)}
              onUpdateHold={() => holdMutation.mutate()}
              onRequestRelease={() => setConfirmReleaseOpen(true)}
              onHoldExpire={handleHoldExpired}
              holdPending={holdMutation.isPending}
              releasePending={releaseMutation.isPending}
            />

            {hold && (
              <details className="border border-border bg-card">
                <summary className="cursor-pointer px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground">
                  Hoặc đặt chỗ trực tiếp (không chọn bắp nước)
                </summary>
                <div className="border-t border-border p-4">
                  <form
                    noValidate
                    onSubmit={handleSubmit((values) => bookingMutation.mutate(values))}
                    className="grid gap-3"
                  >
                    {errors.root?.server && (
                      <Alert variant="destructive">
                        <AlertDescription>{errors.root.server.message}</AlertDescription>
                      </Alert>
                    )}
                    <div className="grid gap-1.5">
                      <Label htmlFor="customerName">Họ và tên</Label>
                      <Input
                        id="customerName"
                        aria-invalid={Boolean(errors.customerName)}
                        aria-describedby={errors.customerName ? 'customerName-error' : undefined}
                        {...register('customerName')}
                      />
                      {errors.customerName && (
                        <p
                          id="customerName-error"
                          role="alert"
                          className="text-xs text-destructive"
                        >
                          {errors.customerName.message}
                        </p>
                      )}
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="customerEmail">Email</Label>
                      <Input
                        id="customerEmail"
                        type="email"
                        aria-invalid={Boolean(errors.customerEmail)}
                        aria-describedby={errors.customerEmail ? 'customerEmail-error' : undefined}
                        {...register('customerEmail')}
                      />
                      {errors.customerEmail && (
                        <p
                          id="customerEmail-error"
                          role="alert"
                          className="text-xs text-destructive"
                        >
                          {errors.customerEmail.message}
                        </p>
                      )}
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="customerPhone">Số điện thoại</Label>
                      <Input
                        id="customerPhone"
                        type="tel"
                        aria-invalid={Boolean(errors.customerPhone)}
                        aria-describedby={errors.customerPhone ? 'customerPhone-error' : undefined}
                        {...register('customerPhone')}
                      />
                      {errors.customerPhone && (
                        <p
                          id="customerPhone-error"
                          role="alert"
                          className="text-xs text-destructive"
                        >
                          {errors.customerPhone.message}
                        </p>
                      )}
                    </div>
                    <Button type="submit" variant="outline" disabled={bookingMutation.isPending}>
                      {bookingMutation.isPending ? 'Đang tạo đơn...' : 'Xác nhận đặt chỗ'}
                    </Button>
                  </form>
                </div>
              </details>
            )}
          </aside>
        </div>
      )}

      <Dialog open={confirmReleaseOpen} onOpenChange={setConfirmReleaseOpen}>
        <DialogHeader>
          <DialogTitle>Xác nhận nhả ghế</DialogTitle>
          <DialogDescription>
            Bạn có chắc chắn muốn nhả toàn bộ các ghế đang giữ? Các ghế này sẽ được mở lại cho khách
            khác.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setConfirmReleaseOpen(false)}
            disabled={releaseMutation.isPending}
          >
            Giữ lại ghế
          </Button>
          <Button
            variant="destructive"
            onClick={() => releaseMutation.mutate()}
            disabled={releaseMutation.isPending}
          >
            {releaseMutation.isPending ? 'Đang xử lý...' : 'Xác nhận nhả ghế'}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog open={expiredDialogOpen} onOpenChange={() => {}} hideCloseButton>
        <DialogHeader>
          <DialogTitle>Hết thời gian giữ ghế</DialogTitle>
          <DialogDescription>
            Thời gian giữ ghế của bạn đã kết thúc. Vui lòng chọn lại ghế để tiếp tục.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button onClick={handleReselectAfterExpire}>Chọn lại ghế</Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

export const Component = SeatSelectionPage;
export default SeatSelectionPage;

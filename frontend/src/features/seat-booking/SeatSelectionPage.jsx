import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import { createBookingInput, formatDateTime } from '@cinema/shared';
import { Button, Card, Field, Page } from '../../components/ui/checkout-controls.jsx';
import { Alert, Badge, ConfirmDialog } from '../../components/ui/seat-booking-ui.jsx';
import { cn } from '../../lib/utils.js';
import { SeatMap } from './SeatMap.jsx';
import { SeatSummary } from './SeatSummary.jsx';
import { SEAT_BOOKING_THEME } from './theme.js';
import { createBooking, createSeatHold, fetchSeatMap, releaseSeatHold } from './api.js';
import {
  clearActiveHold,
  getActiveHold,
  setActiveHold,
  setGuestToken,
} from './tokenStore.js';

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
        setErrorMessage(
          'Ghế bạn chọn vừa có người khác giữ hoặc đặt. Sơ đồ ghế đã được làm mới.'
        );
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
        setGuestToken(data.id, data.guestToken);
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

  const displayedTotal = selectedSeats.length > 0 ? selectedTotal : hold?.totalAmount ?? 0;

  return (
    <Page title="Chọn ghế xem phim">
      <nav aria-label="Điều hướng quay lại">
        <Link to="/" className={SEAT_BOOKING_THEME.ghostButton}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại</span>
        </Link>
      </nav>

      {seatMapQuery.isLoading && (
        <div
          aria-busy="true"
          aria-label="Đang tải sơ đồ ghế"
          className="grid gap-6 md:grid-cols-[minmax(0,1fr)_22rem]"
        >
          <Card className="grid gap-4">
            <div className={cn('h-6 w-56', SEAT_BOOKING_THEME.skeletonStrong)} />
            <div className={cn('h-4 w-72', SEAT_BOOKING_THEME.skeletonSoft)} />
            <div className={cn('h-72 w-full', SEAT_BOOKING_THEME.skeletonSoft)} />
          </Card>
          <Card className="grid h-fit gap-4">
            <div className={cn('h-5 w-36', SEAT_BOOKING_THEME.skeletonStrong)} />
            <div className={cn('h-16 w-full', SEAT_BOOKING_THEME.skeletonSoft)} />
            <div className={cn('h-11 w-full', SEAT_BOOKING_THEME.skeletonStrong)} />
          </Card>
        </div>
      )}

      {seatMapQuery.isError && (
        <Alert variant="error">
          <p className="font-medium">
            {seatMapQuery.error?.message || 'Không thể tải sơ đồ ghế. Vui lòng thử lại.'}
          </p>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => seatMapQuery.refetch()}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {seatMapQuery.isSuccess && seats.length === 0 && (
        <Card className="grid gap-3">
          <p className={cn('text-sm', SEAT_BOOKING_THEME.textSecondary)}>
            Chưa có dữ liệu ghế cho suất chiếu này.
          </p>
          <div>
            <Button variant="secondary" onClick={() => seatMapQuery.refetch()}>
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
              <Card>
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid min-w-0 gap-1">
                    <h2
                      className={cn(
                        'truncate text-lg font-semibold md:whitespace-normal md:overflow-visible',
                        SEAT_BOOKING_THEME.textPrimary
                      )}
                    >
                      {showtime.movieTitle}
                    </h2>
                    <p className={cn('text-sm', SEAT_BOOKING_THEME.textSecondary)}>
                      {showtime.cinemaName} • {showtime.screenName} •{' '}
                      {formatDateTime(showtime.startsAt)}
                    </p>
                  </div>
                  <Badge variant="neutral">Đồng bộ tự động</Badge>
                </header>
              </Card>
            )}

            <Card className="grid min-w-0 gap-4">
              {errorMessage && <Alert variant="error">{errorMessage}</Alert>}
              {statusMessage && (
                <Alert variant="success" role="status">
                  {statusMessage}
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

          {/* 3. Summary + Single primary CTA (mobile fixed bottom, desktop sticky right column) */}
          <aside className="grid h-fit min-w-0 gap-6">
            <SeatSummary
              selectedSeats={selectedSeats}
              hold={hold}
              totalAmount={displayedTotal}
              onHoldSeats={() => holdMutation.mutate()}
              onProceedCheckout={() => navigate(`/checkout?holdId=${hold.holdId}`)}
              onUpdateHold={() => holdMutation.mutate()}
              onRequestRelease={() => setConfirmReleaseOpen(true)}
              onHoldExpire={handleHoldExpired}
              holdPending={holdMutation.isPending}
              releasePending={releaseMutation.isPending}
            />

            {hold && (
              <Card className="grid gap-4">
                <div className="grid gap-1">
                  <h2 className={cn('text-lg font-semibold', SEAT_BOOKING_THEME.textPrimary)}>
                    Đặt chỗ nhanh
                  </h2>
                  <p className={cn('text-xs', SEAT_BOOKING_THEME.textMuted)}>
                    Nhập thông tin liên hệ để giữ đơn trực tiếp không qua bắp nước.
                  </p>
                </div>
                <form
                  noValidate
                  onSubmit={handleSubmit((values) => bookingMutation.mutate(values))}
                  className="grid gap-3"
                >
                  {errors.root?.server && (
                    <Alert variant="error">{errors.root.server.message}</Alert>
                  )}
                  <Field
                    label="Họ và tên"
                    id="customerName"
                    error={errors.customerName?.message}
                    inputProps={register('customerName')}
                  />
                  <Field
                    label="Email"
                    id="customerEmail"
                    type="email"
                    error={errors.customerEmail?.message}
                    inputProps={register('customerEmail')}
                  />
                  <Field
                    label="Số điện thoại"
                    id="customerPhone"
                    type="tel"
                    error={errors.customerPhone?.message}
                    inputProps={register('customerPhone')}
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={bookingMutation.isPending}
                  >
                    {bookingMutation.isPending ? 'Đang tạo đơn...' : 'Xác nhận đặt chỗ'}
                  </Button>
                </form>
              </Card>
            )}
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={confirmReleaseOpen}
        title="Xác nhận nhả ghế"
        description="Bạn có chắc chắn muốn nhả toàn bộ các ghế đang giữ? Các ghế này sẽ được mở lại cho khách khác."
        confirmLabel="Xác nhận nhả ghế"
        cancelLabel="Giữ lại ghế"
        pending={releaseMutation.isPending}
        onCancel={() => setConfirmReleaseOpen(false)}
        onConfirm={() => releaseMutation.mutate()}
      />

      <ConfirmDialog
        open={expiredDialogOpen}
        dismissible={false}
        variant="primary"
        title="Hết thời gian giữ ghế"
        description="Thời gian giữ ghế của bạn đã kết thúc. Vui lòng chọn lại ghế để tiếp tục."
        confirmLabel="Chọn lại ghế"
        cancelLabel={null}
        onConfirm={handleReselectAfterExpire}
      />
    </Page>
  );
}

export const Component = SeatSelectionPage;
export default SeatSelectionPage;

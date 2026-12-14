import { formatCurrency } from '@cinema/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HoldCountdown } from './HoldCountdown.jsx';
import { SEAT_BOOKING_THEME } from './theme.js';

const SEAT_TYPE_SHORT = {
  standard: 'Thường',
  vip: 'VIP',
  couple: 'Đôi',
};

export function SeatSummary({
  selectedSeats,
  hold,
  totalAmount,
  hasUnsavedChanges = false,
  onHoldSeats,
  onProceedCheckout,
  onUpdateHold,
  onRequestRelease,
  onHoldExpire,
  holdPending = false,
  releasePending = false,
}) {
  const activeSeats =
    selectedSeats.length > 0
      ? selectedSeats.map((s) => ({
          id: s.id,
          seatCode: s.seatCode,
          seatType: s.seatType,
        }))
      : (hold?.seats ?? []);

  const seatCount = activeSeats.length;
  const seatCodesText = seatCount > 0 ? activeSeats.map((s) => s.seatCode).join(', ') : 'Chưa chọn';

  return (
    <>
      {/* Desktop (>= 768px) sticky right column */}
      <section aria-label="Tóm tắt đặt ghế" className={SEAT_BOOKING_THEME.stickyDesktopSummary}>
        <h2
          className={cn(
            'text-lg font-bold uppercase tracking-tight',
            SEAT_BOOKING_THEME.textPrimary
          )}
        >
          Tóm tắt
        </h2>

        {hold && <HoldCountdown expiresAt={hold.expiresAt} onExpire={onHoldExpire} />}

        {hold && hasUnsavedChanges && (
          <p className="border border-foreground/40 bg-[#FADC65] px-3 py-2 text-xs font-medium text-black">
            Lựa chọn ghế đã thay đổi — bấm <strong>Cập nhật ghế</strong> để giữ ghế mới.
          </p>
        )}

        <div className="grid gap-2 text-sm">
          <p className={SEAT_BOOKING_THEME.textMuted}>Ghế đã chọn ({seatCount}):</p>
          {seatCount > 0 ? (
            <ul className={cn('grid gap-1', SEAT_BOOKING_THEME.textPrimary)}>
              {activeSeats.map((seat) => (
                <li key={seat.id} className="flex items-center justify-between gap-2">
                  <span>
                    • {seat.seatCode} ({SEAT_TYPE_SHORT[seat.seatType] ?? seat.seatType})
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={SEAT_BOOKING_THEME.textMuted}>Chưa chọn ghế nào</p>
          )}
        </div>

        <div
          className={cn(
            'flex items-baseline justify-between gap-3 border-t pt-3 text-base font-bold tabular-nums',
            SEAT_BOOKING_THEME.divider,
            SEAT_BOOKING_THEME.textPrimary
          )}
        >
          <span>Tổng:</span>
          <span>{formatCurrency(totalAmount)}</span>
        </div>

        <div className="grid gap-2">
          {!hold ? (
            <Button
              size="lg"
              onClick={onHoldSeats}
              disabled={selectedSeats.length === 0 || holdPending}
            >
              {holdPending ? 'Đang giữ ghế...' : 'Giữ ghế'}
            </Button>
          ) : (
            <>
              <Button size="lg" onClick={onProceedCheckout}>
                Tiếp tục thanh toán
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={onUpdateHold}
                  disabled={selectedSeats.length === 0 || holdPending}
                >
                  {holdPending ? 'Đang cập nhật...' : 'Cập nhật ghế'}
                </Button>
                <Button variant="outline" onClick={onRequestRelease} disabled={releasePending}>
                  {releasePending ? 'Đang nhả...' : 'Nhả ghế'}
                </Button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Mobile (< 768px) fixed bottom summary bar above CustomerLayout bottom nav */}
      <div aria-label="Thanh tóm tắt đặt ghế" className={SEAT_BOOKING_THEME.stickyMobileBar}>
        <div className="mx-auto grid max-w-7xl gap-2">
          {hold && <HoldCountdown expiresAt={hold.expiresAt} onExpire={onHoldExpire} />}
          {hold && hasUnsavedChanges && (
            <p className="text-xs font-medium text-foreground">
              Đã đổi ghế — bấm Cập nhật để lưu lượt giữ mới.
            </p>
          )}

        {hold && hasUnsavedChanges && (
          <p className="border border-foreground/40 bg-[#FADC65] px-3 py-2 text-xs font-medium text-black">
            Lựa chọn ghế đã thay đổi — bấm <strong>Cập nhật ghế</strong> để giữ ghế mới.
          </p>
        )}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className={cn('truncate text-xs', SEAT_BOOKING_THEME.textMuted)}>
                Ghế ({seatCount}):{' '}
                <span className={cn('font-semibold', SEAT_BOOKING_THEME.textPrimary)}>
                  {seatCodesText}
                </span>
              </p>
              <p className={cn('text-base font-bold tabular-nums', SEAT_BOOKING_THEME.textPrimary)}>
                Tổng: {formatCurrency(totalAmount)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {!hold ? (
                <Button onClick={onHoldSeats} disabled={selectedSeats.length === 0 || holdPending}>
                  {holdPending ? 'Đang giữ...' : 'Giữ ghế'}
                </Button>
              ) : (
                <>
                  <Button variant="outline" onClick={onRequestRelease} disabled={releasePending}>
                    Nhả ghế
                  </Button>
                  <Button onClick={onProceedCheckout}>Tiếp tục</Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

import { useMemo, useRef } from 'react';
import { Check, Clock, Crown, Heart, X } from 'lucide-react';
import { formatCurrency } from '@cinema/shared';
import { cn } from '@/lib/utils';
import { SEAT_BOOKING_THEME } from './theme.js';

const SEAT_TYPE_LABEL = {
  standard: 'Ghế thường',
  vip: 'Ghế VIP',
  couple: 'Ghế đôi',
};

const SEAT_STATUS_LABEL = {
  available: 'Trống',
  selected: 'Đang chọn',
  held: 'Đang giữ',
  booked: 'Đã đặt',
};

function getSeatStyles({ seatType, displayState }) {
  if (displayState === 'booked') return SEAT_BOOKING_THEME.seat.booked;
  if (displayState === 'held') return SEAT_BOOKING_THEME.seat.held;
  if (displayState === 'selected') return SEAT_BOOKING_THEME.seat.selected;
  if (seatType === 'vip') return SEAT_BOOKING_THEME.seat.vip;
  if (seatType === 'couple') return SEAT_BOOKING_THEME.seat.couple;
  return SEAT_BOOKING_THEME.seat.standard;
}

/**
 * Collapses couple seat pairs into a single wide visual cell while preserving
 * the underlying seat object passed to onToggleSeat.
 */
function buildRowRenderItems(rowSeats) {
  const sorted = [...rowSeats].sort((a, b) => a.colNumber - b.colNumber);
  const items = [];
  const seenGroups = new Set();

  for (const seat of sorted) {
    if (seat.coupleGroup) {
      if (seenGroups.has(seat.coupleGroup)) continue;
      seenGroups.add(seat.coupleGroup);
      const groupSeats = sorted.filter((s) => s.coupleGroup === seat.coupleGroup);
      const combinedPrice = groupSeats.reduce((sum, s) => sum + s.price, 0);
      const status = groupSeats.some((s) => s.status === 'booked')
        ? 'booked'
        : groupSeats.some((s) => s.status === 'held')
          ? 'held'
          : 'available';

      items.push({
        key: seat.coupleGroup,
        focusId: seat.id,
        seatIds: groupSeats.map((s) => s.id),
        toggleSeat: seat,
        label: seat.coupleGroup,
        seatType: 'couple',
        price: combinedPrice,
        status,
        isCouple: true,
      });
    } else {
      items.push({
        key: seat.id,
        focusId: seat.id,
        seatIds: [seat.id],
        toggleSeat: seat,
        label: seat.seatCode,
        seatType: seat.seatType,
        price: seat.price,
        status: seat.status,
        isCouple: false,
      });
    }
  }
  return items;
}

export function SeatMap({ seats, selectedIds, onToggleSeat, disabled = false }) {
  const buttonRefs = useRef(new Map());

  const rows = useMemo(() => {
    const grouped = new Map();
    for (const seat of seats) {
      const list = grouped.get(seat.rowLabel) ?? [];
      list.push(seat);
      grouped.set(seat.rowLabel, list);
    }
    return [...grouped.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([rowLabel, rowSeats]) => ({
        rowLabel,
        items: buildRowRenderItems(rowSeats),
      }));
  }, [seats]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const legendPrices = useMemo(() => {
    const prices = {};
    for (const row of rows) {
      for (const item of row.items) {
        if (prices[item.seatType] === undefined) {
          prices[item.seatType] = item.price;
        }
      }
    }
    return prices;
  }, [rows]);

  function handleKeyDown(event, rowIndex, colIndex) {
    const keyMoves = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    };
    const move = keyMoves[event.key];
    if (!move) return;

    event.preventDefault();
    let targetRowIdx = rowIndex + move[0];
    let targetColIdx = colIndex + move[1];

    while (targetRowIdx >= 0 && targetRowIdx < rows.length) {
      const targetRow = rows[targetRowIdx];
      const clampedCol = Math.min(Math.max(targetColIdx, 0), targetRow.items.length - 1);
      const targetItem = targetRow.items[clampedCol];
      const el = targetItem ? buttonRefs.current.get(targetItem.focusId) : null;
      if (el && !el.disabled) {
        el.focus();
        return;
      }
      if (move[1] !== 0) {
        targetColIdx += move[1];
        if (targetColIdx < 0 || targetColIdx >= targetRow.items.length) break;
      } else {
        targetRowIdx += move[0];
      }
    }
  }

  return (
    <section aria-label="Sơ đồ ghế phòng chiếu" className="grid min-w-0 gap-4">
      {/* Legend above the seat map (color + icon + text) */}
      <div
        aria-label="Chú thích loại ghế và trạng thái"
        className={cn(
          SEAT_BOOKING_THEME.surfaceSubtle,
          SEAT_BOOKING_THEME.textSecondary,
          'flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 text-xs sm:px-4'
        )}
      >
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex h-5 w-5 items-center justify-center rounded-none',
              SEAT_BOOKING_THEME.seat.standard
            )}
          />
          Thường
          {legendPrices.standard !== undefined && ` (${formatCurrency(legendPrices.standard)})`}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex h-5 w-5 items-center justify-center rounded-none',
              SEAT_BOOKING_THEME.seat.vip
            )}
          >
            <Crown className="h-3 w-3" aria-hidden="true" />
          </span>
          VIP
          {legendPrices.vip !== undefined && ` (${formatCurrency(legendPrices.vip)})`}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex h-5 w-8 items-center justify-center rounded-none',
              SEAT_BOOKING_THEME.seat.couple
            )}
          >
            <Heart className="h-3 w-3" aria-hidden="true" />
          </span>
          Đôi
          {legendPrices.couple !== undefined && ` (${formatCurrency(legendPrices.couple)})`}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex h-5 w-5 items-center justify-center rounded-none',
              SEAT_BOOKING_THEME.seat.selected
            )}
          >
            <Check className="h-3 w-3" aria-hidden="true" />
          </span>
          Đang chọn
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex h-5 w-5 items-center justify-center rounded-none',
              SEAT_BOOKING_THEME.seat.held
            )}
          >
            <Clock className="h-3 w-3" aria-hidden="true" />
          </span>
          Đang giữ
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex h-5 w-5 items-center justify-center rounded-none',
              SEAT_BOOKING_THEME.seat.booked
            )}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </span>
          Đã đặt
        </span>
      </div>

      {/* Seat grid: horizontal scroll ONLY inside this frame, sticky row labels on left */}
      <div
        className={cn(
          SEAT_BOOKING_THEME.surfaceGrid,
          'w-full max-w-full overflow-x-auto p-3 sm:p-4'
        )}
      >
        <div className="mx-auto grid w-max gap-4">
          {/* Screen indicator */}
          <div className="mx-auto w-full max-w-md text-center">
            <div className={SEAT_BOOKING_THEME.screenBar} />
            <p
              className={cn(
                'mt-1.5 text-xs font-bold tracking-[0.2em] uppercase',
                SEAT_BOOKING_THEME.textMuted
              )}
            >
              Màn hình
            </p>
          </div>

          <div role="grid" aria-label="Lưới ghế ngồi" className="grid gap-2">
            {rows.map((row, rowIndex) => (
              <div key={row.rowLabel} role="row" className="flex items-center gap-2">
                <span className={SEAT_BOOKING_THEME.stickyRowLabel} aria-hidden="true">
                  {row.rowLabel}
                </span>
                <div className="flex items-center gap-2">
                  {row.items.map((item, colIndex) => {
                    const isSelected = item.seatIds.every((id) => selectedSet.has(id));
                    const displayState = isSelected ? 'selected' : item.status;
                    const isUnavailable = item.status === 'booked' || item.status === 'held';
                    const ariaLabel = `Ghế ${item.label}, ${SEAT_TYPE_LABEL[item.seatType]}, ${formatCurrency(item.price)}, ${SEAT_STATUS_LABEL[displayState]}`;

                    return (
                      <button
                        key={item.key}
                        ref={(el) => {
                          if (el) buttonRefs.current.set(item.focusId, el);
                          else buttonRefs.current.delete(item.focusId);
                        }}
                        type="button"
                        role="gridcell"
                        aria-label={ariaLabel}
                        aria-selected={isSelected}
                        disabled={disabled || isUnavailable}
                        onClick={() => onToggleSeat(item.toggleSeat)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, colIndex)}
                        className={cn(
                          'inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-none px-1.5 text-xs font-semibold transition-colors cursor-pointer',
                          SEAT_BOOKING_THEME.focusRing,
                          item.isCouple ? 'w-[136px]' : 'w-16',
                          getSeatStyles({ seatType: item.seatType, displayState })
                        )}
                      >
                        <span className="flex items-center gap-1">
                          {displayState === 'selected' && (
                            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {displayState === 'held' && (
                            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {displayState === 'booked' && (
                            <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {displayState === 'available' && item.seatType === 'vip' && (
                            <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {displayState === 'available' && item.seatType === 'couple' && (
                            <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{item.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

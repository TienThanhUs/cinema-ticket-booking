import { randomBytes } from 'node:crypto';

/**
 * Generates a 128-bit URL-safe booking code (22 chars, matching checkout schema).
 */
export function generateBookingCode() {
  return randomBytes(16).toString('base64url');
}

/**
 * Resolves the display status of a showtime seat from active holds/bookings.
 */
export function resolveSeatDisplayStatus({
  isBlocked,
  activeHoldExpiresAt,
  activeBookingStatus,
  activeBookingExpiresAt,
  now = new Date(),
}) {
  if (isBlocked) return 'booked';

  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);

  if (activeBookingStatus === 'paid') {
    return 'booked';
  }
  if (activeBookingStatus === 'pending' && activeBookingExpiresAt) {
    const expMs =
      activeBookingExpiresAt instanceof Date
        ? activeBookingExpiresAt.getTime()
        : Date.parse(activeBookingExpiresAt);
    if (expMs > nowMs) return 'held';
  }
  if (activeHoldExpiresAt) {
    const expMs =
      activeHoldExpiresAt instanceof Date
        ? activeHoldExpiresAt.getTime()
        : Date.parse(activeHoldExpiresAt);
    if (expMs > nowMs) return 'held';
  }

  return 'available';
}

/**
 * Pure pricing calculator separated for future concession/addon integration.
 */
export function calculateBookingTotal({ seatPrices, extraItems = [] }) {
  if (!Array.isArray(seatPrices) || seatPrices.length === 0) {
    throw new Error('seatPrices must be a non-empty array');
  }
  const seatsSubtotal = seatPrices.reduce((sum, price) => {
    if (!Number.isInteger(price) || price < 0) {
      throw new Error('Invalid seat price');
    }
    return sum + price;
  }, 0);

  const extrasSubtotal = extraItems.reduce((sum, item) => {
    const unitPrice = Number(item?.unitPrice ?? 0);
    const quantity = Number(item?.quantity ?? 0);
    if (!Number.isInteger(unitPrice) || unitPrice < 0 || !Number.isInteger(quantity) || quantity < 0) {
      throw new Error('Invalid extra item pricing');
    }
    return sum + unitPrice * quantity;
  }, 0);

  return {
    seatsSubtotal,
    extrasSubtotal,
    totalAmount: seatsSubtotal + extrasSubtotal,
  };
}

/**
 * Checks whether a booking can be cancelled under the showtime cutoff policy.
 */
export function canCancelBooking({ status, startsAt, cutoffMinutes, now = new Date() }) {
  if (status !== 'pending' && status !== 'paid') {
    return { allowed: false, reason: 'Đơn đặt chỗ không ở trạng thái có thể hủy' };
  }
  const startsMs = startsAt instanceof Date ? startsAt.getTime() : Date.parse(startsAt);
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const cutoffMs = cutoffMinutes * 60_000;

  if (startsMs - nowMs < cutoffMs) {
    return {
      allowed: false,
      reason: `Chỉ có thể hủy vé trước giờ chiếu tối thiểu ${cutoffMinutes} phút`,
    };
  }
  return { allowed: true };
}

/**
 * Validates seat selection against max-seats, couple-pairing, and single-seat gap rules.
 */
export function validateSeatSelectionRules({ seats, selectedSeatIds, maxSeatsPerHold }) {
  if (!Array.isArray(selectedSeatIds) || selectedSeatIds.length === 0) {
    return { valid: false, code: 'EMPTY_SELECTION', message: 'Vui lòng chọn ít nhất 1 ghế' };
  }

  const uniqueIds = new Set(selectedSeatIds);
  if (uniqueIds.size !== selectedSeatIds.length) {
    return { valid: false, code: 'DUPLICATE_SEATS', message: 'Danh sách ghế bị trùng lặp' };
  }

  if (uniqueIds.size > maxSeatsPerHold) {
    return {
      valid: false,
      code: 'MAX_SEATS_EXCEEDED',
      message: `Mỗi lượt giữ chỉ được chọn tối đa ${maxSeatsPerHold} ghế`,
    };
  }

  const byId = new Map(seats.map((s) => [s.id, s]));
  for (const id of uniqueIds) {
    const seat = byId.get(id);
    if (!seat) {
      return { valid: false, code: 'SEAT_NOT_FOUND', message: 'Ghế không tồn tại trong suất chiếu' };
    }
    if (seat.isBlocked || seat.status !== 'available') {
      return {
        valid: false,
        code: 'SEAT_UNAVAILABLE',
        message: `Ghế ${seat.seatCode} hiện không khả dụng`,
      };
    }
  }

  // Couple seat pairing rule: all seats in the same coupleGroup must be selected together.
  const byCoupleGroup = new Map();
  for (const seat of seats) {
    if (seat.coupleGroup) {
      const group = byCoupleGroup.get(seat.coupleGroup) ?? [];
      group.push(seat);
      byCoupleGroup.set(seat.coupleGroup, group);
    }
  }

  for (const id of uniqueIds) {
    const seat = byId.get(id);
    if (seat.seatType === 'couple' || seat.coupleGroup) {
      const group = seat.coupleGroup ? byCoupleGroup.get(seat.coupleGroup) ?? [] : [];
      if (group.length < 2 || group.some((partner) => !uniqueIds.has(partner.id))) {
        return {
          valid: false,
          code: 'COUPLE_PAIR_REQUIRED',
          message: `Ghế đôi ${seat.seatCode} phải được chọn theo cặp`,
        };
      }
    }
  }

  // Single-seat gap rule per row.
  const rows = new Map();
  for (const seat of seats) {
    const list = rows.get(seat.rowLabel) ?? [];
    list.push(seat);
    rows.set(seat.rowLabel, list);
  }

  for (const rowSeats of rows.values()) {
    const hasSelectionInRow = rowSeats.some((s) => uniqueIds.has(s.id));
    if (!hasSelectionInRow) continue;

    rowSeats.sort((a, b) => a.colNumber - b.colNumber);

    let i = 0;
    while (i < rowSeats.length) {
      const isOccupied = (seat) => seat.status !== 'available' || uniqueIds.has(seat.id);
      if (isOccupied(rowSeats[i])) {
        i += 1;
        continue;
      }
      const start = i;
      while (i < rowSeats.length && !isOccupied(rowSeats[i])) {
        i += 1;
      }
      const end = i - 1;
      const runLength = end - start + 1;

      if (runLength === 1) {
        const leftIsSelected = start > 0 && uniqueIds.has(rowSeats[start - 1].id);
        const rightIsSelected = end < rowSeats.length - 1 && uniqueIds.has(rowSeats[end + 1].id);
        if (leftIsSelected || rightIsSelected) {
          return {
            valid: false,
            code: 'SINGLE_SEAT_GAP',
            message: `Không được để lại 1 ghế trống đơn lẻ (${rowSeats[start].seatCode})`,
          };
        }
      }
    }
  }

  return { valid: true };
}

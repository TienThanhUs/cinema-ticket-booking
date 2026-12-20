import { randomUUID } from 'node:crypto';
import { HttpError } from '@cinema/shared/server/http';
import { generateOpaqueToken, hashToken } from '../../middlewares/seatBookingAuth.js';
import {
  countActiveHoldsByOwner,
  expireStaleForSeats,
  findShowtimeById,
  getShowtimeSeatsWithStatus,
  listBookingsByUser,
  lockShowtimeSeats,
} from './repository.js';
import {
  calculateBookingTotal,
  canCancelBooking,
  generateBookingCode,
  validateSeatSelectionRules,
} from './rules.js';

function formatShowtimeSummary(row) {
  return {
    id: row.id,
    movieTitle: row.movie_title,
    cinemaName: row.cinema_name,
    screenName: row.screen_name,
    startsAt: new Date(row.starts_at).toISOString(),
    status: row.status,
  };
}

function isOwnerMatch(row, { userId, token, tokenHashColumn }) {
  if (userId && row.user_id === userId) return true;
  if (!row.user_id && token && row[tokenHashColumn] === hashToken(token)) return true;
  return false;
}

export async function getSeatMap(db, showtimeId, config) {
  const showtime = await findShowtimeById(db, showtimeId);
  if (!showtime) {
    throw new HttpError(404, 'Không tìm thấy suất chiếu');
  }
  const seats = await getShowtimeSeatsWithStatus(db, showtimeId);
  return {
    showtime: formatShowtimeSummary(showtime),
    seats: seats.map(({ isBlocked: _isBlocked, ...seat }) => seat),
    meta: {
      maxSeatsPerHold: config.maxSeatsPerHold,
      holdTtlSeconds: config.seatHoldTtlSeconds,
    },
  };
}

export async function createSeatHold(
  db,
  { showtimeId, seatIds, userId, clientIpHash, replaceHoldToken, config }
) {
  const showtime = await findShowtimeById(db, showtimeId);
  if (!showtime) {
    throw new HttpError(404, 'Không tìm thấy suất chiếu');
  }
  if (showtime.status !== 'on_sale') {
    throw new HttpError(409, 'Suất chiếu không còn mở bán vé');
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + config.seatHoldTtlSeconds * 1000);

  return db.transaction(async (trx) => {
    // Identify any existing active hold on the same showtime to replace (seat change flow).
    let oldHolds = [];
    if (replaceHoldToken) {
      const found = await trx('seat_holds')
        .where('hold_token_hash', hashToken(replaceHoldToken))
        .where('showtime_id', showtimeId)
        .where('status', 'active')
        .where('expires_at', '>', now)
        .first();
      if (found && isOwnerMatch(found, { userId, token: replaceHoldToken, tokenHashColumn: 'hold_token_hash' })) {
        oldHolds = [found];
      }
    } else if (userId) {
      oldHolds = await trx('seat_holds')
        .where('user_id', userId)
        .where('showtime_id', showtimeId)
        .where('status', 'active')
        .where('expires_at', '>', now);
    }

    const oldHoldIds = oldHolds.map((h) => h.id);
    const oldHoldItems =
      oldHoldIds.length > 0
        ? await trx('seat_hold_items')
            .whereIn('hold_id', oldHoldIds)
            .where('is_active', true)
            .select('showtime_seat_id')
        : [];

    const allSeatIdsToLock = [
      ...new Set([...seatIds, ...oldHoldItems.map((i) => i.showtime_seat_id)]),
    ].sort();

    // Deterministic row lock on showtime_seats (ORDER BY id ASC FOR UPDATE) to prevent deadlocks.
    const lockedSeats = await lockShowtimeSeats(trx, showtimeId, allSeatIdsToLock);
    const lockedById = new Map(lockedSeats.map((s) => [s.id, s]));
    for (const id of seatIds) {
      if (!lockedById.has(id)) {
        throw new HttpError(404, 'Ghế không tồn tại trong suất chiếu');
      }
    }

    // Release old hold(s) inside the same transaction before checking limits & inserting new hold.
    if (oldHoldIds.length > 0) {
      await trx('seat_hold_items')
        .whereIn('hold_id', oldHoldIds)
        .where('is_active', true)
        .update({ is_active: false });
      await trx('seat_holds')
        .whereIn('id', oldHoldIds)
        .update({ status: 'released', updated_at: now });
    }

    // Release expired holds/pending bookings for these exact seats before insert.
    await expireStaleForSeats(trx, allSeatIdsToLock, now);

    // Enforce active hold limits per user or per IP.
    const activeCount = await countActiveHoldsByOwner(trx, { userId, clientIpHash, now });
    const limit = userId ? config.maxActiveHoldsPerUser : config.maxActiveHoldsPerIp;
    if (activeCount >= limit) {
      throw new HttpError(429, 'Bạn đang giữ quá nhiều lượt ghế cùng lúc. Vui lòng hoàn tất hoặc hủy bớt');
    }

    // Validate seat availability and business rules against current row state inside trx.
    const currentSeats = await getShowtimeSeatsWithStatus(trx, showtimeId, now);
    const ruleResult = validateSeatSelectionRules({
      seats: currentSeats,
      selectedSeatIds: seatIds,
      maxSeatsPerHold: config.maxSeatsPerHold,
    });
    if (!ruleResult.valid) {
      const status = ruleResult.code === 'SEAT_UNAVAILABLE' ? 409 : 422;
      throw new HttpError(status, ruleResult.message);
    }

    const selectedSeats = seatIds.map((id) => lockedById.get(id));
    const { totalAmount } = calculateBookingTotal({
      seatPrices: selectedSeats.map((s) => s.price),
    });

    const holdId = randomUUID();
    const holdToken = generateOpaqueToken(24);

    await trx('seat_holds').insert({
      id: holdId,
      showtime_id: showtimeId,
      hold_token_hash: hashToken(holdToken),
      user_id: userId ?? null,
      client_ip_hash: clientIpHash ?? null,
      status: 'active',
      expires_at: expiresAt,
      created_at: now,
      updated_at: now,
    });

    await trx('seat_hold_items').insert(
      selectedSeats.map((seat) => ({
        id: randomUUID(),
        hold_id: holdId,
        showtime_seat_id: seat.id,
        is_active: true,
        created_at: now,
      }))
    );

    return {
      holdId,
      holdToken,
      showtimeId,
      expiresAt: expiresAt.toISOString(),
      totalAmount,
      seats: selectedSeats.map((s) => ({
        id: s.id,
        seatCode: s.seat_code,
        seatType: s.seat_type,
        price: s.price,
      })),
    };
  });
}

export async function releaseSeatHold(db, { holdId, userId, holdToken }) {
  return db.transaction(async (trx) => {
    const hold = await trx('seat_holds').where('id', holdId).first();
    if (!hold || !isOwnerMatch(hold, { userId, token: holdToken, tokenHashColumn: 'hold_token_hash' })) {
      throw new HttpError(404, 'Không tìm thấy lượt giữ ghế');
    }

    const items = await trx('seat_hold_items')
      .where('hold_id', holdId)
      .select('showtime_seat_id');
    const seatIds = items.map((i) => i.showtime_seat_id);

    await lockShowtimeSeats(trx, hold.showtime_id, seatIds);

    const freshHold = await trx('seat_holds').where('id', holdId).first();
    if (freshHold.status !== 'active') {
      throw new HttpError(409, 'Lượt giữ ghế không còn ở trạng thái hoạt động');
    }

    const now = new Date();
    await trx('seat_hold_items')
      .where('hold_id', holdId)
      .where('is_active', true)
      .update({ is_active: false });
    await trx('seat_holds')
      .where('id', holdId)
      .update({ status: 'released', updated_at: now });

    return { holdId, status: 'released' };
  });
}

export async function createBooking(
  db,
  { holdId, userId, holdToken, customerName, customerEmail, customerPhone, config }
) {
  const now = new Date();
  const bookingExpiresAt = new Date(now.getTime() + config.bookingPaymentTtlSeconds * 1000);

  return db.transaction(async (trx) => {
    const hold = await trx('seat_holds').where('id', holdId).first();
    if (!hold || !isOwnerMatch(hold, { userId, token: holdToken, tokenHashColumn: 'hold_token_hash' })) {
      throw new HttpError(404, 'Không tìm thấy lượt giữ ghế');
    }

    const holdItems = await trx('seat_hold_items')
      .where('hold_id', holdId)
      .select('showtime_seat_id');
    if (holdItems.length === 0) {
      throw new HttpError(409, 'Lượt giữ ghế không hợp lệ');
    }
    const seatIds = holdItems.map((i) => i.showtime_seat_id);

    // Lock showtime_seats in ascending id order before checking/inserting.
    const lockedSeats = await lockShowtimeSeats(trx, hold.showtime_id, seatIds);

    // Expire stale holds/pending bookings for these exact seats before insert.
    await expireStaleForSeats(trx, seatIds, now);

    // Re-read hold after lock & expiration cleanup.
    const freshHold = await trx('seat_holds').where('id', holdId).first();
    if (!freshHold || freshHold.status !== 'active' || new Date(freshHold.expires_at) <= now) {
      throw new HttpError(409, 'Lượt giữ ghế đã hết hạn hoặc đã được sử dụng');
    }

    const existingActiveBookingSeat = await trx('booking_seats')
      .whereIn('showtime_seat_id', seatIds)
      .where('is_active', true)
      .first();
    if (existingActiveBookingSeat) {
      throw new HttpError(409, 'Ghế đã được đặt bởi đơn khác');
    }

    const { totalAmount } = calculateBookingTotal({
      seatPrices: lockedSeats.map((s) => s.price),
    });

    const bookingId = randomUUID();
    const bookingCode = generateBookingCode();
    const guestToken = userId ? null : generateOpaqueToken(24);
    const guestTokenHash = guestToken ? hashToken(guestToken) : null;

    await trx('seat_hold_items')
      .where('hold_id', holdId)
      .where('is_active', true)
      .update({ is_active: false });
    await trx('seat_holds')
      .where('id', holdId)
      .update({ status: 'converted', updated_at: now });

    await trx('bookings').insert({
      id: bookingId,
      booking_code: bookingCode,
      showtime_id: hold.showtime_id,
      hold_id: holdId,
      user_id: userId ?? null,
      guest_token_hash: guestTokenHash,
      customer_name: customerName,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      total_amount: totalAmount,
      status: 'pending',
      expires_at: bookingExpiresAt,
      created_at: now,
      updated_at: now,
    });

    await trx('booking_seats').insert(
      lockedSeats.map((seat) => ({
        id: randomUUID(),
        booking_id: bookingId,
        showtime_seat_id: seat.id,
        seat_code: seat.seat_code,
        seat_type: seat.seat_type,
        unit_price: seat.price,
        is_active: true,
        created_at: now,
      }))
    );

    return {
      id: bookingId,
      bookingCode,
      status: 'pending',
      showtimeId: hold.showtime_id,
      totalAmount,
      expiresAt: bookingExpiresAt.toISOString(),
      paidAt: null,
      cancelledAt: null,
      customerName,
      customerEmail,
      customerPhone,
      guestToken,
      seats: lockedSeats.map((s) => ({
        seatCode: s.seat_code,
        seatType: s.seat_type,
        unitPrice: s.price,
      })),
    };
  });
}

export async function getBookingHistory(db, { userId, page, pageSize }) {
  const { rows, total } = await listBookingsByUser(db, { userId, page, pageSize });
  const data = rows.map((row) => ({
    id: row.id,
    bookingCode: row.booking_code,
    status: row.status,
    totalAmount: row.total_amount,
    createdAt: row.created_at.toISOString(),
    showtime: {
      id: row.showtime_id,
      movieTitle: row.movie_title,
      cinemaName: row.cinema_name,
      screenName: row.screen_name,
      startsAt: row.starts_at.toISOString(),
    },
  }));
  return { data, meta: { page, pageSize, total } };
}

export async function getBookingById(db, { bookingId, userId, guestToken }) {
  if (!userId && !guestToken) {
    throw new HttpError(401, 'Vui lòng cung cấp thông tin xác thực đơn đặt chỗ');
  }

  const booking = await db('bookings').where('id', bookingId).first();
  if (
    !booking ||
    !isOwnerMatch(booking, { userId, token: guestToken, tokenHashColumn: 'guest_token_hash' })
  ) {
    throw new HttpError(404, 'Không tìm thấy đơn đặt chỗ');
  }

  const [showtime, seats] = await Promise.all([
    findShowtimeById(db, booking.showtime_id),
    db('booking_seats')
      .where('booking_id', booking.id)
      .orderBy('seat_code', 'asc')
      .select('seat_code', 'seat_type', 'unit_price'),
  ]);

  return {
    id: booking.id,
    bookingCode: booking.booking_code,
    status: booking.status,
    showtimeId: booking.showtime_id,
    showtime: showtime ? formatShowtimeSummary(showtime) : undefined,
    totalAmount: booking.total_amount,
    expiresAt: new Date(booking.expires_at).toISOString(),
    paidAt: booking.paid_at ? new Date(booking.paid_at).toISOString() : null,
    cancelledAt: booking.cancelled_at ? new Date(booking.cancelled_at).toISOString() : null,
    customerName: booking.customer_name,
    customerEmail: booking.customer_email,
    customerPhone: booking.customer_phone,
    seats: seats.map((s) => ({
      seatCode: s.seat_code,
      seatType: s.seat_type,
      unitPrice: s.unit_price,
    })),
  };
}

export async function cancelBooking(db, { bookingId, userId, guestToken, reason, config }) {
  if (!userId && !guestToken) {
    throw new HttpError(401, 'Vui lòng cung cấp thông tin xác thực đơn đặt chỗ');
  }

  return db.transaction(async (trx) => {
    const booking = await trx('bookings').where('id', bookingId).first();
    if (
      !booking ||
      !isOwnerMatch(booking, { userId, token: guestToken, tokenHashColumn: 'guest_token_hash' })
    ) {
      throw new HttpError(404, 'Không tìm thấy đơn đặt chỗ');
    }

    const bookingSeats = await trx('booking_seats')
      .where('booking_id', bookingId)
      .select('showtime_seat_id');
    const seatIds = bookingSeats.map((s) => s.showtime_seat_id);

    await lockShowtimeSeats(trx, booking.showtime_id, seatIds);

    const freshBooking = await trx('bookings').where('id', bookingId).first();
    const showtime = await findShowtimeById(trx, freshBooking.showtime_id);

    const now = new Date();
    const cancelCheck = canCancelBooking({
      status: freshBooking.status,
      startsAt: showtime.starts_at,
      cutoffMinutes: config.bookingCancelCutoffMinutes,
      now,
    });
    if (!cancelCheck.allowed) {
      throw new HttpError(409, cancelCheck.reason);
    }

    await trx('booking_seats')
      .where('booking_id', bookingId)
      .where('is_active', true)
      .update({ is_active: false });

    await trx('bookings').where('id', bookingId).update({
      status: 'cancelled',
      cancelled_at: now,
      cancellation_reason: reason ?? null,
      updated_at: now,
    });

    return {
      id: freshBooking.id,
      bookingCode: freshBooking.booking_code,
      status: 'cancelled',
      cancelledAt: now.toISOString(),
    };
  });
}

export async function confirmPayment(db, { bookingId, logger }) {
  return db.transaction(async (trx) => {
    const booking = await trx('bookings').where('id', bookingId).first();
    if (!booking) {
      throw new HttpError(404, 'Không tìm thấy đơn đặt chỗ');
    }

    const bookingSeats = await trx('booking_seats')
      .where('booking_id', bookingId)
      .select('showtime_seat_id');
    const seatIds = bookingSeats.map((s) => s.showtime_seat_id);

    // Lock showtime_seats in deterministic ascending id order first.
    await lockShowtimeSeats(trx, booking.showtime_id, seatIds);

    // Re-read bookings.status and expires_at after acquiring row locks.
    const freshBooking = await trx('bookings').where('id', bookingId).first();
    const now = new Date();

    if (freshBooking.status === 'paid') {
      return {
        id: freshBooking.id,
        bookingCode: freshBooking.booking_code,
        status: 'paid',
        paidAt: new Date(freshBooking.paid_at).toISOString(),
      };
    }

    if (
      freshBooking.status === 'expired' ||
      freshBooking.status === 'cancelled' ||
      (freshBooking.status === 'pending' && new Date(freshBooking.expires_at) <= now)
    ) {
      if (freshBooking.status === 'pending') {
        await trx('booking_seats')
          .where('booking_id', bookingId)
          .where('is_active', true)
          .update({ is_active: false });
        await trx('bookings')
          .where('id', bookingId)
          .update({ status: 'expired', updated_at: now });
      }
      logger?.warn(
        { bookingId, status: freshBooking.status, expiresAt: freshBooking.expires_at },
        'Payment confirmation received for expired or cancelled booking — refund required'
      );
      throw new HttpError(409, 'Đơn đặt chỗ đã hết hạn hoặc đã bị hủy, cần hoàn tiền');
    }

    await trx('bookings').where('id', bookingId).update({
      status: 'paid',
      paid_at: now,
      updated_at: now,
    });

    return {
      id: freshBooking.id,
      bookingCode: freshBooking.booking_code,
      status: 'paid',
      paidAt: now.toISOString(),
    };
  });
}

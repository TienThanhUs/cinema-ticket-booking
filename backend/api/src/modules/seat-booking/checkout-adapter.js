import { randomUUID } from 'node:crypto';
import { HttpError } from '@cinema/shared/server/http';
import { isOwnerMatch } from '../../middlewares/seatBookingAuth.js';
import {
  expireStaleForSeats,
  findShowtimeById,
  lockShowtimeSeats,
} from './repository.js';
import { calculateBookingTotal, canCancelBooking, generateBookingCode } from './rules.js';

function isHoldOwner(hold, { userId, guestToken }) {
  return isOwnerMatch(hold, { userId, token: guestToken, tokenHashColumn: 'hold_token_hash' });
}

const LOOKUP_STATUS_BY_BOOKING_STATUS = new Map([
  ['paid', 'confirmed'],
  ['pending', 'pending'],
  ['expired', 'expired'],
  ['cancelled', 'cancelled'],
]);

export function getBookingLookupStatus(booking, now = new Date()) {
  const effectiveStatus =
    booking.status === 'pending' && new Date(booking.expires_at) <= now
      ? 'expired'
      : booking.status;
  const lookupStatus = LOOKUP_STATUS_BY_BOOKING_STATUS.get(effectiveStatus);
  if (!lookupStatus) throw new HttpError(500, 'Trạng thái đặt chỗ không hợp lệ');
  return lookupStatus;
}

export function createSeatBookingCheckoutAdapter(
  defaultDb,
  { paymentTtlSeconds = 900, bookingCancelCutoffMinutes = 60 } = {}
) {
  return {
    async inspectHold(trxOrDb = defaultDb, { holdId, userId, guestToken }) {
      const hold = await trxOrDb('seat_holds').where('id', holdId).first();
      if (!hold || !isHoldOwner(hold, { userId, guestToken }) || hold.status !== 'active') {
        return null;
      }

      const [showtime, seats] = await Promise.all([
        findShowtimeById(trxOrDb, hold.showtime_id),
        trxOrDb('seat_hold_items as shi')
          .join('showtime_seats as ss', 'ss.id', 'shi.showtime_seat_id')
          .where('shi.hold_id', holdId)
          .where('shi.is_active', true)
          .orderBy('ss.seat_code', 'asc')
          .select('ss.seat_code', 'ss.price'),
      ]);

      if (!showtime || seats.length === 0) return null;

      const { totalAmount: ticketTotal } = calculateBookingTotal({
        seatPrices: seats.map((s) => s.price),
      });

      return {
        movieTitle: showtime.movie_title,
        cinemaName: showtime.cinema_name,
        startsAt: new Date(showtime.starts_at).toISOString(),
        expiresAt: new Date(hold.expires_at).toISOString(),
        seats: seats.map((s) => s.seat_code),
        ticketTotal,
      };
    },

    async reserveForPayment(trx, { holdId, checkoutId, userId, guestToken }) {
      const now = new Date();
      const hold = await trx('seat_holds').where('id', holdId).first();
      if (!hold || !isHoldOwner(hold, { userId, guestToken })) {
        throw new HttpError(409, 'Ghế không còn khả dụng');
      }

      const items = await trx('seat_hold_items')
        .where('hold_id', holdId)
        .select('showtime_seat_id');
      const seatIds = items.map((i) => i.showtime_seat_id);

      await lockShowtimeSeats(trx, hold.showtime_id, seatIds);
      await expireStaleForSeats(trx, seatIds, now);

      const freshHold = await trx('seat_holds').where('id', holdId).first();
      if (!freshHold || freshHold.status !== 'active' || new Date(freshHold.expires_at) <= now) {
        throw new HttpError(409, 'Ghế không còn khả dụng');
      }

      const extendedExpiresAt = new Date(
        Math.max(new Date(freshHold.expires_at).getTime(), now.getTime() + paymentTtlSeconds * 1000)
      );

      await trx('seat_holds').where('id', holdId).update({
        status: 'payment',
        checkout_id: checkoutId,
        expires_at: extendedExpiresAt,
        updated_at: now,
      });
    },

    async confirm(trx, { holdId, checkoutId, userId, contact, total }) {
      const now = new Date();
      const hold = await trx('seat_holds').where('id', holdId).first();
      if (!hold) {
        throw new HttpError(409, 'Lượt giữ ghế không tồn tại');
      }

      if (hold.status === 'converted' && hold.checkout_id === checkoutId) {
        const existing = await trx('bookings').where('hold_id', holdId).first();
        if (existing) return existing.booking_code;
      }

      const items = await trx('seat_hold_items')
        .where('hold_id', holdId)
        .select('showtime_seat_id');
      const seatIds = items.map((i) => i.showtime_seat_id);

      const lockedSeats = await lockShowtimeSeats(trx, hold.showtime_id, seatIds);
      const freshHold = await trx('seat_holds').where('id', holdId).first();
      if (!freshHold || freshHold.status !== 'payment' || freshHold.checkout_id !== checkoutId) {
        throw new HttpError(409, 'Lượt giữ ghế không ở trạng thái chờ thanh toán');
      }

      const bookingCode = generateBookingCode();
      const bookingId = randomUUID();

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
        showtime_id: freshHold.showtime_id,
        hold_id: holdId,
        user_id: userId ?? null,
        guest_token_hash: userId ? null : freshHold.hold_token_hash,
        customer_name: contact.name,
        customer_email: contact.email,
        customer_phone: '0000000000',
        total_amount: total,
        status: 'paid',
        expires_at: now,
        paid_at: now,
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

      return bookingCode;
    },

    async release(trx, { holdId, checkoutId, status }) {
      const now = new Date();
      const hold = await trx('seat_holds')
        .where({ id: holdId, checkout_id: checkoutId })
        .first();
      if (!hold || hold.status !== 'payment') return;

      const items = await trx('seat_hold_items')
        .where('hold_id', holdId)
        .select('showtime_seat_id');
      await lockShowtimeSeats(
        trx,
        hold.showtime_id,
        items.map((i) => i.showtime_seat_id)
      );

      await trx('seat_hold_items')
        .where('hold_id', holdId)
        .where('is_active', true)
        .update({ is_active: false });
      await trx('seat_holds')
        .where('id', holdId)
        .update({
          status: status === 'expired' ? 'expired' : 'released',
          updated_at: now,
        });
    },

    async lookup(dbOrTrx = defaultDb, { code, userId, guestToken }) {
      const booking = await dbOrTrx('bookings').where('booking_code', code).first();
      if (!booking) return null;

      const [showtime, seats] = await Promise.all([
        findShowtimeById(dbOrTrx, booking.showtime_id),
        dbOrTrx('booking_seats')
          .where('booking_id', booking.id)
          .orderBy('seat_code', 'asc')
          .select('seat_code'),
      ]);
      if (!showtime) return null;

      const now = new Date();
      const status = getBookingLookupStatus(booking, now);
      const ownsBooking = isOwnerMatch(booking, {
        userId,
        token: guestToken,
        tokenHashColumn: 'guest_token_hash',
      });
      const canCancel =
        ownsBooking &&
        status !== 'expired' &&
        canCancelBooking({
          status: booking.status,
          startsAt: showtime.starts_at,
          cutoffMinutes: bookingCancelCutoffMinutes,
          now,
        }).allowed;
      return {
        movieTitle: showtime.movie_title,
        cinemaName: showtime.cinema_name,
        startsAt: new Date(showtime.starts_at).toISOString(),
        seats: seats.map((s) => s.seat_code),
        status,
        email: booking.customer_email,
        cancellation: canCancel ? { bookingId: booking.id } : undefined,
      };
    },
  };
}

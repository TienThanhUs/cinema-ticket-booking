import { resolveSeatDisplayStatus } from './rules.js';

export async function findShowtimeById(db, showtimeId) {
  return db('showtimes')
    .where('id', showtimeId)
    .select('id', 'movie_title', 'cinema_name', 'screen_name', 'starts_at', 'status')
    .first();
}

export async function listBookingsByUser(db, { userId, page, pageSize }) {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new TypeError('A booking owner is required');
  }

  return db.transaction(
    async (trx) => {
      const ownedBookings = trx('bookings as b').where('b.user_id', userId);
      const { total } = await ownedBookings.clone().count({ total: 'b.id' }).first();
      const rows = await ownedBookings
        .join('showtimes as s', 's.id', 'b.showtime_id')
        .select(
          'b.id',
          'b.booking_code',
          'b.status',
          'b.total_amount',
          'b.created_at',
          'b.showtime_id',
          's.movie_title',
          's.cinema_name',
          's.screen_name',
          's.starts_at'
        )
        .orderBy('b.created_at', 'desc')
        .orderBy('b.id', 'desc')
        .limit(pageSize)
        .offset((page - 1) * pageSize);

      return { rows, total: Number(total) };
    },
    { isolationLevel: 'repeatable read', readOnly: true }
  );
}

export async function lockShowtimeSeats(trx, showtimeId, seatIds) {
  if (!seatIds.length) return [];
  const sortedIds = [...new Set(seatIds)].sort();
  return trx('showtime_seats')
    .where('showtime_id', showtimeId)
    .whereIn('id', sortedIds)
    .orderBy('id', 'asc')
    .forUpdate()
    .select(
      'id',
      'showtime_id',
      'seat_code',
      'row_label',
      'col_number',
      'seat_type',
      'couple_group',
      'price',
      'is_blocked'
    );
}

/**
 * Releases expired seat_hold_items and booking_seats (is_active = false)
 * for the exact showtime_seat_id list inside the current transaction
 * so partial unique indexes do not falsely block valid inserts.
 */
export async function expireStaleForSeats(trx, seatIds, now = new Date()) {
  if (!seatIds.length) return { expiredHoldIds: [], expiredBookingIds: [] };

  const expiredHoldItems = await trx('seat_hold_items as shi')
    .join('seat_holds as sh', 'sh.id', 'shi.hold_id')
    .whereIn('shi.showtime_seat_id', seatIds)
    .where('shi.is_active', true)
    .whereIn('sh.status', ['active', 'payment'])
    .where('sh.expires_at', '<=', now)
    .select('shi.id', 'shi.hold_id');

  const expiredHoldIds = [...new Set(expiredHoldItems.map((r) => r.hold_id))];
  if (expiredHoldItems.length > 0) {
    await trx('seat_hold_items')
      .whereIn(
        'id',
        expiredHoldItems.map((r) => r.id)
      )
      .update({ is_active: false });

    await trx('seat_holds')
      .whereIn('id', expiredHoldIds)
      .whereIn('status', ['active', 'payment'])
      .where('expires_at', '<=', now)
      .update({ status: 'expired', updated_at: now });
  }

  const expiredBookingSeats = await trx('booking_seats as bs')
    .join('bookings as b', 'b.id', 'bs.booking_id')
    .whereIn('bs.showtime_seat_id', seatIds)
    .where('bs.is_active', true)
    .where('b.status', 'pending')
    .where('b.expires_at', '<=', now)
    .select('bs.id', 'bs.booking_id');

  const expiredBookingIds = [...new Set(expiredBookingSeats.map((r) => r.booking_id))];
  if (expiredBookingSeats.length > 0) {
    await trx('booking_seats')
      .whereIn(
        'id',
        expiredBookingSeats.map((r) => r.id)
      )
      .update({ is_active: false });

    await trx('bookings')
      .whereIn('id', expiredBookingIds)
      .where('status', 'pending')
      .where('expires_at', '<=', now)
      .update({ status: 'expired', updated_at: now });
  }

  return { expiredHoldIds, expiredBookingIds };
}

/**
 * Fetches all seats for a showtime with resolved display status in a single query (no N+1).
 */
export async function getShowtimeSeatsWithStatus(db, showtimeId, now = new Date()) {
  const rows = await db('showtime_seats as ss')
    .leftJoin('seat_hold_items as shi', function joinActiveHoldItem() {
      this.on('shi.showtime_seat_id', '=', 'ss.id').andOnVal('shi.is_active', '=', true);
    })
    .leftJoin('seat_holds as sh', function joinActiveHold() {
      this.on('sh.id', '=', 'shi.hold_id').andOnIn('sh.status', ['active', 'payment']);
    })
    .leftJoin('booking_seats as bs', function joinActiveBookingSeat() {
      this.on('bs.showtime_seat_id', '=', 'ss.id').andOnVal('bs.is_active', '=', true);
    })
    .leftJoin('bookings as b', 'b.id', 'bs.booking_id')
    .where('ss.showtime_id', showtimeId)
    .orderBy([
      { column: 'ss.row_label', order: 'asc' },
      { column: 'ss.col_number', order: 'asc' },
    ])
    .select(
      'ss.id',
      'ss.seat_code',
      'ss.row_label',
      'ss.col_number',
      'ss.seat_type',
      'ss.couple_group',
      'ss.price',
      'ss.is_blocked',
      'sh.expires_at as active_hold_expires_at',
      'b.status as active_booking_status',
      'b.expires_at as active_booking_expires_at'
    );

  return rows.map((row) => ({
    id: row.id,
    seatCode: row.seat_code,
    rowLabel: row.row_label,
    colNumber: row.col_number,
    seatType: row.seat_type,
    coupleGroup: row.couple_group,
    price: row.price,
    isBlocked: row.is_blocked,
    status: resolveSeatDisplayStatus({
      isBlocked: row.is_blocked,
      activeHoldExpiresAt: row.active_hold_expires_at,
      activeBookingStatus: row.active_booking_status,
      activeBookingExpiresAt: row.active_booking_expires_at,
      now,
    }),
  }));
}

export async function countActiveHoldsByOwner(trx, { userId, clientIpHash, now = new Date() }) {
  const query = trx('seat_holds')
    .whereIn('status', ['active', 'payment'])
    .where('expires_at', '>', now);
  if (userId) {
    query.where('user_id', userId);
  } else if (clientIpHash) {
    query.whereNull('user_id').where('client_ip_hash', clientIpHash);
  } else {
    return 0;
  }
  const [{ count }] = await query.count('* as count');
  return Number(count);
}

/**
 * Periodic/explicit cleanup of expired holds and pending bookings,
 * locking affected showtime_seats in ascending id order to prevent deadlocks.
 */
export async function cleanupExpiredRecords(db, now = new Date()) {
  return db.transaction(async (trx) => {
    const staleHoldRows = await trx('seat_hold_items as shi')
      .join('seat_holds as sh', 'sh.id', 'shi.hold_id')
      .where('shi.is_active', true)
      .whereIn('sh.status', ['active', 'payment'])
      .where('sh.expires_at', '<=', now)
      .select('shi.showtime_seat_id');

    const staleBookingRows = await trx('booking_seats as bs')
      .join('bookings as b', 'b.id', 'bs.booking_id')
      .where('bs.is_active', true)
      .where('b.status', 'pending')
      .where('b.expires_at', '<=', now)
      .select('bs.showtime_seat_id');

    const seatIds = [
      ...new Set([
        ...staleHoldRows.map((r) => r.showtime_seat_id),
        ...staleBookingRows.map((r) => r.showtime_seat_id),
      ]),
    ].sort();

    if (seatIds.length === 0) {
      return { expiredHoldIds: [], expiredBookingIds: [] };
    }

    await trx('showtime_seats').whereIn('id', seatIds).orderBy('id', 'asc').forUpdate().select('id');
    return expireStaleForSeats(trx, seatIds, now);
  });
}

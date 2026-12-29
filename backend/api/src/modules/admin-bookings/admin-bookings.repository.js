import { HttpError } from '@cinema/shared/server/http';
import { lockShowtimeSeats } from '../seat-booking/repository.js';

const SORT_COLUMNS = Object.freeze({
  createdAt: 'b.created_at',
  startsAt: 's.starts_at',
  totalAmount: 'b.total_amount',
  status: 'b.status',
});

function toIso(value) {
  return value ? new Date(value).toISOString() : null;
}

export function resolveEffectiveBookingStatus(status, expiresAt, now = new Date()) {
  if (status === 'pending' && expiresAt) {
    const expiresMs = expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(expiresAt);
    const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
    if (Number.isFinite(expiresMs) && Number.isFinite(nowMs) && expiresMs <= nowMs) {
      return 'expired';
    }
  }
  return status;
}

export function canAdminCancelBooking({
  status,
  expiresAt = null,
  showtimeStatus,
  startsAt,
  checkedInAt,
  now = new Date(),
}) {
  if (checkedInAt) {
    return { allowed: false, reason: 'Vé đã được soát check-in, không thể hủy' };
  }
  const effectiveStatus = resolveEffectiveBookingStatus(status, expiresAt, now);
  if (effectiveStatus === 'expired') {
    return { allowed: false, reason: 'Đơn đặt chỗ đã hết hạn thanh toán, không thể hủy' };
  }
  if (effectiveStatus !== 'pending' && effectiveStatus !== 'paid') {
    return { allowed: false, reason: 'Đơn đặt chỗ không ở trạng thái có thể hủy' };
  }
  const startsMs = startsAt instanceof Date ? startsAt.getTime() : Date.parse(startsAt);
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  if (
    ['started', 'completed'].includes(showtimeStatus) ||
    !Number.isFinite(startsMs) ||
    startsMs <= nowMs
  ) {
    return { allowed: false, reason: 'Suất chiếu đã bắt đầu, không thể hủy vé' };
  }
  return { allowed: true };
}

function toShowtimeDto(row) {
  return {
    id: row.showtime_id,
    movieId: row.movie_id ?? null,
    movieTitle: row.movie_title,
    cinemaId: row.cinema_id ?? null,
    cinemaName: row.resolved_cinema_name || row.cinema_name,
    screenName: row.screen_name,
    format: row.format ?? null,
    startsAt: toIso(row.starts_at),
    status: row.showtime_status,
  };
}

function toListItemDto(row, seatCodes = []) {
  return {
    id: row.id,
    bookingCode: row.booking_code,
    status: row.status,
    totalAmount: row.total_amount,
    seatCount: seatCodes.length,
    seatCodes,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    createdAt: toIso(row.created_at),
    expiresAt: toIso(row.expires_at),
    paidAt: toIso(row.paid_at),
    cancelledAt: toIso(row.cancelled_at),
    checkedInAt: toIso(row.checked_in_at),
    showtime: toShowtimeDto(row),
  };
}

function toDetailDto(row, seats = []) {
  const seatCodes = seats.map((seat) => seat.seatCode);
  return {
    ...toListItemDto(row, seatCodes),
    cancellationReason: row.cancellation_reason ?? null,
    checkedInBy: row.staff_user_id ?? null,
    seats,
  };
}

function baseQuery(db) {
  return db('bookings as b')
    .join('showtimes as s', 's.id', 'b.showtime_id')
    .leftJoin('cinemas as c', 'c.id', 's.cinema_id')
    .leftJoin('booking_checkins as bc', 'bc.booking_id', 'b.id');
}

function applyFilters(query, filters, { cinemaId, now = new Date() } = {}) {
  const effectiveCinemaId = cinemaId ?? filters.cinemaId;
  if (effectiveCinemaId) {
    query.where('s.cinema_id', effectiveCinemaId);
  }
  if (filters.status === 'expired') {
    query.where((builder) =>
      builder
        .where('b.status', 'expired')
        .orWhere((expiredPending) =>
          expiredPending
            .where('b.status', 'pending')
            .whereNotNull('b.expires_at')
            .where('b.expires_at', '<=', now)
        )
    );
  } else if (filters.status === 'pending') {
    query
      .where('b.status', 'pending')
      .where((activePending) =>
        activePending.whereNull('b.expires_at').orWhere('b.expires_at', '>', now)
      );
  } else if (filters.status) {
    query.where('b.status', filters.status);
  }
  if (filters.q) {
    const pattern = `%${filters.q}%`;
    query.where((builder) =>
      builder
        .whereILike('b.booking_code', pattern)
        .orWhereILike('b.customer_name', pattern)
        .orWhereILike('b.customer_email', pattern)
        .orWhereILike('b.customer_phone', pattern)
        .orWhereILike('s.movie_title', pattern)
    );
  }
  if (filters.dateFrom) {
    query.where('s.starts_at', '>=', new Date(`${filters.dateFrom}T00:00:00+07:00`));
  }
  if (filters.dateTo) {
    const nextDay = new Date(`${filters.dateTo}T00:00:00+07:00`);
    nextDay.setDate(nextDay.getDate() + 1);
    query.where('s.starts_at', '<', nextDay);
  }
  return query;
}

const BOOKING_COLUMNS = [
  'b.id',
  'b.booking_code',
  'b.status',
  'b.showtime_id',
  'b.total_amount',
  'b.customer_name',
  'b.customer_email',
  'b.customer_phone',
  'b.created_at',
  'b.expires_at',
  'b.paid_at',
  'b.cancelled_at',
  'b.cancellation_reason',
  'bc.checked_in_at',
  'bc.staff_user_id',
  's.movie_id',
  's.movie_title',
  's.cinema_id',
  's.cinema_name',
  'c.name as resolved_cinema_name',
  's.screen_name',
  's.format',
  's.starts_at',
  's.status as showtime_status',
];

async function seatCodesByBookingIds(db, bookingIds) {
  if (bookingIds.length === 0) return new Map();
  const rows = await db('booking_seats')
    .whereIn('booking_id', bookingIds)
    .orderBy('seat_code', 'asc')
    .select('booking_id', 'seat_code');
  const result = new Map();
  for (const row of rows) {
    if (!result.has(row.booking_id)) result.set(row.booking_id, []);
    result.get(row.booking_id).push(row.seat_code);
  }
  return result;
}

export function createAdminBookingsRepository(db) {
  return {
    async cinemaIdForBooking(bookingId) {
      const row = await db('bookings as b')
        .join('showtimes as s', 's.id', 'b.showtime_id')
        .where('b.id', bookingId)
        .first('s.cinema_id');
      return row?.cinema_id ?? null;
    },

    async list(filters, { cinemaId } = {}) {
      const now = new Date();
      const query = () => applyFilters(baseQuery(db), filters, { cinemaId, now });
      const [{ count }] = await query().countDistinct({ count: 'b.id' });
      const rowsQuery = query().select(...BOOKING_COLUMNS);
      if (filters.sort === 'status') {
        const direction = filters.order === 'asc' ? 'asc' : 'desc';
        rowsQuery.orderByRaw(
          `CASE WHEN b.status = 'pending' AND b.expires_at IS NOT NULL AND b.expires_at <= ? THEN 'expired' ELSE b.status END ${direction}`,
          [now]
        );
      } else {
        rowsQuery.orderBy(SORT_COLUMNS[filters.sort] ?? SORT_COLUMNS.createdAt, filters.order);
      }
      const rows = await rowsQuery
        .orderBy('b.id', 'desc')
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize);

      const seatsMap = await seatCodesByBookingIds(
        db,
        rows.map((row) => row.id)
      );
      const total = Number(count);
      return {
        items: rows.map((row) => toListItemDto(row, seatsMap.get(row.id) ?? [])),
        meta: {
          page: filters.page,
          pageSize: filters.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
        },
      };
    },

    async findById(bookingId) {
      const row = await baseQuery(db)
        .where('b.id', bookingId)
        .first(...BOOKING_COLUMNS);
      if (!row) return null;

      const seatRows = await db('booking_seats')
        .where('booking_id', bookingId)
        .orderBy('seat_code', 'asc')
        .select('seat_code', 'seat_type', 'unit_price');

      const seats = seatRows.map((seat) => ({
        seatCode: seat.seat_code,
        seatType: seat.seat_type,
        unitPrice: seat.unit_price,
      }));

      return toDetailDto(row, seats);
    },

    async cancel(bookingId, { reason, now = new Date() } = {}) {
      const normalizedReason = reason?.trim() || null;

      return db.transaction(async (trx) => {
        const booking = await trx('bookings').where('id', bookingId).first();
        if (!booking) {
          throw new HttpError(404, 'Không tìm thấy đơn đặt chỗ');
        }

        const bookingSeats = await trx('booking_seats')
          .where('booking_id', bookingId)
          .select('showtime_seat_id');
        const seatIds = bookingSeats.map((seat) => seat.showtime_seat_id);

        await lockShowtimeSeats(trx, booking.showtime_id, seatIds);

        const [freshBooking, showtime, checkin] = await Promise.all([
          trx('bookings').where('id', bookingId).first(),
          trx('showtimes').where('id', booking.showtime_id).first('id', 'starts_at', 'status'),
          trx('booking_checkins').where('booking_id', bookingId).first('checked_in_at'),
        ]);

        const eligibility = canAdminCancelBooking({
          status: freshBooking.status,
          expiresAt: freshBooking.expires_at,
          showtimeStatus: showtime?.status,
          startsAt: showtime?.starts_at,
          checkedInAt: checkin?.checked_in_at ?? null,
          now,
        });
        if (!eligibility.allowed) {
          throw new HttpError(409, eligibility.reason);
        }

        await trx('booking_seats')
          .where('booking_id', bookingId)
          .where('is_active', true)
          .update({ is_active: false });

        await trx('bookings').where('id', bookingId).update({
          status: 'cancelled',
          cancelled_at: now,
          cancellation_reason: normalizedReason,
          updated_at: now,
        });

        return {
          id: freshBooking.id,
          bookingCode: freshBooking.booking_code,
          status: 'cancelled',
          cancelledAt: now.toISOString(),
          cancellationReason: normalizedReason,
        };
      });
    },
  };
}

export function createInMemoryAdminBookingsRepository(initialBookings = []) {
  const store = new Map(
    initialBookings.map((item) => [
      item.id,
      {
        ...item,
        showtime: { ...item.showtime },
        seats: (item.seats ?? []).map((seat) => ({ ...seat })),
      },
    ])
  );

  function toListView(record) {
    const seats = record.seats ?? [];
    return {
      id: record.id,
      bookingCode: record.bookingCode,
      status: record.status,
      totalAmount: record.totalAmount,
      seatCount: seats.length,
      seatCodes: seats.map((seat) => seat.seatCode),
      customerName: record.customerName,
      customerEmail: record.customerEmail,
      customerPhone: record.customerPhone,
      createdAt: toIso(record.createdAt),
      expiresAt: toIso(record.expiresAt),
      paidAt: toIso(record.paidAt),
      cancelledAt: toIso(record.cancelledAt),
      checkedInAt: toIso(record.checkedInAt),
      showtime: {
        ...record.showtime,
        startsAt: toIso(record.showtime.startsAt),
      },
    };
  }

  return {
    _store: store,

    async cinemaIdForBooking(bookingId) {
      return store.get(bookingId)?.showtime?.cinemaId ?? null;
    },

    async list(filters, { cinemaId } = {}) {
      const now = new Date();
      const effectiveCinemaId = cinemaId ?? filters.cinemaId;
      const fromMs = filters.dateFrom ? Date.parse(`${filters.dateFrom}T00:00:00+07:00`) : null;
      const toMs = filters.dateTo
        ? (() => {
            const next = new Date(`${filters.dateTo}T00:00:00+07:00`);
            next.setDate(next.getDate() + 1);
            return next.getTime();
          })()
        : null;
      const qLower = filters.q?.toLowerCase();

      const items = [...store.values()].filter((record) => {
        if (effectiveCinemaId && record.showtime.cinemaId !== effectiveCinemaId) return false;
        const effectiveStatus = resolveEffectiveBookingStatus(record.status, record.expiresAt, now);
        if (filters.status && effectiveStatus !== filters.status) return false;
        if (qLower) {
          const haystacks = [
            record.bookingCode,
            record.customerName,
            record.customerEmail,
            record.customerPhone,
            record.showtime.movieTitle,
          ];
          if (
            !haystacks.some((val) =>
              String(val ?? '')
                .toLowerCase()
                .includes(qLower)
            )
          ) {
            return false;
          }
        }
        const startsMs = Date.parse(record.showtime.startsAt);
        if (fromMs !== null && startsMs < fromMs) return false;
        if (toMs !== null && startsMs >= toMs) return false;
        return true;
      });

      const dir = filters.order === 'asc' ? 1 : -1;
      items.sort((a, b) => {
        let cmp = 0;
        if (filters.sort === 'totalAmount') {
          cmp = a.totalAmount - b.totalAmount;
        } else if (filters.sort === 'startsAt') {
          cmp = Date.parse(a.showtime.startsAt) - Date.parse(b.showtime.startsAt);
        } else if (filters.sort === 'status') {
          cmp = resolveEffectiveBookingStatus(a.status, a.expiresAt, now).localeCompare(
            resolveEffectiveBookingStatus(b.status, b.expiresAt, now)
          );
        } else {
          cmp = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        }
        return cmp !== 0 ? cmp * dir : b.id.localeCompare(a.id);
      });

      const total = items.length;
      const start = (filters.page - 1) * filters.pageSize;
      const paged = items.slice(start, start + filters.pageSize).map(toListView);

      return {
        items: paged,
        meta: {
          page: filters.page,
          pageSize: filters.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
        },
      };
    },

    async findById(bookingId) {
      const record = store.get(bookingId);
      if (!record) return null;
      return {
        ...toListView(record),
        cancellationReason: record.cancellationReason ?? null,
        checkedInBy: record.checkedInBy ?? null,
        seats: (record.seats ?? []).map(({ seatCode, seatType, unitPrice }) => ({
          seatCode,
          seatType,
          unitPrice,
        })),
      };
    },

    async cancel(bookingId, { reason, now = new Date() } = {}) {
      const record = store.get(bookingId);
      if (!record) {
        throw new HttpError(404, 'Không tìm thấy đơn đặt chỗ');
      }

      const eligibility = canAdminCancelBooking({
        status: record.status,
        expiresAt: record.expiresAt,
        showtimeStatus: record.showtime.status,
        startsAt: record.showtime.startsAt,
        checkedInAt: record.checkedInAt,
        now,
      });
      if (!eligibility.allowed) {
        throw new HttpError(409, eligibility.reason);
      }

      const normalizedReason = reason?.trim() || null;
      record.status = 'cancelled';
      record.cancelledAt = now.toISOString();
      record.cancellationReason = normalizedReason;
      record.seats = record.seats.map((seat) => ({ ...seat, isActive: false }));

      return {
        id: record.id,
        bookingCode: record.bookingCode,
        status: 'cancelled',
        cancelledAt: record.cancelledAt,
        cancellationReason: normalizedReason,
      };
    },
  };
}

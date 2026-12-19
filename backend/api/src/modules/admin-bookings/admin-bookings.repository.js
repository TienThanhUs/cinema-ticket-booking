const SORT_COLUMNS = Object.freeze({
  createdAt: 'b.created_at',
  startsAt: 's.starts_at',
  totalAmount: 'b.total_amount',
  status: 'b.status',
});

function toIso(value) {
  return value ? new Date(value).toISOString() : null;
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

function applyFilters(query, filters, { cinemaId } = {}) {
  const effectiveCinemaId = cinemaId ?? filters.cinemaId;
  if (effectiveCinemaId) {
    query.where('s.cinema_id', effectiveCinemaId);
  }
  if (filters.status) {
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
      const query = () => applyFilters(baseQuery(db), filters, { cinemaId });
      const [{ count }] = await query().countDistinct({ count: 'b.id' });
      const rows = await query()
        .select(...BOOKING_COLUMNS)
        .orderBy(SORT_COLUMNS[filters.sort] ?? SORT_COLUMNS.createdAt, filters.order)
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
  };
}

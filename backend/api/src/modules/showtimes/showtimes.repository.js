import { randomUUID } from 'node:crypto';
import { calculateTicketPricing } from '@cinema/shared';

const SORT_COLUMNS = Object.freeze({
  startsAt: 's.starts_at',
  movieTitle: 'm.title',
  cinemaName: 'c.name',
});

function toDto(row) {
  return {
    id: row.id,
    cinemaId: row.cinema_id,
    cinemaName: row.cinema_name,
    movieId: row.movie_id,
    movieTitle: row.movie_title,
    roomId: row.room_id,
    roomName: row.screen_name,
    format: row.format,
    startsAt: new Date(row.starts_at).toISOString(),
    status: row.status,
    seatCount: Number(row.seat_count ?? 0),
  };
}

function applyFilters(query, filters, { cinemaId, publicOnly = false, now } = {}) {
  query.whereNotNull('s.movie_id').whereNotNull('s.room_id');
  if (publicOnly) {
    query.where('s.status', 'on_sale').where('s.starts_at', '>=', now);
  } else if (filters.status) query.where('s.status', filters.status);
  if (cinemaId) query.where('s.cinema_id', cinemaId);
  else if (filters.cinemaId) query.where('s.cinema_id', filters.cinemaId);
  if (filters.movieId) query.where('s.movie_id', filters.movieId);
  if (filters.roomId) query.where('s.room_id', filters.roomId);
  if (filters.format) query.where('s.format', filters.format);
  if (filters.q) {
    const pattern = `%${filters.q}%`;
    query.where((builder) =>
      builder
        .whereILike('m.title', pattern)
        .orWhereILike('c.name', pattern)
        .orWhereILike('r.name', pattern)
    );
  }
  if (filters.dateFrom)
    query.where('s.starts_at', '>=', new Date(`${filters.dateFrom}T00:00:00+07:00`));
  if (filters.dateTo) {
    const nextDay = new Date(`${filters.dateTo}T00:00:00+07:00`);
    nextDay.setDate(nextDay.getDate() + 1);
    query.where('s.starts_at', '<', nextDay);
  }
  return query;
}

function baseQuery(db) {
  return db('showtimes as s')
    .leftJoin('movies as m', 'm.id', 's.movie_id')
    .leftJoin('cinemas as c', 'c.id', 's.cinema_id')
    .leftJoin('rooms as r', 'r.id', 's.room_id');
}

const columns = [
  's.id',
  's.cinema_id',
  'c.name as cinema_name',
  's.movie_id',
  's.movie_title',
  's.room_id',
  'r.name as screen_name',
  's.format',
  's.starts_at',
  's.status',
];

async function snapshotSeats(trx, { showtimeId, roomId, cinemaId, format, pricingRules }) {
  const seats = await trx('room_seats')
    .where({ room_id: roomId })
    .orderBy([{ column: 'row_label' }, { column: 'col_number' }]);
  const priced = calculateTicketPricing({
    cinemaId,
    format,
    pricingRules: pricingRules.map((rule) => ({
      cinemaId,
      format: rule.format,
      seatType: rule.seat_type,
      unitPrice: rule.unit_price,
    })),
    seats: seats.map((seat) => ({ seatCode: seat.seat_code, seatType: seat.seat_type })),
  });
  const priceByCode = new Map(priced.lineItems.map((item) => [item.seatCode, item.unitPrice]));
  if (seats.length === 0) throw new Error('Phòng chiếu chưa có sơ đồ ghế');
  await trx('showtime_seats').insert(
    seats.map((seat) => ({
      id: randomUUID(),
      showtime_id: showtimeId,
      seat_code: seat.seat_code,
      row_label: seat.row_label,
      col_number: seat.col_number,
      seat_type: seat.seat_type,
      couple_group: seat.couple_group,
      price: priceByCode.get(seat.seat_code),
      is_blocked: seat.is_blocked,
    }))
  );
}

export function createShowtimesRepository(db) {
  return {
    async list(filters, { cinemaId, publicOnly = false } = {}) {
      const query = () =>
        applyFilters(baseQuery(db), filters, { cinemaId, publicOnly, now: db.fn.now() });
      const [{ count }] = await query().countDistinct({ count: 's.id' });
      const rows = await query()
        .select(
          ...columns,
          db('showtime_seats as ss')
            .whereColumn('ss.showtime_id', 's.id')
            .count('*')
            .as('seat_count')
        )
        .orderBy(SORT_COLUMNS[filters.sort] ?? SORT_COLUMNS.startsAt, filters.order)
        .orderBy('s.id')
        .limit(filters.pageSize)
        .offset((filters.page - 1) * filters.pageSize);
      const total = Number(count);
      return {
        items: rows.map(toDto),
        meta: {
          page: filters.page,
          pageSize: filters.pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
        },
      };
    },

    async findById(id) {
      const row = await baseQuery(db)
        .where('s.id', id)
        .whereNotNull('s.movie_id')
        .whereNotNull('s.room_id')
        .select(
          ...columns,
          db('showtime_seats as ss')
            .whereColumn('ss.showtime_id', 's.id')
            .count('*')
            .as('seat_count')
        )
        .first();
      return row ? toDto(row) : null;
    },

    async cinemaIdForShowtime(id) {
      const row = await db('showtimes').where({ id }).first('cinema_id');
      return row?.cinema_id ?? null;
    },

    async findSchedulingContext({ movieId, roomId, cinemaId }, executor = db) {
      const [movie, room, rules] = await Promise.all([
        executor('movies')
          .where({ id: movieId })
          .first('id', 'title', 'duration_minutes', 'status'),
        executor('rooms as r')
          .join('cinemas as c', 'c.id', 'r.cinema_id')
          .where('r.id', roomId)
          .select(
            'r.id',
            'r.name',
            'r.status as room_status',
            'r.cinema_id',
            'c.name as cinema_name',
            'c.status as cinema_status'
          )
          .first(),
        executor('pricing_rules')
          .where({ cinema_id: cinemaId })
          .select('format', 'seat_type', 'unit_price'),
      ]);
      const seats = await executor('room_seats')
        .where({ room_id: roomId })
        .select('seat_code', 'row_label', 'col_number', 'seat_type', 'couple_group', 'is_blocked');
      return { movie, room, rules, seats };
    },

    async hasBookings(id, executor = db) {
      const [{ count }] = await executor('bookings').where({ showtime_id: id }).count('* as count');
      return Number(count) > 0;
    },

    async hasActiveHolds(id, executor = db) {
      const [{ count }] = await executor('seat_holds')
        .where({ showtime_id: id })
        .whereIn('status', ['active', 'payment'])
        .where('expires_at', '>', executor.fn.now())
        .count('* as count');
      return Number(count) > 0;
    },

    async create(input) {
      const id = randomUUID();
      await db.transaction(async (trx) => {
        await trx('showtimes').insert({
          id,
          movie_id: input.movieId,
          room_id: input.roomId,
          cinema_id: input.cinemaId,
          format: input.format,
          movie_title: input.movieTitle,
          cinema_name: input.cinemaName,
          screen_name: input.roomName,
          starts_at: input.startsAt,
          status: input.status,
        });

        await snapshotSeats(trx, { ...input, showtimeId: id });
      });
      return this.findById(id);
    },

    async update(id, input) {
      const updatedId = await db.transaction(async (trx) => {
        const [updated] = await trx('showtimes')
          .where({ id })
          .update({
            movie_id: input.movieId,
            room_id: input.roomId,
            cinema_id: input.cinemaId,
            format: input.format,
            movie_title: input.movieTitle,
            cinema_name: input.cinemaName,
            screen_name: input.roomName,
            starts_at: input.startsAt,
            status: input.status,
            updated_at: trx.fn.now(),
          })
          .returning('id');
        if (!updated) return null;
        await trx('showtime_seats').where({ showtime_id: id }).del();
        await snapshotSeats(trx, { ...input, showtimeId: id });
        return id;
      });
      return updatedId ? this.findById(updatedId) : null;
    },

    async updateStatus(id, status) {
      const [updated] = await db('showtimes')
        .where({ id })
        .update({ status, updated_at: db.fn.now() })
        .returning('id');
      return updated ? this.findById(id) : null;
    },
  };
}

import { randomUUID } from 'node:crypto';

const SORT_COLUMNS = Object.freeze({
  name: 'r.name',
  screenType: 'r.screen_type',
  createdAt: 'r.created_at',
});

function toRoomDto(row, seats) {
  const room = {
    id: row.id,
    cinemaId: row.cinema_id,
    cinemaName: row.cinema_name,
    name: row.name,
    screenType: row.screen_type,
    status: row.status,
    seatCount: Number(row.seat_count ?? seats?.length ?? 0),
  };
  if (seats) {
    room.seats = seats.map((seat) => ({
      id: seat.id,
      seatCode: seat.seat_code,
      rowLabel: seat.row_label,
      colNumber: seat.col_number,
      seatType: seat.seat_type,
      coupleGroup: seat.couple_group,
      isBlocked: seat.is_blocked,
    }));
  }
  return room;
}

function roomSeatsQuery(db, roomId) {
  return db('room_seats')
    .where('room_id', roomId)
    .select('id', 'seat_code', 'row_label', 'col_number', 'seat_type', 'couple_group', 'is_blocked')
    .orderBy([
      { column: 'row_label', order: 'asc' },
      { column: 'col_number', order: 'asc' },
    ]);
}

function roomValues(input) {
  return {
    cinema_id: input.cinemaId,
    name: input.name,
    screen_type: input.screenType,
    status: input.status,
  };
}

function seatRows(roomId, seats) {
  return seats.map((seat) => ({
    id: randomUUID(),
    room_id: roomId,
    seat_code: seat.seatCode,
    row_label: seat.rowLabel,
    col_number: seat.colNumber,
    seat_type: seat.seatType,
    couple_group: seat.coupleGroup,
    is_blocked: seat.isBlocked,
  }));
}

export function createRoomsRepository(db) {
  function applyFilters(query, { q, cinemaId, status }) {
    if (cinemaId) query.where('r.cinema_id', cinemaId);
    if (status) query.where('r.status', status);
    if (q)
      query.where((builder) =>
        builder.whereILike('r.name', `%${q}%`).orWhereILike('c.name', `%${q}%`)
      );
    return query;
  }

  return {
    async list({ page, pageSize, q, cinemaId, status, sort, order }, options = {}) {
      const scopedCinemaId = options.cinemaId ?? cinemaId;
      const base = () =>
        applyFilters(db('rooms as r').join('cinemas as c', 'c.id', 'r.cinema_id'), {
          q,
          cinemaId: scopedCinemaId,
          status,
        });
      const [{ count }] = await base().countDistinct({ count: 'r.id' });
      const rows = await base()
        .select(
          'r.id',
          'r.cinema_id',
          'c.name as cinema_name',
          'r.name',
          'r.screen_type',
          'r.status',
          db('room_seats as rs').whereColumn('rs.room_id', 'r.id').count('*').as('seat_count')
        )
        .orderBy(SORT_COLUMNS[sort] ?? 'r.name', order)
        .orderBy('r.id')
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: rows.map((row) => toRoomDto(row)),
        meta: {
          page,
          pageSize,
          total: Number(count),
          totalPages: Math.max(1, Math.ceil(Number(count) / pageSize)),
        },
      };
    },

    async findById(id, executor = db) {
      const row = await executor('rooms as r')
        .join('cinemas as c', 'c.id', 'r.cinema_id')
        .where('r.id', id)
        .select(
          'r.id',
          'r.cinema_id',
          'c.name as cinema_name',
          'r.name',
          'r.screen_type',
          'r.status'
        )
        .first();
      if (!row) return null;
      const seats = await roomSeatsQuery(executor, id);
      return toRoomDto(row, seats);
    },

    async cinemaIsActive(cinemaId, executor = db) {
      const cinema = await executor('cinemas')
        .where({ id: cinemaId, status: 'active' })
        .first('id');
      return Boolean(cinema);
    },

    async create(input) {
      return db.transaction(async (trx) => {
        const id = randomUUID();
        await trx('rooms').insert({ id, ...roomValues(input) });
        await trx('room_seats').insert(seatRows(id, input.seats));
        return this.findById(id, trx);
      });
    },

    async update(id, input) {
      return db.transaction(async (trx) => {
        const [updated] = await trx('rooms')
          .where({ id })
          .update({ ...roomValues(input), updated_at: trx.fn.now() })
          .returning('id');
        if (!updated) return null;
        await trx('room_seats').where({ room_id: id }).del();
        await trx('room_seats').insert(seatRows(id, input.seats));
        return this.findById(id, trx);
      });
    },

    async archive(id) {
      const [row] = await db('rooms')
        .where({ id })
        .where('status', 'active')
        .update({ status: 'inactive', updated_at: db.fn.now() })
        .returning('id');
      return Boolean(row);
    },
  };
}

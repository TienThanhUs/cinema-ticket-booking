import { randomUUID } from 'node:crypto';
import { seedCatalogIds } from './02_catalog.js';

export const SHOWTIME_IDS = {
  evening: '11111111-1111-4111-8111-111111111101',
  late: '11111111-1111-4111-8111-111111111102',
};

async function buildSeatsForShowtime(knex, showtime) {
  const [seats, prices] = await Promise.all([
    knex('room_seats')
      .where('room_id', showtime.room_id)
      .orderBy([{ column: 'row_label' }, { column: 'col_number' }]),
    knex('pricing_rules')
      .where('cinema_id', showtime.cinema_id)
      .where('format', showtime.format)
      .select('seat_type', 'unit_price'),
  ]);
  const priceBySeatType = new Map(prices.map((row) => [row.seat_type, row.unit_price]));

  return seats.map((seat) => {
    const price = priceBySeatType.get(seat.seat_type);
    if (!Number.isInteger(price)) {
      throw new Error(`Missing ${showtime.format} pricing for seat type ${seat.seat_type}`);
    }
    return {
      id: randomUUID(),
      showtime_id: showtime.id,
      seat_code: seat.seat_code,
      row_label: seat.row_label,
      col_number: seat.col_number,
      seat_type: seat.seat_type,
      couple_group: seat.couple_group,
      price,
      is_blocked: seat.is_blocked,
    };
  });
}

export async function seed(knex) {
  const showtimes = [
    {
      id: SHOWTIME_IDS.evening,
      movie_id: seedCatalogIds.movies.daoPhoPiano,
      room_id: seedCatalogIds.rooms.imax01,
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: 'imax',
      movie_title: 'Đào, Phở và Piano (IMAX)',
      cinema_name: 'CGV Vincom Đồng Khởi',
      screen_name: 'Phòng IMAX 01',
      starts_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'on_sale',
    },
    {
      id: SHOWTIME_IDS.late,
      movie_id: seedCatalogIds.movies.mai,
      room_id: seedCatalogIds.rooms.room03,
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '2d',
      movie_title: 'Mai (2D Phụ đề)',
      cinema_name: 'CGV Sư Vạn Hạnh',
      screen_name: 'Phòng 03',
      starts_at: new Date(Date.now() + 48 * 60 * 60 * 1000),
      status: 'on_sale',
    },
  ];

  for (const showtime of showtimes) {
    const existing = await knex('showtimes').where('id', showtime.id).first('id', 'status');
    if (existing) {
      // Preserve the existing schedule and seat snapshots; attach only the new catalog links.
      await knex('showtimes')
        .where('id', showtime.id)
        .update({
          movie_id: showtime.movie_id,
          room_id: showtime.room_id,
          format: showtime.format,
          movie_title: showtime.movie_title,
          cinema_name: showtime.cinema_name,
          screen_name: showtime.screen_name,
          ...(existing.status === 'scheduled' ? { status: showtime.status } : {}),
          updated_at: knex.fn.now(),
        });
    } else {
      await knex('showtimes').insert({
        ...showtime,
        starts_at: new Date(
          Date.now() + (showtime.id === SHOWTIME_IDS.evening ? 24 : 48) * 60 * 60 * 1000
        ),
      });
    }

    const [{ count }] = await knex('showtime_seats').where('showtime_id', showtime.id).count('*');
    if (Number(count) === 0) {
      await knex('showtime_seats').insert(await buildSeatsForShowtime(knex, showtime));
    }
  }
}

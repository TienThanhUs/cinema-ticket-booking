import { randomUUID } from 'node:crypto';
import { seedCatalogIds } from './02_catalog.js';

export const SHOWTIME_IDS = {
  evening: '11111111-1111-4111-8111-111111111101',
  late: '11111111-1111-4111-8111-111111111102',
  todayDune: '11111111-1111-4111-8111-111111111103',
  todayLatMat: '11111111-1111-4111-8111-111111111104',
  tomorrowMai: '11111111-1111-4111-8111-111111111105',
  tomorrowDune: '11111111-1111-4111-8111-111111111106',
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
  const now = new Date();
  const hoursFromNow = (hours) => new Date(now.getTime() + hours * 60 * 60 * 1000);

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
      starts_at: hoursFromNow(2),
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
      starts_at: hoursFromNow(4),
      status: 'on_sale',
    },
    {
      id: SHOWTIME_IDS.todayDune,
      movie_id: seedCatalogIds.movies.dune2,
      room_id: seedCatalogIds.rooms.imax01,
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: 'imax',
      movie_title: 'Dune: Hành Tinh Cát - Phần Hai (IMAX)',
      cinema_name: 'CGV Vincom Đồng Khởi',
      screen_name: 'Phòng IMAX 01',
      starts_at: hoursFromNow(6),
      status: 'on_sale',
    },
    {
      id: SHOWTIME_IDS.todayLatMat,
      movie_id: seedCatalogIds.movies.latMat7,
      room_id: seedCatalogIds.rooms.room03,
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '2d',
      movie_title: 'Lật Mặt 7: Một Điều Ước (2D)',
      cinema_name: 'CGV Sư Vạn Hạnh',
      screen_name: 'Phòng 03',
      starts_at: hoursFromNow(24),
      status: 'on_sale',
    },
    {
      id: SHOWTIME_IDS.tomorrowMai,
      movie_id: seedCatalogIds.movies.mai,
      room_id: seedCatalogIds.rooms.room03,
      cinema_id: seedCatalogIds.cinemas.suVanHanh,
      format: '3d',
      movie_title: 'Mai (3D)',
      cinema_name: 'CGV Sư Vạn Hạnh',
      screen_name: 'Phòng 03',
      starts_at: hoursFromNow(28),
      status: 'on_sale',
    },
    {
      id: SHOWTIME_IDS.tomorrowDune,
      movie_id: seedCatalogIds.movies.dune2,
      room_id: seedCatalogIds.rooms.imax01,
      cinema_id: seedCatalogIds.cinemas.dongKhoi,
      format: 'imax',
      movie_title: 'Dune: Hành Tinh Cát - Phần Hai (IMAX)',
      cinema_name: 'CGV Vincom Đồng Khởi',
      screen_name: 'Phòng IMAX 01',
      starts_at: hoursFromNow(48),
      status: 'on_sale',
    },
  ];

  for (const showtime of showtimes) {
    const existing = await knex('showtimes')
      .where('id', showtime.id)
      .first('id', 'status', 'starts_at');
    if (existing) {
      const isPast = new Date(existing.starts_at) <= now;
      await knex('showtimes')
        .where('id', showtime.id)
        .update({
          movie_id: showtime.movie_id,
          room_id: showtime.room_id,
          format: showtime.format,
          movie_title: showtime.movie_title,
          cinema_name: showtime.cinema_name,
          screen_name: showtime.screen_name,
          ...(isPast ? { starts_at: showtime.starts_at, status: 'on_sale' } : {}),
        });
      continue;
    }

    await knex('showtimes').insert(showtime);
    const seats = await buildSeatsForShowtime(knex, showtime);
    await knex('showtime_seats').insert(seats);
  }
}

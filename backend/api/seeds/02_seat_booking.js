import { randomUUID } from 'node:crypto';

const SHOWTIME_IDS = {
  evening: '11111111-1111-4111-8111-111111111101',
  late: '11111111-1111-4111-8111-111111111102',
};

function buildSeatsForShowtime(showtimeId) {
  const seats = [];
  const rows = [
    { label: 'A', cols: 10, type: 'standard', price: 75000 },
    { label: 'B', cols: 10, type: 'standard', price: 75000 },
    { label: 'C', cols: 10, type: 'standard', price: 75000 },
    { label: 'D', cols: 10, type: 'standard', price: 75000 },
    { label: 'E', cols: 10, type: 'vip', price: 95000 },
    { label: 'F', cols: 10, type: 'vip', price: 95000 },
    { label: 'G', cols: 10, type: 'vip', price: 95000 },
    { label: 'H', cols: 8, type: 'couple', price: 110000 },
  ];

  for (const row of rows) {
    for (let col = 1; col <= row.cols; col += 1) {
      const pairIndex = Math.ceil(col / 2);
      const coupleGroup =
        row.type === 'couple'
          ? `${row.label}${pairIndex * 2 - 1}-${row.label}${pairIndex * 2}`
          : null;
      seats.push({
        id: randomUUID(),
        showtime_id: showtimeId,
        seat_code: `${row.label}${col}`,
        row_label: row.label,
        col_number: col,
        seat_type: row.type,
        couple_group: coupleGroup,
        price: row.price,
        is_blocked: false,
      });
    }
  }
  return seats;
}

export async function seed(knex) {
  const existing = await knex('showtimes').whereIn('id', Object.values(SHOWTIME_IDS)).select('id');
  const existingIds = new Set(existing.map((r) => r.id));

  const showtimes = [
    {
      id: SHOWTIME_IDS.evening,
      movie_title: 'Đào, Phở và Piano (IMAX)',
      cinema_name: 'CGV Vincom Đồng Khởi',
      screen_name: 'Phòng IMAX 01',
      starts_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      status: 'scheduled',
    },
    {
      id: SHOWTIME_IDS.late,
      movie_title: 'Mai (2D Phụ đề)',
      cinema_name: 'CGV Sư Vạn Hạnh',
      screen_name: 'Phòng 03',
      starts_at: new Date(Date.now() + 48 * 60 * 60 * 1000),
      status: 'scheduled',
    },
  ].filter((s) => !existingIds.has(s.id));

  if (showtimes.length > 0) {
    await knex('showtimes').insert(showtimes);
    for (const s of showtimes) {
      await knex('showtime_seats').insert(buildSeatsForShowtime(s.id));
    }
  }
}

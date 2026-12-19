import { db as defaultDb } from '../../db/knex.js';

const SAMPLE_RECORDS = [
  {
    date: '2026-12-05',
    cinemaId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    cinemaName: 'Cinema VN Quận 1',
    movieId: '11111111-1111-4111-8111-111111111101',
    movieTitle: 'ĐỊA ĐẠO: MẶT TRỜI TRONG BÓNG TỐI',
    revenue: 18500000,
    ticketsSold: 185,
    bookingsCount: 74,
    totalSeats: 240,
  },
  {
    date: '2026-12-06',
    cinemaId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    cinemaName: 'Cinema VN Quận 1',
    movieId: '11111111-1111-4111-8111-111111111102',
    movieTitle: 'MAI: HỒI ỨC',
    revenue: 22400000,
    ticketsSold: 210,
    bookingsCount: 88,
    totalSeats: 240,
  },
  {
    date: '2026-12-07',
    cinemaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    cinemaName: 'Cinema VN Thủ Đức',
    movieId: '11111111-1111-4111-8111-111111111101',
    movieTitle: 'ĐỊA ĐẠO: MẶT TRỜI TRONG BÓNG TỐI',
    revenue: 15200000,
    ticketsSold: 160,
    bookingsCount: 65,
    totalSeats: 220,
  },
  {
    date: '2026-12-08',
    cinemaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    cinemaName: 'Cinema VN Thủ Đức',
    movieId: '11111111-1111-4111-8111-111111111103',
    movieTitle: 'DUNE: MESSIAH',
    revenue: 26800000,
    ticketsSold: 224,
    bookingsCount: 95,
    totalSeats: 260,
  },
  {
    date: '2026-12-09',
    cinemaId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    cinemaName: 'Cinema VN Quận 1',
    movieId: '11111111-1111-4111-8111-111111111103',
    movieTitle: 'DUNE: MESSIAH',
    revenue: 31200000,
    ticketsSold: 260,
    bookingsCount: 112,
    totalSeats: 300,
  },
  {
    date: '2026-12-10',
    cinemaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    cinemaName: 'Cinema VN Thủ Đức',
    movieId: '11111111-1111-4111-8111-111111111102',
    movieTitle: 'MAI: HỒI ỨC',
    revenue: 19600000,
    ticketsSold: 196,
    bookingsCount: 80,
    totalSeats: 240,
  },
];

function getPeriodKey(dateStr, groupBy) {
  if (groupBy === 'month') {
    return dateStr.slice(0, 7);
  }
  if (groupBy === 'week') {
    const d = new Date(`${dateStr}T00:00:00Z`);
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() - day + 1);
    return d.toISOString().slice(0, 10);
  }
  return dateStr;
}

function aggregateRecords(records, { from, to, groupBy = 'day', cinemaId, movieId }) {
  const filtered = records.filter((r) => {
    if (from && r.date < from) return false;
    if (to && r.date > to) return false;
    if (cinemaId && r.cinemaId !== cinemaId) return false;
    if (movieId && r.movieId !== movieId) return false;
    return true;
  });

  let totalRevenue = 0;
  let totalTicketsSold = 0;
  let totalBookings = 0;
  let totalSeats = 0;

  const seriesMap = new Map();
  const movieMap = new Map();
  const cinemaMap = new Map();

  for (const r of filtered) {
    totalRevenue += r.revenue;
    totalTicketsSold += r.ticketsSold;
    totalBookings += r.bookingsCount;
    totalSeats += r.totalSeats;

    const period = getPeriodKey(r.date, groupBy);
    const prevSeries = seriesMap.get(period) || {
      period,
      revenue: 0,
      ticketsSold: 0,
      bookingsCount: 0,
    };
    prevSeries.revenue += r.revenue;
    prevSeries.ticketsSold += r.ticketsSold;
    prevSeries.bookingsCount += r.bookingsCount;
    seriesMap.set(period, prevSeries);

    const prevMovie = movieMap.get(r.movieId) || {
      movieId: r.movieId,
      movieTitle: r.movieTitle,
      revenue: 0,
      ticketsSold: 0,
      totalSeats: 0,
    };
    prevMovie.revenue += r.revenue;
    prevMovie.ticketsSold += r.ticketsSold;
    prevMovie.totalSeats += r.totalSeats;
    movieMap.set(r.movieId, prevMovie);

    const prevCinema = cinemaMap.get(r.cinemaId) || {
      cinemaId: r.cinemaId,
      cinemaName: r.cinemaName,
      revenue: 0,
      ticketsSold: 0,
      totalSeats: 0,
      showtimesCount: 0,
    };
    prevCinema.revenue += r.revenue;
    prevCinema.ticketsSold += r.ticketsSold;
    prevCinema.totalSeats += r.totalSeats;
    prevCinema.showtimesCount += 1;
    cinemaMap.set(r.cinemaId, prevCinema);
  }

  const averageOccupancyRate =
    totalSeats > 0 ? Number(((totalTicketsSold / totalSeats) * 100).toFixed(1)) : 0;

  const series = Array.from(seriesMap.values()).sort((a, b) => a.period.localeCompare(b.period));
  const byMovie = Array.from(movieMap.values())
    .map((m) => ({
      movieId: m.movieId,
      movieTitle: m.movieTitle,
      revenue: m.revenue,
      ticketsSold: m.ticketsSold,
      occupancyRate:
        m.totalSeats > 0 ? Number(((m.ticketsSold / m.totalSeats) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const byCinema = Array.from(cinemaMap.values())
    .map((c) => ({
      cinemaId: c.cinemaId,
      cinemaName: c.cinemaName,
      revenue: c.revenue,
      ticketsSold: c.ticketsSold,
      totalSeats: c.totalSeats,
      showtimesCount: c.showtimesCount,
      occupancyRate:
        c.totalSeats > 0 ? Number(((c.ticketsSold / c.totalSeats) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    overview: {
      totalRevenue,
      totalTicketsSold,
      totalBookings,
      averageOccupancyRate,
      activeShowtimes: filtered.length,
    },
    series,
    byMovie,
    byCinema,
  };
}

export function createInMemoryReportsRepository({ records = SAMPLE_RECORDS } = {}) {
  return {
    async getAggregatedReport(filters) {
      return {
        ...aggregateRecords(records, filters),
        source: 'sample',
      };
    },
  };
}

export function createReportsRepository(db = defaultDb) {
  const fallback = createInMemoryReportsRepository();

  return {
    async getAggregatedReport(filters) {
      // Checks whether Part 4 booking/showtime tables are migrated yet.
      // Once Part 4 pushes migrations (bookings, booking_seats, showtimes, movies, cinemas, rooms),
      // this queries live PostgreSQL data automatically; otherwise falls back cleanly to sample contract data.
      try {
        const hasBookings = await db.schema.hasTable('bookings');
        const hasShowtimes = await db.schema.hasTable('showtimes');
        if (!hasBookings || !hasShowtimes) {
          return fallback.getAggregatedReport(filters);
        }

        const query = db('bookings as b')
          .join('showtimes as s', 'b.showtime_id', 's.id')
          .join('movies as m', 's.movie_id', 'm.id')
          .join('rooms as r', 's.room_id', 'r.id')
          .join('cinemas as c', 'r.cinema_id', 'c.id')
          .where('b.status', 'paid');

        if (filters.from) query.where('s.starts_at', '>=', `${filters.from}T00:00:00+07:00`);
        if (filters.to) query.where('s.starts_at', '<=', `${filters.to}T23:59:59+07:00`);
        if (filters.cinemaId) query.where('c.id', filters.cinemaId);
        if (filters.movieId) query.where('m.id', filters.movieId);

        const rows = await query
          .select(
            db.raw("TO_CHAR(s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') as date"),
            'c.id as cinemaId',
            'c.name as cinemaName',
            'm.id as movieId',
            'm.title as movieTitle',
            db.raw('COALESCE(SUM(b.total_amount), 0)::int as revenue'),
            db.raw(
              'COALESCE(SUM((SELECT COUNT(*) FROM booking_seats bs WHERE bs.booking_id = b.id AND bs.is_active = true)), 0)::int as "ticketsSold"'
            ),
            db.raw('COUNT(b.id)::int as "bookingsCount"'),
            db.raw(
              'COALESCE((SELECT COUNT(*) FROM room_seats rs WHERE rs.room_id = r.id AND rs.is_blocked = false), 0)::int as "totalSeats"'
            )
          )
          .groupBy('date', 'c.id', 'c.name', 'm.id', 'm.title', 'r.id');

        return {
          ...aggregateRecords(rows, filters),
          source: 'database',
        };
      } catch {
        return fallback.getAggregatedReport(filters);
      }
    },
  };
}

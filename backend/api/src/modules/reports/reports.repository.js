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
      try {
        const [hasBookings, hasShowtimes, hasCinemas, hasMovies, hasRooms] = await Promise.all([
          db.schema.hasTable('bookings'),
          db.schema.hasTable('showtimes'),
          db.schema.hasTable('cinemas'),
          db.schema.hasTable('movies'),
          db.schema.hasTable('rooms'),
        ]);
        if (!hasBookings || !hasShowtimes || !hasCinemas || !hasMovies || !hasRooms) {
          return fallback.getAggregatedReport(filters);
        }

        const seatCountsSub = db('showtime_seats')
          .select('showtime_id')
          .count({ total_seats: '*' })
          .where('is_blocked', false)
          .groupBy('showtime_id')
          .as('sc');

        const bookingSeatCountsSub = db('booking_seats')
          .select('booking_id')
          .count({ seat_count: '*' })
          .where('is_active', true)
          .groupBy('booking_id')
          .as('bsc');

        const paidBookingsSub = db('bookings as b')
          .leftJoin(bookingSeatCountsSub, 'bsc.booking_id', 'b.id')
          .where('b.status', 'paid')
          .select(
            'b.showtime_id',
            db.raw('COALESCE(SUM(b.total_amount), 0)::int as revenue'),
            db.raw('COALESCE(SUM(bsc.seat_count), 0)::int as tickets_sold'),
            db.raw('COUNT(b.id)::int as bookings_count')
          )
          .groupBy('b.showtime_id')
          .as('pb');

        const query = db('showtimes as s')
          .leftJoin('movies as m', 's.movie_id', 'm.id')
          .leftJoin('rooms as r', 's.room_id', 'r.id')
          .leftJoin('cinemas as c', 'r.cinema_id', 'c.id')
          .leftJoin(seatCountsSub, 'sc.showtime_id', 's.id')
          .leftJoin(paidBookingsSub, 'pb.showtime_id', 's.id')
          .whereNot('s.status', 'cancelled');

        if (filters.from) query.where('s.starts_at', '>=', `${filters.from}T00:00:00+07:00`);
        if (filters.to) query.where('s.starts_at', '<=', `${filters.to}T23:59:59+07:00`);
        if (filters.cinemaId) query.where('c.id', filters.cinemaId);
        if (filters.movieId) query.where('m.id', filters.movieId);

        const rows = await query.select(
          db.raw("TO_CHAR(s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') as date"),
          db.raw('COALESCE(c.id::text, s.cinema_name) as "cinemaId"'),
          db.raw('COALESCE(c.name, s.cinema_name) as "cinemaName"'),
          db.raw('COALESCE(m.id::text, s.movie_title) as "movieId"'),
          db.raw('COALESCE(m.title, s.movie_title) as "movieTitle"'),
          db.raw('COALESCE(pb.revenue, 0)::int as revenue'),
          db.raw('COALESCE(pb.tickets_sold, 0)::int as "ticketsSold"'),
          db.raw('COALESCE(pb.bookings_count, 0)::int as "bookingsCount"'),
          db.raw('COALESCE(sc.total_seats, 0)::int as "totalSeats"')
        );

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

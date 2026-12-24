import { db as defaultDb } from '../../db/knex.js';

export function createAssistantRepository(db = defaultDb) {
  return {
    async listUpcomingShowtimes({ limit = 30 } = {}) {
      const now = new Date();
      const rows = await db('showtimes as s')
        .leftJoin('movies as m', 's.movie_id', 'm.id')
        .leftJoin('cinemas as c', 's.cinema_id', 'c.id')
        .leftJoin('pricing_rules as p', function joinPricing() {
          this.on('p.cinema_id', '=', 's.cinema_id').andOn('p.format', '=', 's.format');
        })
        .where('s.status', 'on_sale')
        .where('s.starts_at', '>=', now)
        .groupBy(
          's.id',
          's.movie_title',
          's.cinema_name',
          's.screen_name',
          's.format',
          's.starts_at',
          'm.synopsis',
          'm.age_rating',
          'c.city',
          'c.address'
        )
        .orderBy('s.starts_at', 'asc')
        .limit(limit)
        .select(
          's.id',
          's.movie_title as movieTitle',
          's.cinema_name as cinemaName',
          's.screen_name as screenName',
          's.format',
          's.starts_at as startsAt',
          'm.synopsis',
          'm.age_rating as ageRating',
          'c.city',
          'c.address',
          db.raw('MIN(p.unit_price)::int as "minPrice"')
        );

      return rows.map((row) => ({
        id: row.id,
        movieTitle: row.movieTitle,
        cinemaName: row.cinemaName,
        screenName: row.screenName,
        format: row.format ?? '2d',
        startsAt: new Date(row.startsAt).toISOString(),
        synopsis: row.synopsis ?? '',
        ageRating: row.ageRating ?? 'P',
        city: row.city ?? '',
        address: row.address ?? '',
        minPrice: Number.isInteger(row.minPrice) ? row.minPrice : null,
      }));
    },
  };
}

import { randomUUID } from 'node:crypto';

const SORT_COLUMN_MAP = Object.freeze({
  title: 'm.title',
  releaseDate: 'm.release_date',
  createdAt: 'm.created_at',
});

function formatReleaseDate(value) {
  if (!value) return null;
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

function toMovieDto(row, genres = []) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    synopsis: row.synopsis,
    posterUrl: row.poster_url,
    durationMinutes: row.duration_minutes,
    ageRating: row.age_rating,
    releaseDate: formatReleaseDate(row.release_date),
    language: row.language,
    status: row.status,
    genres,
  };
}

async function genresByMovieIds(db, movieIds) {
  if (movieIds.length === 0) return new Map();
  const rows = await db('movie_genres as mg')
    .join('genres as g', 'g.id', 'mg.genre_id')
    .whereIn('mg.movie_id', movieIds)
    .select('mg.movie_id', 'g.id', 'g.name', 'g.slug')
    .orderBy('g.name');
  const result = new Map();
  for (const row of rows) {
    if (!result.has(row.movie_id)) result.set(row.movie_id, []);
    result.get(row.movie_id).push({ id: row.id, name: row.name, slug: row.slug });
  }
  return result;
}

const movieColumns = [
  'm.id',
  'm.title',
  'm.slug',
  'm.synopsis',
  'm.poster_url',
  'm.duration_minutes',
  'm.age_rating',
  'm.release_date',
  'm.language',
  'm.status',
];

export function createMoviesRepository(db) {
  function applyFilters(query, { q, genreId, status, nowShowing }, publicOnly) {
    if (publicOnly) query.where('m.status', 'published');
    else if (status) query.where('m.status', status);
    if (nowShowing) {
      const availableShowtimes = db('showtimes as available_showtimes')
        .select(db.raw('1'))
        .whereColumn('available_showtimes.movie_id', 'm.id')
        .where('available_showtimes.status', 'on_sale')
        .where('available_showtimes.starts_at', '>=', db.fn.now());
      if (nowShowing === 'true') query.whereExists(availableShowtimes);
      else query.whereNotExists(availableShowtimes);
    }
    if (q) {
      const pattern = `%${q}%`;
      query.where((builder) =>
        builder.whereILike('m.title', pattern).orWhereILike('m.synopsis', pattern)
      );
    }
    if (genreId) {
      query.whereExists(
        db('movie_genres as filter_mg')
          .select(db.raw('1'))
          .whereColumn('filter_mg.movie_id', 'm.id')
          .where('filter_mg.genre_id', genreId)
      );
    }
    return query;
  }

  async function hydrateMovies(rows) {
    const genres = await genresByMovieIds(
      db,
      rows.map((row) => row.id)
    );
    return rows.map((row) => toMovieDto(row, genres.get(row.id) ?? []));
  }

  return {
    async listGenres({ page, pageSize, q }) {
      const base = () =>
        db('genres').modify((query) => {
          if (q) query.whereILike('name', `%${q}%`);
        });
      const [{ count }] = await base().count('* as count');
      const rows = await base()
        .select('id', 'name', 'slug')
        .orderBy('name', 'asc')
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: rows,
        meta: {
          page,
          pageSize,
          total: Number(count),
          totalPages: Math.max(1, Math.ceil(Number(count) / pageSize)),
        },
      };
    },

    async list(
      { page, pageSize, q, genreId, status, nowShowing, sort, order },
      { publicOnly = false } = {}
    ) {
      const base = () =>
        applyFilters(db('movies as m'), { q, genreId, status, nowShowing }, publicOnly);
      const [{ count }] = await base().countDistinct({ count: 'm.id' });
      const rows = await base()
        .select(movieColumns)
        .orderBy(SORT_COLUMN_MAP[sort] ?? SORT_COLUMN_MAP.title, order)
        .orderBy('m.id')
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: await hydrateMovies(rows),
        meta: {
          page,
          pageSize,
          total: Number(count),
          totalPages: Math.max(1, Math.ceil(Number(count) / pageSize)),
        },
      };
    },

    async findById(id) {
      const row = await db('movies as m').select(movieColumns).where('m.id', id).first();
      return row ? (await hydrateMovies([row]))[0] : null;
    },

    async findPublishedBySlug(slug) {
      const row = await db('movies as m')
        .select(movieColumns)
        .where('m.slug', slug)
        .where('m.status', 'published')
        .first();
      return row ? (await hydrateMovies([row]))[0] : null;
    },

    async findPublishedById(id) {
      const row = await db('movies as m')
        .select(movieColumns)
        .where('m.id', id)
        .where('m.status', 'published')
        .first();
      return row ? (await hydrateMovies([row]))[0] : null;
    },

    async create(input) {
      return db.transaction(async (trx) => {
        const [row] = await trx('movies')
          .insert({
            id: randomUUID(),
            title: input.title,
            slug: input.slug,
            synopsis: input.synopsis,
            poster_url: input.posterUrl || null,
            duration_minutes: input.durationMinutes,
            age_rating: input.ageRating,
            release_date: input.releaseDate,
            language: input.language,
            status: input.status,
          })
          .returning('id');
        if (input.genreIds.length) {
          await trx('movie_genres').insert(
            input.genreIds.map((genreId) => ({ movie_id: row.id, genre_id: genreId }))
          );
        }
        const created = await trx('movies as m').select(movieColumns).where('m.id', row.id).first();
        const genres = await genresByMovieIds(trx, [row.id]);
        return toMovieDto(created, genres.get(row.id) ?? []);
      });
    },

    async update(id, input) {
      return db.transaction(async (trx) => {
        const [row] = await trx('movies')
          .where({ id })
          .update({
            title: input.title,
            slug: input.slug,
            synopsis: input.synopsis,
            poster_url: input.posterUrl || null,
            duration_minutes: input.durationMinutes,
            age_rating: input.ageRating,
            release_date: input.releaseDate,
            language: input.language,
            status: input.status,
            updated_at: trx.fn.now(),
          })
          .returning('id');
        if (!row) return null;
        await trx('movie_genres').where({ movie_id: id }).del();
        if (input.genreIds.length) {
          await trx('movie_genres').insert(
            input.genreIds.map((genreId) => ({ movie_id: id, genre_id: genreId }))
          );
        }
        const updated = await trx('movies as m').select(movieColumns).where('m.id', id).first();
        const genres = await genresByMovieIds(trx, [id]);
        return toMovieDto(updated, genres.get(id) ?? []);
      });
    },

    async archive(id) {
      const [row] = await db('movies')
        .where({ id })
        .whereNot('status', 'archived')
        .update({ status: 'archived', updated_at: db.fn.now() })
        .returning('id');
      return Boolean(row);
    },
  };
}

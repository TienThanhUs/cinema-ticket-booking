import { readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const SEEDS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../seeds');

const TABLE_SCHEMAS = {
  concessions: { uniques: [['id']] },
  movies: { uniques: [['id'], ['slug']] },
  genres: { uniques: [['id'], ['name'], ['slug']] },
  movie_genres: {
    uniques: [['movie_id', 'genre_id']],
    fks: [
      { col: 'movie_id', refTable: 'movies', refCol: 'id' },
      { col: 'genre_id', refTable: 'genres', refCol: 'id' },
    ],
  },
  cinemas: { uniques: [['id'], ['slug']] },
  rooms: {
    uniques: [['id'], ['cinema_id', 'name']],
    fks: [{ col: 'cinema_id', refTable: 'cinemas', refCol: 'id' }],
  },
  room_seats: {
    uniques: [
      ['room_id', 'seat_code'],
      ['room_id', 'row_label', 'col_number'],
    ],
    fks: [{ col: 'room_id', refTable: 'rooms', refCol: 'id' }],
  },
  pricing_rules: {
    uniques: [['cinema_id', 'format', 'seat_type']],
    fks: [{ col: 'cinema_id', refTable: 'cinemas', refCol: 'id' }],
  },
  users: { uniques: [['id'], ['email']] },
  showtimes: {
    uniques: [['id']],
    fks: [
      { col: 'movie_id', refTable: 'movies', refCol: 'id' },
      { col: 'room_id', refTable: 'rooms', refCol: 'id' },
    ],
  },
  showtime_seats: {
    uniques: [['id'], ['showtime_id', 'seat_code'], ['showtime_id', 'row_label', 'col_number']],
    fks: [{ col: 'showtime_id', refTable: 'showtimes', refCol: 'id' }],
  },
  bookings: {
    uniques: [['id'], ['booking_code']],
    fks: [{ col: 'showtime_id', refTable: 'showtimes', refCol: 'id' }],
  },
  booking_seats: {
    uniques: [['booking_id', 'showtime_seat_id']],
    fks: [
      { col: 'booking_id', refTable: 'bookings', refCol: 'id' },
      { col: 'showtime_seat_id', refTable: 'showtime_seats', refCol: 'id' },
    ],
  },
  booking_checkins: {
    uniques: [['booking_id']],
    fks: [{ col: 'booking_id', refTable: 'bookings', refCol: 'id' }],
  },
};

function keyOf(row, cols) {
  return JSON.stringify(cols.map((col) => row[col] ?? null));
}

function sameCols(a, b) {
  return a.length === b.length && a.every((col, index) => col === b[index]);
}

function createInMemoryKnex() {
  const tables = new Map(Object.keys(TABLE_SCHEMAS).map((name) => [name, []]));

  function checkForeignKeys(tableName, row) {
    const schema = TABLE_SCHEMAS[tableName];
    for (const fk of schema.fks ?? []) {
      if (row[fk.col] === null || row[fk.col] === undefined) continue;
      const refRows = tables.get(fk.refTable);
      if (!refRows.some((candidate) => candidate[fk.refCol] === row[fk.col])) {
        throw new Error(
          `Foreign key violation on ${tableName}.${fk.col} -> ${fk.refTable}.${fk.refCol}: ${row[fk.col]}`
        );
      }
    }
  }

  function applyInsert(tableName, rawRows, conflictCols, conflictAction, mergeCols) {
    const schema = TABLE_SCHEMAS[tableName];
    if (!schema) throw new Error(`Unknown table: ${tableName}`);
    const rows = tables.get(tableName);
    const incoming = Array.isArray(rawRows) ? rawRows : [rawRows];
    const targetCols = conflictCols
      ? Array.isArray(conflictCols)
        ? conflictCols
        : [conflictCols]
      : null;

    for (const entry of incoming) {
      const candidate = { ...entry };
      checkForeignKeys(tableName, candidate);

      let matchedIndex = -1;
      if (targetCols) {
        const targetKey = keyOf(candidate, targetCols);
        matchedIndex = rows.findIndex((existing) => keyOf(existing, targetCols) === targetKey);
      }

      if (matchedIndex !== -1) {
        if (conflictAction === 'ignore') continue;
        const merged = mergeCols
          ? {
              ...rows[matchedIndex],
              ...Object.fromEntries(
                mergeCols.map((col) => [
                  col,
                  candidate[col] !== undefined ? candidate[col] : new Date(),
                ])
              ),
            }
          : { ...rows[matchedIndex], ...candidate };

        for (const uniqueCols of schema.uniques) {
          if (sameCols(uniqueCols, targetCols)) continue;
          const nextKey = keyOf(merged, uniqueCols);
          const duplicate = rows.some(
            (existing, index) => index !== matchedIndex && keyOf(existing, uniqueCols) === nextKey
          );
          if (duplicate) {
            throw new Error(
              `duplicate key value violates unique constraint "${tableName}_${uniqueCols.join('_')}_unique"`
            );
          }
        }
        rows[matchedIndex] = merged;
        continue;
      }

      for (const uniqueCols of schema.uniques) {
        const nextKey = keyOf(candidate, uniqueCols);
        if (rows.some((existing) => keyOf(existing, uniqueCols) === nextKey)) {
          throw new Error(
            `duplicate key value violates unique constraint "${tableName}_${uniqueCols.join('_')}_unique"`
          );
        }
      }
      rows.push(candidate);
    }
  }

  function knex(tableName) {
    const filters = [];
    let orderSpec = null;
    let pendingInsert = null;
    let conflictCols = null;
    let conflictAction = null;
    let mergeCols = null;

    function filteredRows() {
      const rows = tables.get(tableName) ?? [];
      let result = rows.filter((row) => filters.every((fn) => fn(row)));
      if (orderSpec) {
        result = [...result].sort((a, b) => {
          for (const spec of orderSpec) {
            const col = typeof spec === 'string' ? spec : spec.column;
            if (a[col] < b[col]) return -1;
            if (a[col] > b[col]) return 1;
          }
          return 0;
        });
      }
      return result;
    }

    function executeInsert() {
      if (pendingInsert) {
        const payload = pendingInsert;
        pendingInsert = null;
        applyInsert(tableName, payload, conflictCols, conflictAction, mergeCols);
      }
    }

    const builder = {
      where(col, val) {
        filters.push((row) => row[col] === val);
        return builder;
      },
      whereIn(col, vals) {
        const set = new Set(vals);
        filters.push((row) => set.has(row[col]));
        return builder;
      },
      orderBy(specs) {
        orderSpec = specs;
        return builder;
      },
      async select(...cols) {
        const rows = filteredRows();
        if (cols.length === 0 || cols[0] === '*') return rows.map((row) => ({ ...row }));
        return rows.map((row) => Object.fromEntries(cols.map((col) => [col, row[col]])));
      },
      async first(...cols) {
        const rows = await builder.select(...cols);
        return rows[0];
      },
      async count() {
        return [{ count: String(filteredRows().length) }];
      },
      async update(patch) {
        for (const row of filteredRows()) {
          Object.assign(row, patch);
          checkForeignKeys(tableName, row);
        }
      },
      insert(rows) {
        pendingInsert = rows;
        return builder;
      },
      onConflict(cols) {
        conflictCols = cols;
        return builder;
      },
      ignore() {
        conflictAction = 'ignore';
        return builder;
      },
      merge(cols) {
        conflictAction = 'merge';
        mergeCols = Array.isArray(cols) ? cols : null;
        return builder;
      },
      then(resolveFn, rejectFn) {
        return Promise.resolve()
          .then(() => {
            if (pendingInsert) {
              executeInsert();
              return undefined;
            }
            return filteredRows().map((row) => ({ ...row }));
          })
          .then(resolveFn, rejectFn);
      },
    };

    return builder;
  }

  knex.fn = { now: () => new Date() };
  knex._tables = tables;
  return knex;
}

describe('database seed integrity and idempotency', () => {
  it('runs all API seeds in order twice without unique or foreign-key conflicts', async () => {
    const seedFiles = (await readdir(SEEDS_DIR)).filter((file) => file.endsWith('.js')).sort();
    expect(seedFiles.length).toBeGreaterThan(0);

    const knex = createInMemoryKnex();

    for (let pass = 0; pass < 2; pass += 1) {
      for (const file of seedFiles) {
        const mod = await import(pathToFileURL(resolve(SEEDS_DIR, file)).href);
        await mod.seed(knex);
      }
    }

    const genres = knex._tables.get('genres');
    const scifiGenres = genres.filter((genre) => genre.slug === 'khoa-hoc-vien-tuong');
    expect(scifiGenres).toHaveLength(1);
    expect(knex._tables.get('movies')).toHaveLength(12);
    expect(knex._tables.get('showtimes')).toHaveLength(16);
  });
});

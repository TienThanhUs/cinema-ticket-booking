const seatTypes = ['standard', 'vip', 'couple'];
const showtimeFormats = ['2d', '3d', 'imax'];

export async function up(knex) {
  await knex.schema.createTable('movies', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('title', 255).notNullable();
    table.string('slug', 255).notNullable().unique();
    table.text('synopsis').notNullable().defaultTo('');
    table.string('poster_url', 2048).nullable();
    table.integer('duration_minutes').notNullable().checkPositive();
    table.string('age_rating', 16).notNullable().defaultTo('P');
    table.date('release_date').nullable();
    table.string('language', 64).notNullable();
    table
      .string('status', 16)
      .notNullable()
      .defaultTo('draft')
      .checkIn(['draft', 'published', 'archived']);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(['status', 'release_date']);
  });

  await knex.schema.createTable('genres', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 80).notNullable().unique();
    table.string('slug', 100).notNullable().unique();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('movie_genres', (table) => {
    table.uuid('movie_id').notNullable().references('movies.id').onDelete('CASCADE');
    table.uuid('genre_id').notNullable().references('genres.id').onDelete('RESTRICT');
    table.primary(['movie_id', 'genre_id']);
    table.index(['genre_id', 'movie_id']);
  });

  await knex.schema.createTable('cinemas', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 180).notNullable();
    table.string('slug', 200).notNullable().unique();
    table.string('address', 500).notNullable();
    table.string('city', 100).notNullable();
    table.string('status', 16).notNullable().defaultTo('active').checkIn(['active', 'inactive']);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(['city', 'status']);
  });

  await knex.schema.createTable('rooms', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('cinema_id').notNullable().references('cinemas.id').onDelete('RESTRICT');
    table.string('name', 100).notNullable();
    table
      .string('screen_type', 16)
      .notNullable()
      .defaultTo('standard')
      .checkIn(['standard', 'imax']);
    table.string('status', 16).notNullable().defaultTo('active').checkIn(['active', 'inactive']);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.unique(['cinema_id', 'name']);
    table.index(['cinema_id', 'status']);
  });

  await knex.schema.createTable('room_seats', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('room_id').notNullable().references('rooms.id').onDelete('CASCADE');
    table.string('seat_code', 16).notNullable();
    table.string('row_label', 8).notNullable();
    table.integer('col_number').notNullable().checkPositive();
    table.string('seat_type', 16).notNullable().checkIn(seatTypes);
    table.string('couple_group', 16).nullable();
    table.boolean('is_blocked').notNullable().defaultTo(false);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.unique(['room_id', 'seat_code']);
    table.unique(['room_id', 'row_label', 'col_number']);
    table.index(['room_id', 'row_label', 'col_number']);
  });

  await knex.schema.createTable('pricing_rules', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('cinema_id').notNullable().references('cinemas.id').onDelete('CASCADE');
    table.string('format', 8).notNullable().checkIn(showtimeFormats);
    table.string('seat_type', 16).notNullable().checkIn(seatTypes);
    table.integer('unit_price').notNullable().checkBetween([0, 100_000_000]);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.unique(['cinema_id', 'format', 'seat_type']);
    table.index(['format', 'seat_type']);
  });

  await knex.schema.alterTable('showtimes', (table) => {
    // Nullable during migration so existing seat-booking fixtures and legacy rows remain valid.
    table.uuid('movie_id').nullable().references('movies.id').onDelete('RESTRICT');
    table.uuid('room_id').nullable().references('rooms.id').onDelete('RESTRICT');
    table.string('format', 8).nullable().checkIn(showtimeFormats);
    table.index(['movie_id', 'starts_at']);
    table.index(['room_id', 'starts_at']);
  });
}

export async function down(knex) {
  await knex.schema.alterTable('showtimes', (table) => {
    table.dropColumn('format');
    table.dropColumn('room_id');
    table.dropColumn('movie_id');
  });
  await knex.schema.dropTableIfExists('pricing_rules');
  await knex.schema.dropTableIfExists('room_seats');
  await knex.schema.dropTableIfExists('rooms');
  await knex.schema.dropTableIfExists('cinemas');
  await knex.schema.dropTableIfExists('movie_genres');
  await knex.schema.dropTableIfExists('genres');
  await knex.schema.dropTableIfExists('movies');
}

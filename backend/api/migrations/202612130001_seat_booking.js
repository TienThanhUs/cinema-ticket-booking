export async function up(knex) {
  // STUB table: minimal showtimes table until the movies/showtimes module lands on main.
  await knex.schema.createTable('showtimes', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('movie_title', 255).notNullable();
    table.string('cinema_name', 255).notNullable();
    table.string('screen_name', 100).notNullable();
    table.timestamp('starts_at', { useTz: true }).notNullable();
    table
      .string('status', 20)
      .notNullable()
      .defaultTo('scheduled')
      .checkIn(['scheduled', 'cancelled', 'completed']);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('showtime_seats', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('showtime_id').notNullable().references('showtimes.id').onDelete('CASCADE');
    table.string('seat_code', 16).notNullable();
    table.string('row_label', 8).notNullable();
    table.integer('col_number').notNullable().checkPositive();
    table.string('seat_type', 16).notNullable().checkIn(['standard', 'vip', 'couple']);
    table.string('couple_group', 16).nullable();
    table.integer('price').notNullable().checkBetween([0, 100_000_000]);
    table.boolean('is_blocked').notNullable().defaultTo(false);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.unique(['showtime_id', 'seat_code']);
    table.unique(['showtime_id', 'row_label', 'col_number']);
    table.index(['showtime_id']);
  });

  await knex.schema.createTable('seat_holds', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('showtime_id').notNullable().references('showtimes.id').onDelete('CASCADE');
    table.string('hold_token_hash', 64).notNullable().unique();
    table.string('user_id', 128).nullable();
    table.string('client_ip_hash', 64).nullable();
    table
      .string('status', 16)
      .notNullable()
      .defaultTo('active')
      .checkIn(['active', 'converted', 'released', 'expired']);
    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(['showtime_id', 'status', 'expires_at']);
  });

  await knex.raw(`
    CREATE INDEX idx_seat_holds_active_user
    ON seat_holds (user_id, status, expires_at)
    WHERE status = 'active' AND user_id IS NOT NULL
  `);

  await knex.raw(`
    CREATE INDEX idx_seat_holds_active_ip
    ON seat_holds (client_ip_hash, status, expires_at)
    WHERE status = 'active' AND client_ip_hash IS NOT NULL
  `);

  await knex.schema.createTable('seat_hold_items', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('hold_id').notNullable().references('seat_holds.id').onDelete('CASCADE');
    table
      .uuid('showtime_seat_id')
      .notNullable()
      .references('showtime_seats.id')
      .onDelete('CASCADE');
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.unique(['hold_id', 'showtime_seat_id']);
    table.index(['hold_id']);
  });

  await knex.raw(`
    CREATE UNIQUE INDEX uq_seat_hold_items_active_seat
    ON seat_hold_items (showtime_seat_id)
    WHERE is_active = true
  `);

  await knex.schema.createTable('bookings', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('booking_code', 20).notNullable().unique();
    table.uuid('showtime_id').notNullable().references('showtimes.id').onDelete('RESTRICT');
    table.uuid('hold_id').nullable().unique().references('seat_holds.id').onDelete('SET NULL');
    table.string('user_id', 128).nullable();
    table.string('guest_token_hash', 64).nullable();
    table.string('customer_name', 120).notNullable();
    table.string('customer_email', 255).notNullable();
    table.string('customer_phone', 20).notNullable();
    table.integer('total_amount').notNullable().checkBetween([0, 100_000_000]);
    table
      .string('status', 16)
      .notNullable()
      .defaultTo('pending')
      .checkIn(['pending', 'paid', 'expired', 'cancelled']);
    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamp('paid_at', { useTz: true }).nullable();
    table.timestamp('cancelled_at', { useTz: true }).nullable();
    table.string('cancellation_reason', 255).nullable();
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(['user_id']);
    table.index(['status', 'expires_at']);
  });

  await knex.schema.createTable('booking_seats', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('booking_id').notNullable().references('bookings.id').onDelete('CASCADE');
    table
      .uuid('showtime_seat_id')
      .notNullable()
      .references('showtime_seats.id')
      .onDelete('RESTRICT');
    table.string('seat_code', 16).notNullable();
    table.string('seat_type', 16).notNullable().checkIn(['standard', 'vip', 'couple']);
    table.integer('unit_price').notNullable().checkBetween([0, 100_000_000]);
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.unique(['booking_id', 'showtime_seat_id']);
    table.index(['booking_id']);
  });

  await knex.raw(`
    CREATE UNIQUE INDEX uq_booking_seats_active_seat
    ON booking_seats (showtime_seat_id)
    WHERE is_active = true
  `);
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('booking_seats');
  await knex.schema.dropTableIfExists('bookings');
  await knex.schema.dropTableIfExists('seat_hold_items');
  await knex.schema.dropTableIfExists('seat_holds');
  await knex.schema.dropTableIfExists('showtime_seats');
  await knex.schema.dropTableIfExists('showtimes');
}

export async function up(knex) {
  await knex.schema.alterTable('bookings', (table) => {
    table.string('booking_code', 64).notNullable().alter();
  });

  await knex.schema.alterTable('seat_holds', (table) => {
    table.uuid('checkout_id').nullable().unique();
  });

  await knex.raw(`
    ALTER TABLE seat_holds
    DROP CONSTRAINT IF EXISTS seat_holds_status_check
  `);
  await knex.raw(`
    ALTER TABLE seat_holds
    ADD CONSTRAINT seat_holds_status_check
    CHECK (status IN ('active', 'payment', 'converted', 'released', 'expired'))
  `);
}

export async function down(knex) {
  await knex.raw(`
    ALTER TABLE seat_holds
    DROP CONSTRAINT IF EXISTS seat_holds_status_check
  `);
  await knex.raw(`
    ALTER TABLE seat_holds
    ADD CONSTRAINT seat_holds_status_check
    CHECK (status IN ('active', 'converted', 'released', 'expired'))
  `);

  await knex.schema.alterTable('seat_holds', (table) => {
    table.dropColumn('checkout_id');
  });

  await knex.schema.alterTable('bookings', (table) => {
    table.string('booking_code', 20).notNullable().alter();
  });
}

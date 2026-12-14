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
  const [longBookingCode, paymentHold] = await Promise.all([
    knex('bookings').whereRaw('char_length(booking_code) > ?', [20]).first('booking_code'),
    knex('seat_holds').where('status', 'payment').first('id'),
  ]);
  if (longBookingCode || paymentHold) {
    const reasons = [
      longBookingCode && 'booking codes longer than 20 characters exist',
      paymentHold && "seat holds with status 'payment' exist",
    ].filter(Boolean);
    throw new Error(`Cannot safely roll back seat-booking checkout adapter: ${reasons.join('; ')}`);
  }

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

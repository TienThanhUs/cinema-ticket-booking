export async function up(knex) {
  await knex.schema.alterTable('showtimes', (table) => {
    table.uuid('cinema_id').nullable().index();
  });
  await knex.schema.createTable('booking_checkins', (table) => {
    table.uuid('booking_id').primary().references('bookings.id').onDelete('CASCADE');
    table.string('staff_user_id', 128).notNullable();
    table.timestamp('checked_in_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex) {
  const [recordedCheckin, assignedCinema] = await Promise.all([
    knex('booking_checkins').first('booking_id'),
    knex('showtimes').whereNotNull('cinema_id').first('id'),
  ]);
  if (recordedCheckin || assignedCinema) {
    const reasons = [
      recordedCheckin && 'recorded check-ins exist',
      assignedCinema && 'showtimes have cinema assignments',
    ].filter(Boolean);
    throw new Error(`Cannot safely roll back booking check-ins: ${reasons.join('; ')}`);
  }

  await knex.schema.dropTableIfExists('booking_checkins');
  await knex.schema.alterTable('showtimes', (table) => table.dropColumn('cinema_id'));
}

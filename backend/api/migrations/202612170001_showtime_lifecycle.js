const statuses = ['scheduled', 'on_sale', 'started', 'completed', 'cancelled'];

export async function up(knex) {
  await knex.raw('ALTER TABLE showtimes DROP CONSTRAINT IF EXISTS showtimes_status_check');
  await knex.raw(
    `ALTER TABLE showtimes ADD CONSTRAINT showtimes_status_check CHECK (status IN (${statuses.map((status) => `'${status}'`).join(', ')}))`
  );
  await knex.schema.alterTable('showtimes', (table) => {
    table.index(['status', 'starts_at']);
  });
}

export async function down(knex) {
  await knex.raw("UPDATE showtimes SET status = 'scheduled' WHERE status = 'on_sale'");
  await knex.raw("UPDATE showtimes SET status = 'completed' WHERE status = 'started'");
  await knex.schema.alterTable('showtimes', (table) => {
    table.dropIndex(['status', 'starts_at']);
  });
  await knex.raw('ALTER TABLE showtimes DROP CONSTRAINT IF EXISTS showtimes_status_check');
  await knex.raw(
    "ALTER TABLE showtimes ADD CONSTRAINT showtimes_status_check CHECK (status IN ('scheduled', 'cancelled', 'completed'))"
  );
}

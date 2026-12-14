export async function up(knex) {
  await knex.raw(
    'ALTER TABLE ticket_deliveries DROP CONSTRAINT IF EXISTS ticket_deliveries_status_check'
  );
  await knex.raw(
    "ALTER TABLE ticket_deliveries ADD CONSTRAINT ticket_deliveries_status_check CHECK (status IN ('pending', 'sending', 'delivered', 'failed'))"
  );
  await knex.schema.alterTable('ticket_deliveries', (table) => {
    table.string('last_error_code', 40);
    table.string('last_error_message', 160);
  });
}

export async function down(knex) {
  await knex('ticket_deliveries').where('status', 'failed').update({
    status: 'pending',
    attempts: 0,
    retry_at: knex.fn.now(),
    delivered_at: null,
  });
  await knex.schema.alterTable('ticket_deliveries', (table) => {
    table.dropColumn('last_error_message');
    table.dropColumn('last_error_code');
  });
  await knex.raw(
    'ALTER TABLE ticket_deliveries DROP CONSTRAINT IF EXISTS ticket_deliveries_status_check'
  );
  await knex.raw(
    "ALTER TABLE ticket_deliveries ADD CONSTRAINT ticket_deliveries_status_check CHECK (status IN ('pending', 'sending', 'delivered'))"
  );
}

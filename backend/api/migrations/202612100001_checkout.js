export async function up(knex) {
  await knex.schema.createTable('concessions', (table) => {
    table.uuid('id').primary();
    table.string('name', 100).notNullable();
    table.string('description', 500).notNullable();
    table.integer('price').notNullable().checkBetween([0, 100000000]);
    table.boolean('active').notNullable();
    table.index(['active', 'name']);
    table.index(['active', 'price']);
  });
  await knex.schema.createTable('checkouts', (table) => {
    table.uuid('id').primary();
    table.uuid('hold_id').notNullable();
    table.string('user_id');
    table.string('guest_hash', 64);
    table.jsonb('contact').notNullable();
    table.jsonb('hold').notNullable();
    table.jsonb('items').notNullable();
    table.integer('total').notNullable().checkBetween([0, 100000000]);
    table.enum('status', ['ready', 'pending', 'succeeded', 'failed', 'expired']).notNullable();
    table.uuid('attempt_id').unique();
    table.enum('outcome', ['succeeded', 'failed']);
    table.string('booking_code', 64);
    table.uuid('ticket_event_id').unique();
    table.timestamp('ticket_sent_at', { useTz: true });
    table.string('request_id', 100).notNullable();
    table.timestamp('retry_at', { useTz: true }).defaultTo(knex.fn.now()).notNullable();
    table.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now()).notNullable();
    table.check('(user_id IS NULL) <> (guest_hash IS NULL)', [], 'checkout_has_one_owner');
    table.index(['status', 'retry_at']);
    table.index(['ticket_sent_at', 'retry_at']);
  });
  await knex.schema.createTable('payment_webhook_events', (table) => {
    table.uuid('event_id').primary();
    table.uuid('checkout_id').references('checkouts.id').notNullable();
  });
}

export async function down(knex) {
  await knex.schema.dropTable('payment_webhook_events');
  await knex.schema.dropTable('checkouts');
  await knex.schema.dropTable('concessions');
}

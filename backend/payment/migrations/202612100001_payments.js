export async function up(knex) {
  await knex.schema.createTable('payments', (table) => {
    table.uuid('attempt_id').primary();
    table.uuid('checkout_id').notNullable().unique();
    table.integer('amount').notNullable().checkBetween([0, 100000000]);
    table.enum('outcome', ['succeeded', 'failed']).notNullable();
    table.enum('status', ['succeeded', 'failed', 'expired']).notNullable();
    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamp('settled_at', { useTz: true }).notNullable();
  });
  await knex.schema.createTable('payment_outbox', (table) => {
    table.uuid('event_id').primary();
    table.uuid('attempt_id').notNullable().unique().references('payments.attempt_id');
    table.string('request_id', 100).notNullable();
    table.timestamp('delivered_at', { useTz: true });
    table.timestamp('next_attempt_at', { useTz: true }).defaultTo(knex.fn.now()).notNullable();
    table.index(['delivered_at', 'next_attempt_at']);
  });
}

export async function down(knex) {
  await knex.schema.dropTable('payment_outbox');
  await knex.schema.dropTable('payments');
}

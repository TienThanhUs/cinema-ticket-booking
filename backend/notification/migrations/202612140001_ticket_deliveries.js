export async function up(knex) {
  await knex.schema.createTable('ticket_deliveries', (table) => {
    table.uuid('event_id').primary();
    table.uuid('checkout_id').notNullable().unique();
    table.jsonb('payload').notNullable();
    table
      .string('status', 16)
      .notNullable()
      .defaultTo('pending')
      .checkIn(['pending', 'sending', 'delivered']);
    table.integer('attempts').notNullable().defaultTo(0);
    table.timestamp('retry_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('delivered_at', { useTz: true });
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.index(['status', 'retry_at']);
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists('ticket_deliveries');
}

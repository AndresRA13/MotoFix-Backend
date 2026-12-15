exports.up = async function (knex) {
  await knex.schema.createTable('cash_sessions', (table) => {
    table.string('id', 64).primary();
    table.string('opened_by', 120).notNullable();
    table.string('closed_by', 120).nullable();
    table.dateTime('opened_at').notNullable();
    table.dateTime('closed_at').nullable();
    table.decimal('opening_amount', 12, 2).notNullable().defaultTo(0);
    table.decimal('expected_cash', 12, 2).notNullable().defaultTo(0);
    table.decimal('counted_cash', 12, 2).nullable();
    table.decimal('difference', 12, 2).nullable();
    table.decimal('total_cash', 12, 2).notNullable().defaultTo(0);
    table.decimal('total_transfer', 12, 2).notNullable().defaultTo(0);
    table.decimal('total_card', 12, 2).notNullable().defaultTo(0);
    table.decimal('total_expenses', 12, 2).notNullable().defaultTo(0);
    table.string('status', 30).notNullable().defaultTo('abierta').index();
    table.text('notes');
  });

  await knex.schema.createTable('expenses', (table) => {
    table.string('id', 64).primary();
    table
      .string('cash_session_id', 64)
      .nullable()
      .references('id')
      .inTable('cash_sessions')
      .onDelete('SET NULL');
    table.string('category', 100).notNullable().defaultTo('General');
    table.string('description', 255).notNullable();
    table.decimal('amount', 12, 2).notNullable().defaultTo(0);
    table.string('payment_method', 100).notNullable().defaultTo('Efectivo');
    table.dateTime('expense_date').notNullable();
    table.string('created_by', 120).defaultTo('');
    table.dateTime('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('work_order_payments', (table) => {
    table.string('id', 64).primary();
    table
      .string('work_order_id', 64)
      .notNullable()
      .references('id')
      .inTable('work_orders')
      .onDelete('CASCADE');
    table
      .string('cash_session_id', 64)
      .nullable()
      .references('id')
      .inTable('cash_sessions')
      .onDelete('SET NULL');
    table.decimal('amount', 12, 2).notNullable().defaultTo(0);
    table.string('payment_method', 100).notNullable().defaultTo('Efectivo');
    table.string('note', 255).defaultTo('');
    table.string('created_by', 120).defaultTo('');
    table.dateTime('created_at').defaultTo(knex.fn.now());
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('work_order_payments');
  await knex.schema.dropTableIfExists('expenses');
  await knex.schema.dropTableIfExists('cash_sessions');
};


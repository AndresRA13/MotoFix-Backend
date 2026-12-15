exports.up = async function (knex) {
  await knex.schema.createTable('sales', (table) => {
    table.string('id', 64).primary();
    table.integer('sale_number').notNullable().unique();
    table.dateTime('sale_date').notNullable();
    table.string('client_name', 255).notNullable().defaultTo('Cliente Mostrador');
    table.string('payment_method', 100).notNullable().defaultTo('Efectivo');
    table.decimal('total_amount', 12, 2).notNullable().defaultTo(0);
    table.boolean('is_cancelled').notNullable().defaultTo(false);
    table.string('status', 50).notNullable().defaultTo('completada');
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('sale_items', (table) => {
    table.increments('id').primary();
    table
      .string('sale_id', 64)
      .notNullable()
      .references('id')
      .inTable('sales')
      .onDelete('CASCADE');
    table.string('part_id', 64).notNullable();
    table.string('code', 100).defaultTo('');
    table.string('name', 255).notNullable();
    table.integer('qty').notNullable().defaultTo(1);
    table.decimal('price', 12, 2).notNullable().defaultTo(0);
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('sale_items');
  await knex.schema.dropTableIfExists('sales');
};


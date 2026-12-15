exports.up = async function (knex) {
  await knex.schema.createTable('work_orders', (table) => {
    table.string('id', 64).primary();
    table.integer('order_number').notNullable().unique();
    table
      .string('vehicle_id', 64)
      .notNullable()
      .references('id')
      .inTable('vehicles')
      .onDelete('CASCADE');
    table
      .string('client_id', 64)
      .notNullable()
      .references('id')
      .inTable('clients')
      .onDelete('CASCADE');
    table.string('mechanic_name', 255).defaultTo('');
    table.string('status', 50).notNullable().defaultTo('recibida').index();
    table.dateTime('entry_date').notNullable();
    table.dateTime('delivery_date').nullable();
    table.text('issue_description');
    table.text('visual_check');
    table.decimal('total_amount', 12, 2).notNullable().defaultTo(0);
    table.string('payment_method', 100).defaultTo('Efectivo');
    table.boolean('is_paid').notNullable().defaultTo(false);
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('work_order_items', (table) => {
    table.increments('id').primary();
    table
      .string('work_order_id', 64)
      .notNullable()
      .references('id')
      .inTable('work_orders')
      .onDelete('CASCADE');
    table.string('item_type', 20).notNullable(); // 'part' | 'service'
    table.string('item_ref_id', 64).notNullable();
    table.string('name', 255).notNullable();
    table.integer('qty').notNullable().defaultTo(1);
    table.decimal('price', 12, 2).notNullable().defaultTo(0);
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('work_order_items');
  await knex.schema.dropTableIfExists('work_orders');
};


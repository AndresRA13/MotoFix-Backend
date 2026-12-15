exports.up = async function (knex) {
  await knex.schema.createTable('suppliers', (table) => {
    table.string('id', 64).primary();
    table.string('name', 255).notNullable();
    table.string('nit', 100).defaultTo('');
    table.string('phone', 100).defaultTo('');
    table.string('email', 191).defaultTo('');
    table.string('address', 255).defaultTo('');
    table.text('notes');
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('purchases', (table) => {
    table.string('id', 64).primary();
    table
      .string('supplier_id', 64)
      .nullable()
      .references('id')
      .inTable('suppliers')
      .onDelete('SET NULL');
    table.string('invoice_number', 100).defaultTo('');
    table.dateTime('purchase_date').notNullable();
    table.decimal('total_amount', 12, 2).notNullable().defaultTo(0);
    table.text('notes');
    table.string('created_by', 120).defaultTo('');
    table.dateTime('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('purchase_items', (table) => {
    table.increments('id').primary();
    table
      .string('purchase_id', 64)
      .notNullable()
      .references('id')
      .inTable('purchases')
      .onDelete('CASCADE');
    table.string('part_id', 64).notNullable();
    table.string('code', 100).defaultTo('');
    table.string('name', 255).notNullable();
    table.integer('qty').notNullable().defaultTo(1);
    table.decimal('unit_cost', 12, 2).notNullable().defaultTo(0);
  });

  await knex.schema.createTable('inventory_movements', (table) => {
    table.increments('id').primary();
    table
      .string('part_id', 64)
      .notNullable()
      .references('id')
      .inTable('inventory')
      .onDelete('CASCADE');
    table.string('movement_type', 50).notNullable().index();
    table.integer('qty_change').notNullable();
    table.integer('stock_before').notNullable();
    table.integer('stock_after').notNullable();
    table.decimal('unit_cost', 12, 2).notNullable().defaultTo(0);
    table.string('reference_type', 50).defaultTo('');
    table.string('reference_id', 64).defaultTo('');
    table.string('note', 255).defaultTo('');
    table.string('created_by', 120).defaultTo('');
    table.dateTime('created_at').defaultTo(knex.fn.now());
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('inventory_movements');
  await knex.schema.dropTableIfExists('purchase_items');
  await knex.schema.dropTableIfExists('purchases');
  await knex.schema.dropTableIfExists('suppliers');
};


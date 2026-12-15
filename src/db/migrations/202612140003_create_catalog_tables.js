exports.up = async function (knex) {
  await knex.schema.createTable('mechanics', (table) => {
    table.string('id', 64).primary();
    table.string('name', 255).notNullable();
    table.string('phone', 100).defaultTo('');
    table.string('specialty', 255).defaultTo('General');
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('inventory', (table) => {
    table.string('id', 64).primary();
    table.string('code', 100).notNullable().index();
    table.string('name', 255).notNullable();
    table.string('category', 120).notNullable().defaultTo('Varios');
    table.integer('stock').notNullable().defaultTo(0);
    table.integer('min_stock').notNullable().defaultTo(0);
    table.decimal('cost_price', 12, 2).notNullable().defaultTo(0);
    table.decimal('sell_price', 12, 2).notNullable().defaultTo(0);
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('services', (table) => {
    table.string('id', 64).primary();
    table.string('name', 255).notNullable();
    table.text('description');
    table.decimal('price', 12, 2).notNullable().defaultTo(0);
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('services');
  await knex.schema.dropTableIfExists('inventory');
  await knex.schema.dropTableIfExists('mechanics');
};


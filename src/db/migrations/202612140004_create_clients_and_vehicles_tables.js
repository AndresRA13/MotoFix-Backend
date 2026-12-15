exports.up = async function (knex) {
  await knex.schema.createTable('clients', (table) => {
    table.string('id', 64).primary();
    table.string('name', 255).notNullable();
    table.string('phone', 100).defaultTo('');
    table.string('document', 100).defaultTo('').index();
    table.string('email', 191).defaultTo('');
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('vehicles', (table) => {
    table.string('id', 64).primary();
    table
      .string('client_id', 64)
      .notNullable()
      .references('id')
      .inTable('clients')
      .onDelete('CASCADE');
    table.string('plate', 50).notNullable().index();
    table.string('brand', 120).defaultTo('');
    table.string('model', 120).defaultTo('');
    table.string('cylinder', 50).defaultTo('');
    table.string('year', 20).defaultTo('');
    table.string('color', 80).defaultTo('');
    table.integer('km').notNullable().defaultTo(0);
    table.string('fuel_level', 50).defaultTo('1/2');
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('vehicles');
  await knex.schema.dropTableIfExists('clients');
};


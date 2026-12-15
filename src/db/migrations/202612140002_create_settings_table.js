exports.up = function (knex) {
  return knex.schema.createTable('settings', (table) => {
    table.integer('id').unsigned().primary();
    table.string('name', 255).notNullable();
    table.string('nit', 100).defaultTo('');
    table.string('phone', 100).defaultTo('');
    table.string('address', 255).defaultTo('');
    table.string('currency', 20).notNullable().defaultTo('$');
    table.text('invoice_footer');
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('settings');
};


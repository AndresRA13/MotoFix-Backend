exports.up = function (knex) {
  return knex.schema.createTable('users', (table) => {
    table.string('id', 64).primary();
    table.string('email', 191).notNullable().unique();
    table.string('password_hash', 255).notNullable();
    table.string('name', 120);
    table.string('role', 50).notNullable().defaultTo('admin');
    table.dateTime('created_at').defaultTo(knex.fn.now());
    table.dateTime('updated_at').defaultTo(knex.fn.now());
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('users');
};


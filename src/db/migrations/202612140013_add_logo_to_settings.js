exports.up = function (knex) {
  return knex.schema.alterTable('settings', (table) => {
    table.string('logo_url', 255).nullable().defaultTo('');
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('settings', (table) => {
    table.dropColumn('logo_url');
  });
};


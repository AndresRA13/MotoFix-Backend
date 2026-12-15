exports.up = async function (knex) {
  await knex.schema.alterTable('users', (table) => {
    table
      .string('mechanic_id', 64)
      .nullable()
      .references('id')
      .inTable('mechanics')
      .onDelete('SET NULL');
    table.boolean('is_active').notNullable().defaultTo(true);
  });

  await knex.schema.alterTable('mechanics', (table) => {
    table.decimal('commission_rate', 5, 2).notNullable().defaultTo(40.0);
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('mechanics', (table) => {
    table.dropColumn('commission_rate');
  });

  await knex.schema.alterTable('users', (table) => {
    table.dropForeign('mechanic_id');
    table.dropColumn('mechanic_id');
    table.dropColumn('is_active');
  });
};


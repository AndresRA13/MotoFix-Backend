exports.up = async function (knex) {
  await knex.schema.alterTable('sales', (table) => {
    table
      .string('cash_session_id', 64)
      .nullable()
      .references('id')
      .inTable('cash_sessions')
      .onDelete('SET NULL');
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('sales', (table) => {
    table.dropForeign('cash_session_id');
    table.dropColumn('cash_session_id');
  });
};


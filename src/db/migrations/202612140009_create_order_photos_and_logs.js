exports.up = async function (knex) {
  await knex.schema.createTable('work_order_photos', (table) => {
    table.string('id', 64).primary();
    table
      .string('work_order_id', 64)
      .notNullable()
      .references('id')
      .inTable('work_orders')
      .onDelete('CASCADE');
    table.string('file_path', 255).notNullable();
    table.string('caption', 255).defaultTo('');
    table.string('stage', 40).notNullable().defaultTo('recepcion');
    table.string('uploaded_by', 120).defaultTo('');
    table.dateTime('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('work_order_logs', (table) => {
    table.increments('id').primary();
    table
      .string('work_order_id', 64)
      .notNullable()
      .references('id')
      .inTable('work_orders')
      .onDelete('CASCADE');
    table.string('from_status', 50).nullable();
    table.string('to_status', 50).notNullable();
    table.string('note', 255).defaultTo('');
    table.string('changed_by', 120).defaultTo('');
    table.dateTime('created_at').defaultTo(knex.fn.now());
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('work_order_logs');
  await knex.schema.dropTableIfExists('work_order_photos');
};


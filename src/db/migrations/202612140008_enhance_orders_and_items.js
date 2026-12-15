exports.up = async function (knex) {
  await knex.schema.alterTable('work_orders', (table) => {
    table
      .string('mechanic_id', 64)
      .nullable()
      .references('id')
      .inTable('mechanics')
      .onDelete('SET NULL');
    table.string('approval_status', 30).notNullable().defaultTo('aprobada');
    table.string('tracking_code', 24).nullable().index();
    table.integer('warranty_days').notNullable().defaultTo(30);
    table.string('parent_order_id', 64).nullable();
    table.decimal('paid_amount', 12, 2).notNullable().defaultTo(0);
    table.integer('next_service_km').nullable();
    table.date('next_service_date').nullable();
  });

  await knex.schema.alterTable('work_order_items', (table) => {
    table.decimal('cost_price', 12, 2).notNullable().defaultTo(0);
  });

  await knex.schema.alterTable('sale_items', (table) => {
    table.decimal('cost_price', 12, 2).notNullable().defaultTo(0);
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('sale_items', (table) => {
    table.dropColumn('cost_price');
  });

  await knex.schema.alterTable('work_order_items', (table) => {
    table.dropColumn('cost_price');
  });

  await knex.schema.alterTable('work_orders', (table) => {
    table.dropForeign('mechanic_id');
    table.dropColumn('mechanic_id');
    table.dropColumn('approval_status');
    table.dropColumn('tracking_code');
    table.dropColumn('warranty_days');
    table.dropColumn('parent_order_id');
    table.dropColumn('paid_amount');
    table.dropColumn('next_service_km');
    table.dropColumn('next_service_date');
  });
};


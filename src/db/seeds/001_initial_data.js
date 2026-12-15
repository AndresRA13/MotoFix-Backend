const { resetWorkshopData, ensureDefaultAdminUser } = require('../seedHelper');

exports.seed = async function (knex) {
  await knex.transaction(async (trx) => {
    await ensureDefaultAdminUser(trx);
    await resetWorkshopData(trx, { preserveUsers: true });
  });
};


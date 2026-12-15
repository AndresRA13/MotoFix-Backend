const db = require('../config/db');
const { mapCashSession } = require('../utils/mappers');

function classifyPaymentMethod(method = '') {
  const m = String(method).toLowerCase();
  if (m.includes('tarjeta')) return 'card';
  if (m.includes('nequi') || m.includes('transfer')) return 'transfer';
  return 'cash';
}

async function getOpenCashSession(conn = db) {
  return conn('cash_sessions').where({ status: 'abierta' }).orderBy('opened_at', 'desc').first();
}

async function computeSessionTotals(conn, session) {
  const [payments, sales, expenses] = await Promise.all([
    conn('work_order_payments').where({ cash_session_id: session.id }),
    conn('sales').where({ cash_session_id: session.id, is_cancelled: false }),
    conn('expenses').where({ cash_session_id: session.id })
  ]);

  let totalCash = 0;
  let totalTransfer = 0;
  let totalCard = 0;

  for (const p of payments) {
    const amt = Number(p.amount) || 0;
    const bucket = classifyPaymentMethod(p.payment_method);
    if (bucket === 'cash') totalCash += amt;
    else if (bucket === 'transfer') totalTransfer += amt;
    else totalCard += amt;
  }

  for (const s of sales) {
    const amt = Number(s.total_amount) || 0;
    const bucket = classifyPaymentMethod(s.payment_method);
    if (bucket === 'cash') totalCash += amt;
    else if (bucket === 'transfer') totalTransfer += amt;
    else totalCard += amt;
  }

  let totalExpensesCash = 0;
  let totalExpensesAll = 0;
  for (const e of expenses) {
    const amt = Number(e.amount) || 0;
    totalExpensesAll += amt;
    if (classifyPaymentMethod(e.payment_method) === 'cash') {
      totalExpensesCash += amt;
    }
  }

  const openingAmount = Number(session.opening_amount) || 0;
  const expectedCash = openingAmount + totalCash - totalExpensesCash;

  return {
    ...mapCashSession(session),
    totalCash,
    totalTransfer,
    totalCard,
    totalExpenses: totalExpensesAll,
    expectedCash
  };
}

module.exports = {
  classifyPaymentMethod,
  getOpenCashSession,
  computeSessionTotals
};


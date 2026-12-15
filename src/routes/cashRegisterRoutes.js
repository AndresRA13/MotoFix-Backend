const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapCashSession, mapExpense } = require('../utils/mappers');
const { getOpenCashSession, computeSessionTotals } = require('../services/cashService');

const router = express.Router();
router.use(authenticateToken, requireRoles('admin', 'recepcion'));

router.get('/current', async (_req, res, next) => {
  try {
    const open = await getOpenCashSession();
    const session = open ? await computeSessionTotals(db, open) : null;
    res.json({ session });
  } catch (err) {
    next(err);
  }
});

router.get('/history', async (_req, res, next) => {
  try {
    const rows = await db('cash_sessions').orderBy('opened_at', 'desc').limit(60);
    const enriched = await Promise.all(
      rows.map((r) => (r.status === 'abierta' ? computeSessionTotals(db, r) : mapCashSession(r)))
    );
    res.json({ sessions: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/open', async (req, res, next) => {
  try {
    const existing = await getOpenCashSession();
    if (existing) {
      return res.status(409).json({ error: 'Ya existe una caja abierta actualmente' });
    }

    const openingAmount = Math.max(0, Number(req.body.openingAmount) || 0);
    const record = {
      id: 'cash_' + Date.now(),
      opened_by: req.user.email,
      opened_at: new Date(),
      opening_amount: openingAmount,
      expected_cash: openingAmount,
      total_cash: 0,
      total_transfer: 0,
      total_card: 0,
      total_expenses: 0,
      status: 'abierta',
      notes: String(req.body.notes || '').trim()
    };

    await db('cash_sessions').insert(record);
    const session = await computeSessionTotals(db, record);
    res.status(201).json({ session });
  } catch (err) {
    next(err);
  }
});

router.post('/close', async (req, res, next) => {
  try {
    const open = await getOpenCashSession();
    if (!open) {
      return res.status(400).json({ error: 'No hay ninguna caja abierta para cerrar' });
    }

    const totals = await computeSessionTotals(db, open);
    const countedCash = Number(req.body.countedCash ?? totals.expectedCash);
    const difference = countedCash - totals.expectedCash;

    const update = {
      closed_by: req.user.email,
      closed_at: new Date(),
      expected_cash: totals.expectedCash,
      counted_cash: countedCash,
      difference,
      total_cash: totals.totalCash,
      total_transfer: totals.totalTransfer,
      total_card: totals.totalCard,
      total_expenses: totals.totalExpenses,
      status: 'cerrada',
      notes: req.body.notes ? String(req.body.notes).trim() : open.notes
    };

    await db('cash_sessions').where({ id: open.id }).update(update);
    const closed = await db('cash_sessions').where({ id: open.id }).first();
    res.json({ session: mapCashSession(closed) });
  } catch (err) {
    next(err);
  }
});

router.get('/expenses', async (_req, res, next) => {
  try {
    const rows = await db('expenses').orderBy('expense_date', 'desc').limit(150);
    res.json({ expenses: rows.map(mapExpense) });
  } catch (err) {
    next(err);
  }
});

router.post('/expenses', async (req, res, next) => {
  try {
    const description = String(req.body.description || '').trim();
    const amount = Number(req.body.amount) || 0;
    if (!description || amount <= 0) {
      return res.status(400).json({ error: 'Descripción y monto positivo son obligatorios' });
    }

    const open = await getOpenCashSession();
    const record = {
      id: 'exp_' + Date.now(),
      cash_session_id: open ? open.id : null,
      category: String(req.body.category || 'General').trim(),
      description,
      amount,
      payment_method: String(req.body.paymentMethod || 'Efectivo'),
      expense_date: req.body.expenseDate ? new Date(req.body.expenseDate) : new Date(),
      created_by: req.user.email,
      created_at: new Date()
    };

    await db('expenses').insert(record);
    const session = open ? await computeSessionTotals(db, open) : null;
    res.status(201).json({ expense: mapExpense(record), session });
  } catch (err) {
    next(err);
  }
});

router.delete('/expenses/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const deleted = await db('expenses').where({ id: req.params.id }).del();
    if (!deleted) {
      return res.status(404).json({ error: 'Gasto no encontrado' });
    }
    const open = await getOpenCashSession();
    const session = open ? await computeSessionTotals(db, open) : null;
    res.json({ deleted: true, id: req.params.id, session });
  } catch (err) {
    next(err);
  }
});

module.exports = router;


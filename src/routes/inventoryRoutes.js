const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapPart, mapMovement } = require('../utils/mappers');
const { adjustPartStock } = require('../services/kardexService');

const router = express.Router();
router.use(authenticateToken);

router.get('/', async (req, res, next) => {
  try {
    const hideCosts = req.user.role !== 'admin';
    const rows = await db('inventory').orderBy('created_at', 'desc');
    res.json({ inventory: rows.map((r) => mapPart(r, { hideCosts })) });
  } catch (err) {
    next(err);
  }
});

router.get('/movements', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const partId = req.query.partId ? String(req.query.partId) : null;
    const limit = Math.min(500, Math.max(10, Number(req.query.limit) || 200));

    let query = db('inventory_movements').orderBy('id', 'desc').limit(limit);
    if (partId) {
      query = query.where({ part_id: partId });
    }

    const rows = await query;
    res.json({ movements: rows.map(mapMovement) });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const code = String(req.body.code || '').trim();
    const name = String(req.body.name || '').trim();
    if (!code || !name) {
      return res.status(400).json({ error: 'Código y nombre del repuesto son obligatorios' });
    }

    const initialStock = Math.max(0, Number(req.body.stock) || 0);
    const costPrice = Number(req.body.costPrice) || 0;
    const id = req.body.id ? String(req.body.id) : 'p_' + Date.now();

    const record = await db.transaction(async (trx) => {
      const part = {
        id,
        code,
        name,
        category: String(req.body.category || 'Varios').trim(),
        stock: initialStock,
        min_stock: Number(req.body.minStock) || 0,
        cost_price: costPrice,
        sell_price: Number(req.body.sellPrice) || 0,
        created_at: new Date(),
        updated_at: new Date()
      };

      await trx('inventory').insert(part);

      if (initialStock > 0) {
        await trx('inventory_movements').insert({
          part_id: id,
          movement_type: 'ajuste_positivo',
          qty_change: initialStock,
          stock_before: 0,
          stock_after: initialStock,
          unit_cost: costPrice,
          reference_type: 'create',
          reference_id: id,
          note: 'Stock inicial al crear repuesto',
          created_by: req.user.email,
          created_at: new Date()
        });
      }

      return part;
    });

    res.status(201).json({ part: mapPart(record, { hideCosts: req.user.role !== 'admin' }) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const updatedPart = await db.transaction(async (trx) => {
      const existing = await trx('inventory').where({ id }).first();
      if (!existing) return null;

      const nextStock =
        req.body.stock !== undefined ? Math.max(0, Number(req.body.stock)) : Number(existing.stock);
      const stockDiff = nextStock - Number(existing.stock);

      const update = {
        code: String(req.body.code ?? existing.code).trim(),
        name: String(req.body.name ?? existing.name).trim(),
        category: String(req.body.category ?? existing.category).trim(),
        stock: nextStock,
        min_stock: req.body.minStock !== undefined ? Number(req.body.minStock) : existing.min_stock,
        cost_price:
          req.user.role === 'admin' && req.body.costPrice !== undefined
            ? Number(req.body.costPrice)
            : existing.cost_price,
        sell_price: req.body.sellPrice !== undefined ? Number(req.body.sellPrice) : existing.sell_price,
        updated_at: new Date()
      };

      await trx('inventory').where({ id }).update(update);

      if (stockDiff !== 0) {
        await trx('inventory_movements').insert({
          part_id: id,
          movement_type: stockDiff > 0 ? 'ajuste_positivo' : 'ajuste_negativo',
          qty_change: stockDiff,
          stock_before: Number(existing.stock),
          stock_after: nextStock,
          unit_cost: Number(update.cost_price) || 0,
          reference_type: 'manual_edit',
          reference_id: id,
          note: 'Ajuste desde edición de repuesto',
          created_by: req.user.email,
          created_at: new Date()
        });
      }

      return trx('inventory').where({ id }).first();
    });

    if (!updatedPart) {
      return res.status(404).json({ error: 'Repuesto no encontrado' });
    }
    return res.json({ part: mapPart(updatedPart, { hideCosts: req.user.role !== 'admin' }) });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/adjust', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const qtyChange = Number(req.body.qtyChange);
    const note = String(req.body.note || '').trim() || 'Ajuste manual de inventario';

    if (!qtyChange || Number.isNaN(qtyChange)) {
      return res.status(400).json({ error: 'La cantidad de ajuste debe ser distinta de cero' });
    }

    const result = await db.transaction(async (trx) => {
      const adj = await adjustPartStock(trx, {
        partId: id,
        qtyChange,
        movementType: qtyChange > 0 ? 'ajuste_positivo' : 'ajuste_negativo',
        referenceType: 'manual_adjust',
        referenceId: id,
        note,
        createdBy: req.user.email
      });
      if (!adj) return null;

      const [part, movements] = await Promise.all([
        trx('inventory').where({ id }).first(),
        trx('inventory_movements').orderBy('id', 'desc').limit(200)
      ]);
      return {
        part: mapPart(part, { hideCosts: req.user.role !== 'admin' }),
        inventoryMovements: movements.map(mapMovement)
      };
    });

    if (!result) {
      return res.status(404).json({ error: 'Repuesto no encontrado' });
    }
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const deleted = await db('inventory').where({ id: req.params.id }).del();
    if (!deleted) {
      return res.status(404).json({ error: 'Repuesto no encontrado' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapSale, mapPart, mapMovement } = require('../utils/mappers');
const { adjustPartStock } = require('../services/kardexService');
const { getOpenCashSession, computeSessionTotals } = require('../services/cashService');

const router = express.Router();
router.use(authenticateToken, requireRoles('admin', 'recepcion'));

router.get('/', async (req, res, next) => {
  try {
    const page = Number(req.query.page) || 0;
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));

    let query = db('sales').orderBy('sale_number', 'desc');
    if (page > 0) {
      query = query.limit(limit).offset((page - 1) * limit);
    }

    const sales = await query;
    const saleIds = sales.map((s) => s.id);
    const items =
      saleIds.length > 0
        ? await db('sale_items').whereIn('sale_id', saleIds).orderBy('id', 'asc')
        : [];
    const itemsBySale = {};
    for (const item of items) {
      if (!itemsBySale[item.sale_id]) itemsBySale[item.sale_id] = [];
      itemsBySale[item.sale_id].push(item);
    }
    res.json({ sales: sales.map((s) => mapSale(s, itemsBySale[s.id] || [])) });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    if (items.length === 0) {
      return res.status(400).json({ error: 'La venta debe tener al menos un repuesto' });
    }

    const result = await db.transaction(async (trx) => {
      // Validate stock first
      for (const item of items) {
        const part = await trx('inventory').where({ id: String(item.id) }).first();
        const qty = Math.max(1, Number(item.qty) || 1);
        if (part && Number(part.stock) < qty) {
          const err = new Error(
            `Stock insuficiente para "${part.name}" (disponible: ${part.stock}, solicitado: ${qty})`
          );
          err.status = 400;
          throw err;
        }
      }

      const maxRow = await trx('sales').max('sale_number as maxNum').first();
      const saleNumber = Math.max(5000, Number(maxRow?.maxNum) || 5000) + 1;
      const saleId = 'sale-' + Date.now();
      const now = new Date();
      const openCash = await getOpenCashSession(trx);

      const saleRecord = {
        id: saleId,
        sale_number: saleNumber,
        sale_date: now,
        client_name: String(req.body.clientName || '').trim() || 'Cliente Mostrador',
        payment_method: String(req.body.paymentMethod || 'Efectivo'),
        cash_session_id: openCash ? openCash.id : null,
        total_amount: Number(req.body.totalAmount) || 0,
        is_cancelled: false,
        status: 'completada',
        created_at: now,
        updated_at: now
      };

      await trx('sales').insert(saleRecord);

      const saleItemRecords = [];
      for (const item of items) {
        const part = await trx('inventory').where({ id: String(item.id) }).first();
        const qty = Math.max(1, Number(item.qty) || 1);
        saleItemRecords.push({
          sale_id: saleId,
          part_id: String(item.id || ''),
          code: String(item.code || part?.code || ''),
          name: String(item.name || part?.name || ''),
          qty,
          price: Number(item.price) || 0,
          cost_price: Number(part?.cost_price) || 0
        });

        await adjustPartStock(trx, {
          partId: String(item.id),
          qtyChange: -qty,
          movementType: 'salida_venta',
          referenceType: 'sale',
          referenceId: saleId,
          note: `Venta Directa #${saleNumber}`,
          createdBy: req.user.email
        });
      }

      await trx('sale_items').insert(saleItemRecords);

      const [savedItems, inventoryRows, movementRows] = await Promise.all([
        trx('sale_items').where({ sale_id: saleId }).orderBy('id', 'asc'),
        trx('inventory').orderBy('created_at', 'desc'),
        trx('inventory_movements').orderBy('id', 'desc').limit(200)
      ]);

      return {
        sale: mapSale(saleRecord, savedItems),
        inventory: inventoryRows.map((r) => mapPart(r, { hideCosts: req.user.role !== 'admin' })),
        inventoryMovements: movementRows.map(mapMovement),
        currentCashSession: openCash ? await computeSessionTotals(trx, openCash) : null
      };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await db.transaction(async (trx) => {
      const sale = await trx('sales').where({ id }).first();
      if (!sale) return null;

      const items = await trx('sale_items').where({ sale_id: id }).orderBy('id', 'asc');

      if (!sale.is_cancelled) {
        const now = new Date();
        await trx('sales').where({ id }).update({
          is_cancelled: true,
          status: 'anulada',
          updated_at: now
        });

        for (const item of items) {
          await adjustPartStock(trx, {
            partId: item.part_id,
            qtyChange: Number(item.qty) || 1,
            movementType: 'devolucion_venta',
            referenceType: 'sale_cancel',
            referenceId: id,
            note: `Anulación Venta #${sale.sale_number}`,
            createdBy: req.user.email
          });
        }
      }

      const [updatedSale, inventoryRows, movementRows, openCash] = await Promise.all([
        trx('sales').where({ id }).first(),
        trx('inventory').orderBy('created_at', 'desc'),
        trx('inventory_movements').orderBy('id', 'desc').limit(200),
        getOpenCashSession(trx)
      ]);

      return {
        sale: mapSale(updatedSale, items),
        inventory: inventoryRows.map((r) => mapPart(r, { hideCosts: req.user.role !== 'admin' })),
        inventoryMovements: movementRows.map(mapMovement),
        currentCashSession: openCash ? await computeSessionTotals(trx, openCash) : null
      };
    });

    if (!result) {
      return res.status(404).json({ error: 'Venta no encontrada' });
    }
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

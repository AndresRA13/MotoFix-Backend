const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapPurchase, mapPart, mapMovement } = require('../utils/mappers');
const { adjustPartStock } = require('../services/kardexService');

const router = express.Router();
router.use(authenticateToken);

router.get('/', requireRoles('admin', 'recepcion'), async (_req, res, next) => {
  try {
    const [purchases, items] = await Promise.all([
      db('purchases').orderBy('purchase_date', 'desc').limit(100),
      db('purchase_items').orderBy('id', 'asc')
    ]);

    const itemsByPurchase = {};
    for (const item of items) {
      if (!itemsByPurchase[item.purchase_id]) itemsByPurchase[item.purchase_id] = [];
      itemsByPurchase[item.purchase_id].push(item);
    }

    res.json({
      purchases: purchases.map((p) => mapPurchase(p, itemsByPurchase[p.id] || []))
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    if (items.length === 0) {
      return res.status(400).json({ error: 'La compra debe incluir al menos un repuesto' });
    }

    const result = await db.transaction(async (trx) => {
      const purchaseId = 'pur_' + Date.now();
      const now = new Date();
      const totalAmount = items.reduce(
        (sum, item) => sum + (Number(item.qty) || 1) * (Number(item.unitCost) || 0),
        0
      );

      const purchaseRecord = {
        id: purchaseId,
        supplier_id: req.body.supplierId || null,
        invoice_number: String(req.body.invoiceNumber || '').trim(),
        purchase_date: req.body.purchaseDate ? new Date(req.body.purchaseDate) : now,
        total_amount: totalAmount,
        notes: String(req.body.notes || '').trim(),
        created_by: req.user.email,
        created_at: now
      };

      await trx('purchases').insert(purchaseRecord);

      const itemRecords = [];
      for (const item of items) {
        const part = await trx('inventory').where({ id: String(item.partId) }).first();
        if (!part) continue;

        const qty = Math.max(1, Number(item.qty) || 1);
        const unitCost = Number(item.unitCost) || Number(part.cost_price) || 0;

        itemRecords.push({
          purchase_id: purchaseId,
          part_id: part.id,
          code: part.code,
          name: part.name,
          qty,
          unit_cost: unitCost
        });

        await adjustPartStock(trx, {
          partId: part.id,
          qtyChange: qty,
          movementType: 'entrada_compra',
          unitCost,
          referenceType: 'purchase',
          referenceId: purchaseId,
          note: `Compra ${purchaseRecord.invoice_number || purchaseId}`,
          createdBy: req.user.email
        });
      }

      if (itemRecords.length > 0) {
        await trx('purchase_items').insert(itemRecords);
      }

      const [inventoryRows, movementRows] = await Promise.all([
        trx('inventory').orderBy('created_at', 'desc'),
        trx('inventory_movements').orderBy('id', 'desc').limit(200)
      ]);

      return {
        purchase: mapPurchase(purchaseRecord, itemRecords),
        inventory: inventoryRows.map((r) => mapPart(r, { hideCosts: req.user.role !== 'admin' })),
        inventoryMovements: movementRows.map(mapMovement)
      };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;


const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapSupplier } = require('../utils/mappers');

const router = express.Router();
router.use(authenticateToken);

router.get('/', async (_req, res, next) => {
  try {
    const rows = await db('suppliers').orderBy('name', 'asc');
    res.json({ suppliers: rows.map(mapSupplier) });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'El nombre del proveedor es obligatorio' });
    }

    const record = {
      id: 'sup_' + Date.now(),
      name,
      nit: String(req.body.nit || '').trim(),
      phone: String(req.body.phone || '').trim(),
      email: String(req.body.email || '').trim(),
      address: String(req.body.address || '').trim(),
      notes: String(req.body.notes || '').trim(),
      created_at: new Date(),
      updated_at: new Date()
    };

    await db('suppliers').insert(record);
    res.status(201).json({ supplier: mapSupplier(record) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await db('suppliers').where({ id }).first();
    if (!existing) {
      return res.status(404).json({ error: 'Proveedor no encontrado' });
    }

    const update = {
      name: String(req.body.name ?? existing.name).trim(),
      nit: String(req.body.nit ?? existing.nit ?? '').trim(),
      phone: String(req.body.phone ?? existing.phone ?? '').trim(),
      email: String(req.body.email ?? existing.email ?? '').trim(),
      address: String(req.body.address ?? existing.address ?? '').trim(),
      notes: String(req.body.notes ?? existing.notes ?? '').trim(),
      updated_at: new Date()
    };

    await db('suppliers').where({ id }).update(update);
    const updated = await db('suppliers').where({ id }).first();
    res.json({ supplier: mapSupplier(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const deleted = await db('suppliers').where({ id: req.params.id }).del();
    if (!deleted) {
      return res.status(404).json({ error: 'Proveedor no encontrado' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;


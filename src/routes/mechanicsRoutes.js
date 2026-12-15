const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapMechanic } = require('../utils/mappers');

const router = express.Router();
router.use(authenticateToken);

router.get('/', async (_req, res, next) => {
  try {
    const rows = await db('mechanics').orderBy('created_at', 'asc');
    res.json({ mechanics: rows.map(mapMechanic) });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'El nombre del mecánico es obligatorio' });
    }

    const record = {
      id: req.body.id ? String(req.body.id) : 'm_' + Date.now(),
      name,
      phone: String(req.body.phone || '').trim(),
      specialty: String(req.body.specialty || '').trim() || 'General',
      commission_rate:
        req.body.commissionRate !== undefined ? Number(req.body.commissionRate) : 40,
      created_at: new Date(),
      updated_at: new Date()
    };

    await db('mechanics').insert(record);
    res.status(201).json({ mechanic: mapMechanic(record) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await db('mechanics').where({ id }).first();
    if (!existing) {
      return res.status(404).json({ error: 'Mecánico no encontrado' });
    }

    const update = {
      name: String(req.body.name ?? existing.name).trim(),
      phone: String(req.body.phone ?? existing.phone ?? '').trim(),
      specialty: String(req.body.specialty ?? existing.specialty ?? 'General').trim() || 'General',
      commission_rate:
        req.body.commissionRate !== undefined
          ? Number(req.body.commissionRate)
          : existing.commission_rate,
      updated_at: new Date()
    };

    await db('mechanics').where({ id }).update(update);
    const updated = await db('mechanics').where({ id }).first();
    res.json({ mechanic: mapMechanic(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const deleted = await db('mechanics').where({ id: req.params.id }).del();
    if (!deleted) {
      return res.status(404).json({ error: 'Mecánico no encontrado' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

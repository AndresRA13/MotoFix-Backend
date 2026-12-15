const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapService } = require('../utils/mappers');

const router = express.Router();
router.use(authenticateToken);

router.get('/', async (_req, res, next) => {
  try {
    const rows = await db('services').orderBy('created_at', 'desc');
    res.json({ services: rows.map(mapService) });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'El nombre del servicio es obligatorio' });
    }

    const record = {
      id: req.body.id ? String(req.body.id) : 's_' + Date.now(),
      name,
      description: String(req.body.description || '').trim(),
      price: Number(req.body.price) || 0,
      created_at: new Date(),
      updated_at: new Date()
    };

    await db('services').insert(record);
    res.status(201).json({ service: mapService(record) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await db('services').where({ id }).first();
    if (!existing) {
      return res.status(404).json({ error: 'Servicio no encontrado' });
    }

    const update = {
      name: String(req.body.name ?? existing.name).trim(),
      description: String(req.body.description ?? existing.description ?? '').trim(),
      price: req.body.price !== undefined ? Number(req.body.price) : existing.price,
      updated_at: new Date()
    };

    await db('services').where({ id }).update(update);
    const updated = await db('services').where({ id }).first();
    res.json({ service: mapService(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const deleted = await db('services').where({ id: req.params.id }).del();
    if (!deleted) {
      return res.status(404).json({ error: 'Servicio no encontrado' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapClient, mapVehicle } = require('../utils/mappers');

const router = express.Router();
router.use(authenticateToken);

router.get('/', async (_req, res, next) => {
  try {
    const [clients, vehicles] = await Promise.all([
      db('clients').orderBy('created_at', 'asc'),
      db('vehicles').orderBy('created_at', 'asc')
    ]);
    res.json({
      clients: clients.map(mapClient),
      vehicles: vehicles.map(mapVehicle)
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'El nombre del cliente es obligatorio' });
    }

    const record = {
      id: 'c_' + Date.now(),
      name,
      phone: String(req.body.phone || '').trim(),
      document: String(req.body.document || '').trim(),
      email: String(req.body.email || '').trim(),
      created_at: new Date(),
      updated_at: new Date()
    };

    await db('clients').insert(record);
    res.status(201).json({ client: mapClient(record) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await db('clients').where({ id }).first();
    if (!existing) {
      return res.status(404).json({ error: 'Cliente no encontrado' });
    }

    const update = {
      name: String(req.body.name ?? existing.name).trim(),
      phone: String(req.body.phone ?? existing.phone ?? '').trim(),
      document: String(req.body.document ?? existing.document ?? '').trim(),
      email: String(req.body.email ?? existing.email ?? '').trim(),
      updated_at: new Date()
    };

    await db('clients').where({ id }).update(update);
    const updated = await db('clients').where({ id }).first();
    res.json({ client: mapClient(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/vehicles', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const clientId = String(req.body.clientId || '').trim();
    const plate = String(req.body.plate || '').trim().toUpperCase();
    if (!clientId || !plate) {
      return res.status(400).json({ error: 'Cliente y placa son obligatorios' });
    }

    const existingPlate = await db('vehicles').whereRaw('UPPER(plate) = ?', [plate]).first();
    if (existingPlate) {
      return res.status(409).json({ error: `La placa ${plate} ya está registrada` });
    }

    const record = {
      id: 'v_' + Date.now(),
      client_id: clientId,
      plate,
      brand: String(req.body.brand || '').trim(),
      model: String(req.body.model || '').trim(),
      cylinder: String(req.body.cylinder || '').trim(),
      year: String(req.body.year || '').trim(),
      color: String(req.body.color || '').trim(),
      km: Number(req.body.km) || 0,
      fuel_level: String(req.body.fuelLevel || '1/2'),
      created_at: new Date(),
      updated_at: new Date()
    };

    await db('vehicles').insert(record);
    res.status(201).json({ vehicle: mapVehicle(record) });
  } catch (err) {
    next(err);
  }
});

router.put('/vehicles/:id', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await db('vehicles').where({ id }).first();
    if (!existing) {
      return res.status(404).json({ error: 'Vehículo no encontrado' });
    }

    const update = {
      plate: String(req.body.plate ?? existing.plate).trim().toUpperCase(),
      brand: String(req.body.brand ?? existing.brand ?? '').trim(),
      model: String(req.body.model ?? existing.model ?? '').trim(),
      cylinder: String(req.body.cylinder ?? existing.cylinder ?? '').trim(),
      year: String(req.body.year ?? existing.year ?? '').trim(),
      color: String(req.body.color ?? existing.color ?? '').trim(),
      km: req.body.km !== undefined ? Number(req.body.km) || 0 : existing.km,
      fuel_level: String(req.body.fuelLevel ?? existing.fuel_level ?? '1/2'),
      updated_at: new Date()
    };

    await db('vehicles').where({ id }).update(update);
    const updated = await db('vehicles').where({ id }).first();
    res.json({ vehicle: mapVehicle(updated) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;


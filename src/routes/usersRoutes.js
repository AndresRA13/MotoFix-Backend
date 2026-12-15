const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapUser } = require('../utils/mappers');

const router = express.Router();
router.use(authenticateToken, requireRoles('admin'));

const VALID_ROLES = ['admin', 'recepcion', 'mecanico'];

router.get('/', async (_req, res, next) => {
  try {
    const rows = await db('users').orderBy('created_at', 'asc');
    res.json({ users: rows.map(mapUser) });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const name = String(req.body.name || '').trim() || email.split('@')[0];
    const role = VALID_ROLES.includes(req.body.role) ? req.body.role : 'recepcion';
    const mechanicId = req.body.mechanicId ? String(req.body.mechanicId) : null;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Correo electrónico inválido' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const existing = await db('users').where({ email }).first();
    if (existing) {
      return res.status(409).json({ error: 'Ya existe un usuario con este correo' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const record = {
      id: 'u_' + Date.now(),
      email,
      password_hash,
      name,
      role,
      mechanic_id: role === 'mecanico' ? mechanicId : null,
      is_active: true,
      created_at: new Date(),
      updated_at: new Date()
    };

    await db('users').insert(record);
    res.status(201).json({ user: mapUser(record) });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await db('users').where({ id }).first();
    if (!existing) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const nextRole = VALID_ROLES.includes(req.body.role) ? req.body.role : existing.role;
    const update = {
      name: String(req.body.name ?? existing.name ?? '').trim(),
      role: nextRole,
      mechanic_id:
        nextRole === 'mecanico'
          ? req.body.mechanicId !== undefined
            ? req.body.mechanicId || null
            : existing.mechanic_id
          : null,
      is_active: req.body.isActive !== undefined ? Boolean(req.body.isActive) : existing.is_active,
      updated_at: new Date()
    };

    if (req.body.password && String(req.body.password).length >= 6) {
      update.password_hash = await bcrypt.hash(String(req.body.password), 10);
    }

    await db('users').where({ id }).update(update);
    const updated = await db('users').where({ id }).first();
    res.json({ user: mapUser(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'No puedes eliminar tu propio usuario activo' });
    }
    const deleted = await db('users').where({ id: req.params.id }).del();
    if (!deleted) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;


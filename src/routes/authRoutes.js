const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { authenticateToken, JWT_SECRET } = require('../middleware/auth');
const { mapUser } = require('../utils/mappers');

const router = express.Router();
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mechanicId: user.mechanicId || null
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

router.get('/setup-status', async (_req, res, next) => {
  try {
    const countRow = await db('users').count('id as total').first();
    res.json({ hasUsers: Number(countRow?.total || 0) > 0 });
  } catch (err) {
    next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const countRow = await db('users').count('id as total').first();
    if (Number(countRow?.total || 0) > 0) {
      return res.status(403).json({
        error: 'El registro público está deshabilitado. Un administrador debe crear tu usuario.'
      });
    }

    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const name = String(req.body.name || '').trim() || email.split('@')[0];

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'El correo electrónico no es válido' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const existing = await db('users').where({ email }).first();
    if (existing) {
      return res.status(409).json({ error: 'El correo electrónico ya está registrado' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const userRecord = {
      id: 'u_' + Date.now(),
      email,
      password_hash,
      name,
      role: 'admin',
      is_active: true,
      created_at: new Date(),
      updated_at: new Date()
    };

    await db('users').insert(userRecord);
    const publicUser = mapUser(userRecord);
    const token = signToken(publicUser);

    return res.status(201).json({ token, user: publicUser });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'El formato del correo es inválido' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Ingresa tu contraseña' });
    }

    const user = await db('users').where({ email }).first();
    if (!user) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    }
    if (!user.is_active) {
      return res.status(403).json({ error: 'Tu usuario está desactivado. Contacta al administrador.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    }

    const publicUser = mapUser(user);
    const token = signToken(publicUser);

    return res.json({ token, user: publicUser });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authenticateToken, async (req, res) => {
  res.json({ user: req.user });
});

router.post('/logout', authenticateToken, (_req, res) => {
  res.json({ success: true });
});

module.exports = router;

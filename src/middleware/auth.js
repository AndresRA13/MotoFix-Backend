const jwt = require('jsonwebtoken');
const db = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'motofix_pro_dev_secret';

async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token de autenticación requerido' });
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const userRow = await db('users')
      .select('id', 'email', 'name', 'role', 'mechanic_id', 'is_active')
      .where({ id: payload.id })
      .first();

    if (!userRow || !userRow.is_active) {
      return res.status(401).json({ error: 'Usuario inactivo o no encontrado' });
    }

    req.user = {
      id: userRow.id,
      email: userRow.email,
      name: userRow.name,
      role: userRow.role,
      mechanicId: userRow.mechanic_id || null
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Sesión inválida o expirada' });
  }
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Acceso denegado: requiere rol ${roles.join(' o ')}`
      });
    }
    return next();
  };
}

module.exports = {
  authenticateToken,
  requireRoles,
  JWT_SECRET
};

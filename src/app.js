const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const usersRoutes = require('./routes/usersRoutes');
const dataRoutes = require('./routes/dataRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const mechanicsRoutes = require('./routes/mechanicsRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const servicesRoutes = require('./routes/servicesRoutes');
const clientsRoutes = require('./routes/clientsRoutes');
const suppliersRoutes = require('./routes/suppliersRoutes');
const purchasesRoutes = require('./routes/purchasesRoutes');
const cashRegisterRoutes = require('./routes/cashRegisterRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const workOrdersRoutes = require('./routes/workOrdersRoutes');
const salesRoutes = require('./routes/salesRoutes');
const publicRoutes = require('./routes/publicRoutes');

const app = express();
app.set('trust proxy', 1);

const isProd = process.env.NODE_ENV === 'production';
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      if (!isProd) {
        return callback(null, true);
      }
      return callback(new Error(`Origen no permitido por CORS: ${origin}`));
    },
    credentials: true
  })
);

app.use(express.json({ limit: '15mb' }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/api/health', async (_req, res) => {
  try {
    await db.raw('SELECT 1');
    res.json({ ok: true, service: 'motofix-backend', db: 'connected' });
  } catch (err) {
    res.status(500).json({ ok: false, service: 'motofix-backend', db: 'error', error: err.message });
  }
});

app.use('/api/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/data', dataRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/mechanics', mechanicsRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/suppliers', suppliersRoutes);
app.use('/api/purchases', purchasesRoutes);
app.use('/api/cash-register', cashRegisterRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/work-orders', workOrdersRoutes);
app.use('/api/sales', salesRoutes);

app.use((req, res) => {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Error interno del servidor'
  });
});

module.exports = app;

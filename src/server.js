require('dotenv').config();
const app = require('./app');
const db = require('./config/db');

const PORT = Number(process.env.PORT) || 3000;

async function start() {
  try {
    await db.raw('SELECT 1');
    console.log(
      `[DB] Conectado a MySQL (${process.env.DB_HOST || '127.0.0.1'}:${process.env.DB_PORT || 3307}/${process.env.DB_NAME || 'motofix_db'})`
    );
  } catch (err) {
    console.warn('[DB] Advertencia al iniciar: no se pudo conectar a MySQL todavía:', err.message);
  }

  app.listen(PORT, () => {
    console.log(`[API] MotoFix Pro Backend escuchando en http://localhost:${PORT}`);
  });
}

start();


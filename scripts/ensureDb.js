require('dotenv').config();
const mysql = require('mysql2/promise');

async function ensureDatabase() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT) || 3307;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'motofix_db';

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    console.log(`Base de datos '${dbName}' verificada/creada en ${host}:${port}`);
  } finally {
    await connection.end();
  }
}

ensureDatabase()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error al verificar/crear la base de datos MySQL:', err.message);
    process.exit(1);
  });


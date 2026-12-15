require('dotenv').config();

function buildConnectionConfig() {
  const urlString = process.env.DATABASE_URL || process.env.MYSQL_URL;
  const sslEnabled = String(process.env.DB_SSL || '').toLowerCase() === 'true';

  if (urlString) {
    const parsed = new URL(urlString);
    return {
      host: parsed.hostname,
      port: Number(parsed.port) || 3306,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, ''),
      charset: 'utf8mb4',
      timezone: 'Z',
      decimalNumbers: true,
      ...(sslEnabled ? { ssl: { rejectUnauthorized: false } } : {})
    };
  }

  return {
    host: process.env.DB_HOST || process.env.MYSQLHOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT) || 3307,
    user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password: process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? '',
    database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'motofix_db',
    charset: 'utf8mb4',
    timezone: 'Z',
    decimalNumbers: true,
    ...(sslEnabled ? { ssl: { rejectUnauthorized: false } } : {})
  };
}

const connectionConfig = buildConnectionConfig();

module.exports = {
  development: {
    client: 'mysql2',
    connection: connectionConfig,
    pool: { min: 2, max: 10 },
    migrations: {
      directory: './src/db/migrations',
      tableName: 'knex_migrations'
    },
    seeds: {
      directory: './src/db/seeds'
    }
  },

  production: {
    client: 'mysql2',
    connection: connectionConfig,
    pool: { min: 2, max: 15 },
    migrations: {
      directory: './src/db/migrations',
      tableName: 'knex_migrations'
    },
    seeds: {
      directory: './src/db/seeds'
    }
  }
};

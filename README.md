# 🛠️ MotoFix Pro — Backend API (Node.js + Express + MySQL + Knex)

API RESTful y capa de persistencia en MySQL para **MotoFix Pro**, con migraciones versionadas en Knex, autenticación JWT, control de acceso por roles (`admin`, `recepcion`, `mecanico`), transacciones ACID para inventario/Kardex, caja diaria, abonos, compras a proveedores, cálculo de utilidad neta y portal público de seguimiento.

---

## ⚙️ Stack

- **Runtime & Framework:** Node.js + Express 5
- **Base de Datos:** MySQL / MariaDB (`mysql2`)
- **Migraciones & Query Builder:** Knex 3
- **Seguridad:** `bcryptjs` + `jsonwebtoken` + CORS configurable por entorno

---

## 📦 Variables de Entorno (`.env`)

Usa `.env.example` como plantilla:

```env
PORT=3000
NODE_ENV=development

DB_HOST=127.0.0.1
DB_PORT=3307
DB_USER=root
DB_PASSWORD=
DB_NAME=motofix_db
# En producción (Railway / Aiven / TiDB):
# MYSQL_URL=mysql://user:pass@host:3306/db
# DB_SSL=true

JWT_SECRET=tu_clave_secreta
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:5173
```

---

## 🗄️ Migraciones y Seeds

Las migraciones viven en `src/db/migrations/` (13 migraciones incrementales que crean `users`, `settings` con `logo_url`, `mechanics`, `inventory`, `services`, `clients`, `vehicles`, `work_orders`, `work_order_items`, `work_order_photos`, `work_order_logs`, `work_order_payments`, `sales`, `sale_items`, `cash_sessions`, `expenses`, `suppliers`, `purchases`, `purchase_items` e `inventory_movements`).

```bash
npm run migrate          # Verifica/crea DB y ejecuta migraciones pendientes
npm run migrate:prod     # Solo ejecuta migraciones (ideal para Railway/cloud)
npm run migrate:status   # Ver estado de migraciones
npm run migrate:rollback # Revertir último batch
npm run seed             # Cargar usuario admin@motofix.com / admin123 y datos demo
npm run db:setup         # migrate + seed
```

---

## 🌐 Principales Endpoints

- `GET /api/health` — Estado de API y conexión a MySQL.
- **Públicos:** `GET /api/public/branding`, `GET /api/public/track?plate=...&code=...`
- **Auth & Usuarios:** `GET /api/auth/setup-status`, `POST /api/auth/login`, `POST /api/auth/register` (solo primer usuario), `GET /api/auth/me`, CRUD `/api/users` (`admin`).
- **Bootstrap & Backup:** `GET /api/data/bootstrap`, `POST /api/data/reset-demo`, `POST /api/data/import`.
- **Taller y Órdenes:** CRUD `/api/mechanics`, `/api/services`, `/api/clients`, `/api/clients/vehicles`, `/api/work-orders` (`POST /full`, `PATCH /:id/status`, `PATCH /:id/approval`, `POST /:id/payments`, `POST /:id/photos`, `POST /:id/warranty`, `POST /:id/cancel`, `DELETE /:id`).
- **Inventario, Kardex y Compras:** `/api/inventory` (`GET /movements`, `POST /:id/adjust`), `/api/suppliers`, `/api/purchases`.
- **POS, Caja, Gastos y Reportes:** `/api/sales`, `/api/cash-register` (`/current`, `/history`, `/open`, `/close`, `/expenses`), `GET /api/reports/summary`.

---

## 🧪 Pruebas Automatizadas

```bash
npm test
```

Ejecuta `tests/api.test.js` con el runner nativo `node --test` contra MySQL real (auth, bloqueo de registro público, roles, apertura/gastos/cierre de caja, abonos, Kardex, compras, comisiones y logotipo configurable).

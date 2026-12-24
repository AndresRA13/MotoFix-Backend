# ⚙️ NexStore / MotoFix — Backend REST API (Node.js + Express 5 + MySQL + Knex)

![Node.js](https://img.shields.io/badge/Node.js-Express_5.2-339933?logo=nodedotjs&style=flat-square)
![MySQL](https://img.shields.io/badge/MySQL-mysql2_3.26-4479A1?logo=mysql&style=flat-square)
![Knex](https://img.shields.io/badge/Knex-3.3_Migrations-E16426?style=flat-square)
![JWT](https://img.shields.io/badge/Auth-JWT_%2B_bcryptjs-000000?style=flat-square)

API RESTful y capa de persistencia relacional en **MySQL / MariaDB** para la gestión integral de talleres de motocicletas y venta de repuestos. Implementa migraciones incrementales con **Knex**, transacciones ACID para inventario y caja, autenticación **JWT**, control de acceso por roles (**RBAC**), trazabilidad completa en **Kardex**, liquidación de comisiones, cálculo de utilidad neta real y almacenamiento de archivos multimedia.

---

## 1. Arquitectura Técnica del Backend

```mermaid
flowchart LR
    Client["Cliente Web / PWA (Vercel / Local)"] -->|"HTTPS JSON + Bearer JWT"| Express["Express 5 App (src/app.js)"]

    subgraph Middlewares["Capa de Seguridad y Parsing"]
        CORS["CORS (CORS_ORIGIN en Prod)"]
        JSON["express.json (limit 15mb)"]
        Static["/uploads Static Files"]
        Auth["authenticateToken (JWT + DB check)"]
        RBAC["requireRoles('admin', 'recepcion', 'mecanico')"]
    end

    subgraph Routes["Enrutadores REST (/api/*)"]
        RAuth["/auth & /users"]
        RPub["/public (Sin JWT)"]
        RData["/data & /settings"]
        ROrders["/work-orders"]
        RPos["/sales & /cash-register"]
        RInv["/inventory, /suppliers & /purchases"]
        RCatalog["/clients, /mechanics & /services"]
        RRep["/reports"]
    end

    subgraph Services["Servicios de Dominio"]
        SBoot["bootstrapService.js"]
        SKardex["kardexService.js"]
        SCash["cashService.js"]
        Map["mappers.js (snake_case <-> camelCase)"]
    end

    subgraph Storage["Persistencia"]
        Knex["Knex 3.3 Query Builder + Pool"]
        MySQL[("MySQL / MariaDB (19 tablas)")]
        Disk[("Disco /uploads (branding y fotos)")]
    end

    Express --> Middlewares --> Routes --> Services --> Knex --> MySQL
    Routes --> Disk
```

---

## 2. Modelo Entidad-Relación (Base de Datos MySQL)

```mermaid
erDiagram
    users {
        string id PK
        string email UK
        string password_hash
        string name
        string role
        string mechanic_id FK
        boolean is_active
    }
    mechanics {
        string id PK
        string name
        string phone
        string specialty
        decimal commission_rate
    }
    clients {
        string id PK
        string document
        string name
        string phone
        string email
    }
    vehicles {
        string id PK
        string client_id FK
        string plate UK
        string brand
        string model
        string cylinder
        int km
        string fuel_level
    }
    work_orders {
        string id PK
        int order_number
        string tracking_code
        string parent_order_id FK
        string client_id FK
        string vehicle_id FK
        string mechanic_id FK
        string status
        string approval_status
        int warranty_days
        decimal total_amount
        decimal paid_amount
        boolean is_paid
        string cash_session_id FK
    }
    work_order_items {
        int id PK
        string work_order_id FK
        string item_type
        string item_ref_id
        string name
        int qty
        decimal price
        decimal cost_price
    }
    work_order_photos {
        string id PK
        string work_order_id FK
        string stage
        string file_path
        string caption
    }
    work_order_logs {
        int id PK
        string work_order_id FK
        string from_status
        string to_status
        string note
        string changed_by
    }
    work_order_payments {
        string id PK
        string work_order_id FK
        string cash_session_id FK
        decimal amount
        string payment_method
    }
    inventory {
        string id PK
        string code
        string name
        string category
        int stock
        int min_stock
        decimal cost_price
        decimal sell_price
    }
    inventory_movements {
        int id PK
        string part_id FK
        string movement_type
        int qty_change
        int stock_before
        int stock_after
        string reference_type
        string reference_id
    }
    suppliers {
        string id PK
        string name
        string nit
        string phone
    }
    purchases {
        string id PK
        string supplier_id FK
        string invoice_number
        decimal total_amount
    }
    purchase_items {
        int id PK
        string purchase_id FK
        string part_id FK
        int qty
        decimal unit_cost
    }
    sales {
        string id PK
        int sale_number
        string client_name
        string payment_method
        decimal total_amount
        boolean is_cancelled
        string cash_session_id FK
    }
    sale_items {
        int id PK
        string sale_id FK
        string part_id FK
        int qty
        decimal price
        decimal cost_price
    }
    cash_sessions {
        string id PK
        string opened_by
        string closed_by
        decimal opening_amount
        decimal expected_cash
        decimal counted_cash
        decimal difference
        string status
    }
    expenses {
        string id PK
        string cash_session_id FK
        string category
        string description
        decimal amount
        string payment_method
    }
    settings {
        int id PK
        string name
        string nit
        string currency
        string logo_url
    }

    mechanics ||--o{ users : "vincula"
    clients ||--o{ vehicles : "posee"
    clients ||--o{ work_orders : "solicita"
    vehicles ||--o{ work_orders : "ingresa"
    mechanics ||--o{ work_orders : "atiende"
    work_orders ||--o{ work_order_items : "contiene"
    work_orders ||--o{ work_order_photos : "evidencia"
    work_orders ||--o{ work_order_logs : "registra"
    work_orders ||--o{ work_order_payments : "recibe"
    cash_sessions ||--o{ work_order_payments : "arquea"
    cash_sessions ||--o{ sales : "arquea"
    cash_sessions ||--o{ expenses : "egresa"
    sales ||--o{ sale_items : "detalla"
    inventory ||--o{ inventory_movements : "traza"
    suppliers ||--o{ purchases : "provee"
    purchases ||--o{ purchase_items : "incluye"
```

---

## 3. Flujo de Transacciones ACID (Órdenes, Inventario y Caja)

```mermaid
sequenceDiagram
    autonumber
    actor R as Recepción / Admin
    participant API as workOrdersRoutes.js
    participant TRX as Knex Transaction (MySQL)
    participant K as kardexService.js
    participant C as cashService.js

    R->>API: PATCH /api/work-orders/:id/status (status: "entregada")
    API->>TRX: Inicia transacción ACID
    TRX->>C: Verifica sesión de caja abierta (si aplica)
    TRX->>K: Descuenta stock de repuestos en inventory y registra salida_orden en inventory_movements
    TRX->>TRX: Registra saldo restante en work_order_payments
    TRX->>TRX: Marca is_paid=true, paid_amount=total, delivery_date, next_service_km/date
    TRX->>TRX: Inserta traza en work_order_logs
    TRX-->>API: Commit exitoso
    API-->>R: 200 OK { workOrder, inventory, inventoryMovements, currentCashSession }
```

---

## 4. Seguridad de Base de Datos y API

| Mecanismo | Implementación Técnica Verificada |
| :--- | :--- |
| **Prevención de SQL Injection** | Todas las operaciones usan **Knex.js** con consultas parametrizadas. Las cláusulas `whereRaw`/`andWhereRaw` (`UPPER(plate) = ?`) enlazan valores mediante array de parámetros (`[plate]`). |
| **Autenticación Stateless + Estado Vivo** | JWT firmado con `jsonwebtoken` + validación en tiempo real contra MySQL (`users.is_active`) en `authenticateToken`. |
| **RBAC en Middleware y Datos** | `requireRoles(...)` protege endpoints críticos. `bootstrapService.js` oculta `cost_price` para `recepcion`/`mecanico` y excluye finanzas/ventas/gastos para `mecanico`. |
| **Hash de Contraseñas** | `bcryptjs` con factor de costo `10` (`password_hash`). |
| **Bloqueo de Registro Público** | `POST /api/auth/register` solo permite crear al primer usuario administrador cuando `COUNT(users) = 0`; luego responde `403`. |
| **Seguimiento Público Aislado** | `GET /api/public/track` exige coincidencia exacta `plate` + `tracking_code` y omite datos personales del cliente o costos internos. |
| **CORS & SSL** | `CORS_ORIGIN` validado estrictamente cuando `NODE_ENV=production`; soporte TLS hacia MySQL cloud con `DB_SSL=true`. |

> **Recomendación para despliegue productivo:** Define siempre un `JWT_SECRET` robusto en las variables de entorno (evitando usar el valor de desarrollo por defecto) y configura `CORS_ORIGIN` con la URL exacta del frontend en Vercel.

---

## 5. Migraciones Incrementales de Base de Datos

Las 13 migraciones en `src/db/migrations/` construyen y evolucionan el esquema:

1. `202612140001_create_users_table.js` — Usuarios y credenciales.
2. `202612140002_create_settings_table.js` — Configuración del taller y moneda.
3. `202612140003_create_catalog_tables.js` — Mecánicos, inventario de repuestos y servicios.
4. `202612140004_create_clients_and_vehicles_tables.js` — Clientes y motocicletas por placa.
5. `202612140005_create_work_orders_tables.js` — Órdenes de trabajo e ítems.
6. `202612140006_create_sales_tables.js` — Ventas directas POS e ítems.
7. `202612140007_enhance_users_and_mechanics.js` — `is_active`, vínculo `mechanic_id` y `commission_rate`.
8. `202612140008_enhance_orders_and_items.js` — `tracking_code`, `approval_status`, `warranty_days`, `parent_order_id`, `paid_amount`, snapshot `cost_price`.
9. `202612140009_create_order_photos_and_logs.js` — Evidencia fotográfica y bitácora de estados.
10. `202612140010_create_cash_expenses_and_payments.js` — Sesiones de caja, gastos y abonos parciales.
11. `202612140011_create_suppliers_purchases_kardex.js` — Proveedores, facturas de compra y `inventory_movements`.
12. `202612140012_add_cash_session_to_sales.js` — Vínculo de ventas POS con turno de caja.
13. `202612140013_add_logo_to_settings.js` — Columna `logo_url` para logotipo configurable.

---

## 6. Catálogo Completo de Endpoints REST (`/api`)

| Grupo | Endpoints Principales | Roles Permitidos |
| :--- | :--- | :--- |
| **Salud** | `GET /api/health` | Público |
| **Público** | `GET /api/public/branding`, `GET /api/public/track?plate=&code=` | Público |
| **Auth** | `GET /setup-status`, `POST /register` *(1er usuario)*, `POST /login`, `GET /me`, `POST /logout` | Público / Autenticado |
| **Usuarios** | `GET /users`, `POST /users`, `PUT /users/:id`, `DELETE /users/:id` | `admin` |
| **Datos / Backup** | `GET /data/bootstrap`, `POST /data/reset-demo`, `POST /data/import` | Autenticado (`reset`/`import`: `admin`) |
| **Configuración** | `GET /settings`, `PUT /settings`, `POST /settings/logo`, `DELETE /settings/logo` | `GET`: Autenticado · Edición: `admin` |
| **Órdenes** | `GET /work-orders`, `POST /work-orders/full`, `PATCH /:id/status`, `PATCH /:id/approval`, `POST /:id/payments`, `POST /:id/photos`, `DELETE /:id/photos/:photoId`, `POST /:id/warranty`, `POST /:id/cancel`, `DELETE /:id` | Según operación (`admin`, `recepcion`, `mecanico`) |
| **Inventario & Compras** | `GET/POST/PUT/DELETE /inventory`, `GET /inventory/movements`, `POST /inventory/:id/adjust`, `/suppliers`, `/purchases` | Lectura: Todos · Edición/Kardex/Compras: `admin`, `recepcion` · Borrado: `admin` |
| **Servicios, Clientes & Mecánicos** | CRUD `/services`, `/clients`, `/clients/vehicles`, `/mechanics` | Lectura: Todos · Edición: `admin`, `recepcion` |
| **POS & Caja** | `GET/POST /sales`, `POST /sales/:id/cancel`, `GET /cash-register/current`, `GET /cash-register/history`, `POST /open`, `POST /close`, `GET/POST/DELETE /cash-register/expenses` | `admin`, `recepcion` *(borrar gasto: `admin`)* |
| **Reportes** | `GET /reports/summary?from=YYYY-MM-DD&to=YYYY-MM-DD` | `admin` |

---

## 7. Variables de Entorno, Scripts y Despliegue

### Variables de Entorno (`.env.example`)

```env
PORT=3000
NODE_ENV=development

# MySQL local (XAMPP)
DB_HOST=127.0.0.1
DB_PORT=3307
DB_USER=root
DB_PASSWORD=
DB_NAME=motofix_db

# Alternativa Cloud (Railway / Aiven / TiDB)
# MYSQL_URL=mysql://user:pass@host:3306/db
# DB_SSL=true

JWT_SECRET=tu_clave_secreta_segura
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:5173
```

### Scripts de NPM

```bash
npm run db:ensure      # Crea la base de datos en MySQL si no existe
npm run migrate        # Asegura BD + ejecuta migraciones Knex pendientes
npm run migrate:prod   # Ejecuta migraciones en producción (sin ensureDb)
npm run migrate:status # Consulta estado de cada migración
npm run seed           # Carga usuario admin@motofix.com / admin123 y datos demo
npm run db:setup       # migrate + seed
npm run dev            # Inicia servidor con nodemon en desarrollo
npm run start:prod     # knex migrate:latest && node src/server.js
npm test               # Ejecuta suite de pruebas (node --test tests/*.test.js)
```

### Despliegue en Railway
1. Crear proyecto con **MySQL** + servicio conectado a este repositorio.
2. Variables: `NODE_ENV=production`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `MYSQL_URL=${{MySQL.MYSQL_URL}}`, `CORS_ORIGIN=https://tu-frontend.vercel.app`.
3. Start Command: `npm run start:prod`.
4. Montar un **Volume** en `/app/uploads` para persistir logotipos (`uploads/branding`) y fotografías de órdenes (`uploads/orders`).

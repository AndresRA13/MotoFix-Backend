const bcrypt = require('bcryptjs');

const DEFAULT_SETTINGS = {
  id: 1,
  name: 'MotoFix Pro - Taller & Repuestos',
  nit: '900.854.120-4',
  phone: '+57 300 456 7890',
  address: 'Av. Principal #45-12, Sector Taller',
  currency: '$',
  invoice_footer: '¡Gracias por confiar en MotoFix Pro! Garantía de 30 días en mano de obra.',
  logo_url: ''
};

const DEFAULT_MECHANICS = [
  { id: 'm1', name: 'Carlos Mecánico', phone: '310 111 2233', specialty: 'Motor y Transmisión', commission_rate: 45 },
  { id: 'm2', name: 'Andrés Técnico', phone: '315 444 5566', specialty: 'Electricidad e Inyección', commission_rate: 40 },
  { id: 'm3', name: 'Taller General', phone: '-', specialty: 'Mantenimiento Básico', commission_rate: 30 }
];

const DEFAULT_INVENTORY = [
  { id: 'p1', code: 'ACE-4T-10W40', name: 'Aceite Semi-Sintético 4T 10W-40 (1L)', category: 'Lubricantes', stock: 18, min_stock: 5, cost_price: 22000, sell_price: 35000 },
  { id: 'p2', code: 'PAS-FRE-DEL', name: 'Pastillas de Freno Delanteras Sinterizadas', category: 'Frenos', stock: 8, min_stock: 3, cost_price: 18000, sell_price: 32000 },
  { id: 'p3', code: 'KIT-ARR-428', name: 'Kit de Arrastre Reforzado 428H', category: 'Transmisión', stock: 3, min_stock: 4, cost_price: 65000, sell_price: 98000 },
  { id: 'p4', code: 'BUJ-NGK-CPR8', name: 'Bujía NGK CPR8EA-9', category: 'Encendido', stock: 25, min_stock: 6, cost_price: 9000, sell_price: 16000 },
  { id: 'p5', code: 'FIL-AIR-NS200', name: 'Filtro de Aire Pulsar NS200', category: 'Filtros', stock: 2, min_stock: 4, cost_price: 15000, sell_price: 28000 },
  { id: 'p6', code: 'LLA-DEL-9090', name: 'Pneu / Llanta 90/90-17 Sellomatic', category: 'Llantas', stock: 4, min_stock: 2, cost_price: 95000, sell_price: 145000 },
  { id: 'p7', code: 'GUA-EMB-GEN', name: 'Guaya de Embrague Universal', category: 'Guayas', stock: 12, min_stock: 5, cost_price: 6000, sell_price: 14000 }
];

const DEFAULT_SERVICES = [
  { id: 's1', name: 'Mantenimiento General Preventivo', description: 'Revisión de frenos, guayas, ajuste de cadena, limpieza de filtro y escaneo general', price: 65000 },
  { id: 's2', name: 'Cambio de Aceite y Filtro', description: 'Mano de obra para cambio de lubricante y filtro', price: 15000 },
  { id: 's3', name: 'Sincronización de Inyección/Carburación', description: 'Limpieza de cuerpo de aceleración / carburador y ajuste de ralentí', price: 50000 },
  { id: 's4', name: 'Cambio de Kit de Arrastre', description: 'Desmontaje y montaje de piñón, catalina y cadena nueva', price: 35000 },
  { id: 's5', name: 'Cambio de Pastillas / Bandas de Freno', description: 'Limpieza de mordaza y cambio de pastillas delanteras o traseras', price: 18000 },
  { id: 's6', name: 'Montaje y Balanceo de Llanta', description: 'Cambio de neumático / sello sellomatic', price: 20000 }
];

const DEFAULT_CLIENTS = [
  { id: 'c1', name: 'Juan Carlos Pérez', phone: '310 987 6543', document: '1020456789', email: 'juan.perez@gmail.com' },
  { id: 'c2', name: 'María Fernanda Gómez', phone: '315 456 1234', document: '52890123', email: 'mafe.gomez@hotmail.com' },
  { id: 'c3', name: 'Roberto Silva', phone: '320 112 3344', document: '80123456', email: 'roberto.silva@yahoo.com' }
];

const DEFAULT_VEHICLES = [
  { id: 'v1', client_id: 'c1', plate: 'XYZ-78E', brand: 'Yamaha', model: 'FZ 250', cylinder: '250 cc', year: '2022', color: 'Azul Mate', km: 18450, fuel_level: '1/2' },
  { id: 'v2', client_id: 'c2', plate: 'ABC-12F', brand: 'Bajaj', model: 'Pulsar NS 200', cylinder: '200 cc', year: '2021', color: 'Negro Rojo', km: 24100, fuel_level: '3/4' },
  { id: 'v3', client_id: 'c3', plate: 'MOT-99G', brand: 'Honda', model: 'XR 150L', cylinder: '150 cc', year: '2023', color: 'Blanco', km: 8900, fuel_level: 'Reserva' }
];

const DEFAULT_SUPPLIERS = [
  { id: 'sup1', name: 'Distribuidora MotoPartes Colombia', nit: '800.123.456-7', phone: '310 555 0199', email: 'ventas@motopartes.co', address: 'Zona Industrial Calle 13 #22-10', notes: 'Lubricantes, filtros y kits de arrastre' },
  { id: 'sup2', name: 'Importadora Frenos & Llantas S.A.S', nit: '901.445.890-1', phone: '318 777 3210', email: 'pedidos@frenosyllantas.com', address: 'Av. Caracas #17-45', notes: 'Pastillas, bandas y llantas sellomatic' }
];

function getDefaultWorkOrders() {
  const now = Date.now();
  return [
    {
      order: {
        id: 'ot-1001',
        order_number: 1001,
        vehicle_id: 'v1',
        client_id: 'c1',
        mechanic_id: 'm1',
        mechanic_name: 'Carlos Mecánico',
        status: 'reparacion',
        approval_status: 'aprobada',
        tracking_code: 'MF-1001',
        warranty_days: 30,
        entry_date: new Date(now - 86400000 * 2),
        delivery_date: new Date(now + 86400000),
        issue_description: 'El cliente reporta ruido en el kit de arrastre y freno delantero chillando.',
        visual_check: JSON.stringify({ casco: true, espejos: true, rayones: true, luces: true, aceiteOk: true }),
        total_amount: 165000,
        paid_amount: 0,
        payment_method: 'Efectivo',
        is_paid: false
      },
      items: [
        { work_order_id: 'ot-1001', item_type: 'part', item_ref_id: 'p3', name: 'Kit de Arrastre Reforzado 428H', qty: 1, price: 98000, cost_price: 65000 },
        { work_order_id: 'ot-1001', item_type: 'part', item_ref_id: 'p2', name: 'Pastillas de Freno Delanteras Sinterizadas', qty: 1, price: 32000, cost_price: 18000 },
        { work_order_id: 'ot-1001', item_type: 'service', item_ref_id: 's4', name: 'Cambio de Kit de Arrastre', qty: 1, price: 35000, cost_price: 0 }
      ],
      logs: [
        { work_order_id: 'ot-1001', from_status: null, to_status: 'recibida', note: 'Ingreso inicial al taller', changed_by: 'admin@motofix.com', created_at: new Date(now - 86400000 * 2) },
        { work_order_id: 'ot-1001', from_status: 'recibida', to_status: 'reparacion', note: 'Inicia cambio de kit de arrastre y frenos', changed_by: 'Carlos Mecánico', created_at: new Date(now - 86400000 * 1) }
      ]
    },
    {
      order: {
        id: 'ot-1002',
        order_number: 1002,
        vehicle_id: 'v2',
        client_id: 'c2',
        mechanic_id: 'm2',
        mechanic_name: 'Andrés Técnico',
        status: 'lista',
        approval_status: 'aprobada',
        tracking_code: 'MF-1002',
        warranty_days: 30,
        entry_date: new Date(now - 86400000),
        delivery_date: new Date(now),
        issue_description: 'Mantenimiento preventivo de los 24.000 km y cambio de aceite.',
        visual_check: JSON.stringify({ casco: false, espejos: true, rayones: false, luces: true, aceiteOk: false }),
        total_amount: 135000,
        paid_amount: 50000,
        payment_method: 'Nequi / Transferencia',
        is_paid: false
      },
      items: [
        { work_order_id: 'ot-1002', item_type: 'part', item_ref_id: 'p1', name: 'Aceite Semi-Sintético 4T 10W-40 (1L)', qty: 2, price: 35000, cost_price: 22000 },
        { work_order_id: 'ot-1002', item_type: 'service', item_ref_id: 's1', name: 'Mantenimiento General Preventivo', qty: 1, price: 65000, cost_price: 0 }
      ],
      logs: [
        { work_order_id: 'ot-1002', from_status: null, to_status: 'recibida', note: 'Recepción para mantenimiento 24.000 km', changed_by: 'admin@motofix.com', created_at: new Date(now - 86400000) },
        { work_order_id: 'ot-1002', from_status: 'recibida', to_status: 'lista', note: 'Mantenimiento completado y probado', changed_by: 'Andrés Técnico', created_at: new Date(now - 3600000 * 2) }
      ],
      payments: [
        { id: 'pay_seed_1002', work_order_id: 'ot-1002', amount: 50000, payment_method: 'Nequi / Transferencia', note: 'Abono inicial de repuestos', created_by: 'admin@motofix.com', created_at: new Date(now - 86400000) }
      ]
    },
    {
      order: {
        id: 'ot-1003',
        order_number: 1003,
        vehicle_id: 'v3',
        client_id: 'c3',
        mechanic_id: 'm1',
        mechanic_name: 'Carlos Mecánico',
        status: 'entregada',
        approval_status: 'aprobada',
        tracking_code: 'MF-1003',
        warranty_days: 30,
        entry_date: new Date(now - 86400000 * 4),
        delivery_date: new Date(now - 86400000 * 3),
        issue_description: 'Sincronización de carburador y cambio de bujía.',
        visual_check: JSON.stringify({ casco: true, espejos: true, rayones: false, luces: true, aceiteOk: true }),
        total_amount: 66000,
        paid_amount: 66000,
        payment_method: 'Efectivo',
        is_paid: true,
        next_service_km: 11400,
        next_service_date: new Date(now + 86400000 * 10)
      },
      items: [
        { work_order_id: 'ot-1003', item_type: 'part', item_ref_id: 'p4', name: 'Bujía NGK CPR8EA-9', qty: 1, price: 16000, cost_price: 9000 },
        { work_order_id: 'ot-1003', item_type: 'service', item_ref_id: 's3', name: 'Sincronización de Inyección/Carburación', qty: 1, price: 50000, cost_price: 0 }
      ],
      logs: [
        { work_order_id: 'ot-1003', from_status: null, to_status: 'recibida', note: 'Ingreso para sincronización', changed_by: 'admin@motofix.com', created_at: new Date(now - 86400000 * 4) },
        { work_order_id: 'ot-1003', from_status: 'recibida', to_status: 'entregada', note: 'Entregada y cobrada al cliente', changed_by: 'admin@motofix.com', created_at: new Date(now - 86400000 * 3) }
      ],
      payments: [
        { id: 'pay_seed_1003', work_order_id: 'ot-1003', amount: 66000, payment_method: 'Efectivo', note: 'Pago total al entregar', created_by: 'admin@motofix.com', created_at: new Date(now - 86400000 * 3) }
      ]
    }
  ];
}

async function resetWorkshopData(trx, { preserveUsers = true } = {}) {
  await trx('inventory_movements').del();
  await trx('purchase_items').del();
  await trx('purchases').del();
  await trx('suppliers').del();
  await trx('work_order_payments').del();
  await trx('expenses').del();
  await trx('sale_items').del();
  await trx('sales').del();
  await trx('cash_sessions').del();
  await trx('work_order_logs').del();
  await trx('work_order_photos').del();
  await trx('work_order_items').del();
  await trx('work_orders').del();
  await trx('vehicles').del();
  await trx('clients').del();
  await trx('services').del();
  await trx('inventory').del();
  if (!preserveUsers) {
    await trx('users').del();
  } else {
    await trx('users').update({ mechanic_id: null });
  }
  await trx('mechanics').del();
  await trx('settings').del();

  await trx('settings').insert(DEFAULT_SETTINGS);
  await trx('mechanics').insert(DEFAULT_MECHANICS);
  await trx('inventory').insert(DEFAULT_INVENTORY);
  await trx('services').insert(DEFAULT_SERVICES);
  await trx('clients').insert(DEFAULT_CLIENTS);
  await trx('vehicles').insert(DEFAULT_VEHICLES);
  await trx('suppliers').insert(DEFAULT_SUPPLIERS);

  const orders = getDefaultWorkOrders();
  for (const entry of orders) {
    await trx('work_orders').insert(entry.order);
    if (entry.items.length > 0) {
      await trx('work_order_items').insert(entry.items);
    }
    if (entry.logs?.length > 0) {
      await trx('work_order_logs').insert(entry.logs);
    }
    if (entry.payments?.length > 0) {
      await trx('work_order_payments').insert(entry.payments);
    }
  }

  await trx('inventory_movements').insert(
    DEFAULT_INVENTORY.map((p) => ({
      part_id: p.id,
      movement_type: 'ajuste_positivo',
      qty_change: p.stock,
      stock_before: 0,
      stock_after: p.stock,
      unit_cost: p.cost_price,
      reference_type: 'seed',
      reference_id: 'init',
      note: 'Inventario inicial del taller',
      created_by: 'admin@motofix.com'
    }))
  );
}

async function ensureDefaultAdminUser(trx) {
  const existing = await trx('users').where({ email: 'admin@motofix.com' }).first();
  if (!existing) {
    const password_hash = await bcrypt.hash('admin123', 10);
    await trx('users').insert({
      id: 'u_admin',
      email: 'admin@motofix.com',
      password_hash,
      name: 'Administrador',
      role: 'admin',
      is_active: true
    });
  }
}

module.exports = {
  resetWorkshopData,
  ensureDefaultAdminUser
};

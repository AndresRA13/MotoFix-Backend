const db = require('../config/db');
const {
  mapSettings,
  mapMechanic,
  mapPart,
  mapService,
  mapClient,
  mapVehicle,
  mapWorkOrder,
  mapSale,
  mapSupplier,
  mapPurchase,
  mapMovement,
  mapExpense
} = require('../utils/mappers');
const { getOpenCashSession, computeSessionTotals } = require('./cashService');

const FALLBACK_SETTINGS = {
  name: 'MotoFix Pro - Taller & Repuestos',
  nit: '900.854.120-4',
  phone: '+57 300 456 7890',
  address: 'Av. Principal #45-12, Sector Taller',
  currency: '$',
  invoiceFooter: '¡Gracias por confiar en MotoFix Pro! Garantía de 30 días en mano de obra.',
  logoUrl: ''
};

async function fetchBootstrapData(conn = db, user = null) {
  const hideCosts = user?.role === 'mecanico' || user?.role === 'recepcion';
  const isMechanicOnly = user?.role === 'mecanico';

  const [
    settingsRow,
    mechanicRows,
    inventoryRows,
    serviceRows,
    clientRows,
    vehicleRows,
    workOrderRows,
    workOrderItemRows,
    workOrderPhotoRows,
    workOrderLogRows,
    workOrderPaymentRows,
    saleRows,
    saleItemRows,
    supplierRows,
    purchaseRows,
    purchaseItemRows,
    movementRows,
    expenseRows,
    openSessionRow
  ] = await Promise.all([
    conn('settings').where({ id: 1 }).first(),
    conn('mechanics').orderBy('created_at', 'asc'),
    conn('inventory').orderBy('created_at', 'desc'),
    conn('services').orderBy('created_at', 'desc'),
    conn('clients').orderBy('created_at', 'asc'),
    conn('vehicles').orderBy('created_at', 'asc'),
    conn('work_orders').orderBy('order_number', 'desc'),
    conn('work_order_items').orderBy('id', 'asc'),
    conn('work_order_photos').orderBy('created_at', 'asc'),
    conn('work_order_logs').orderBy('id', 'asc'),
    conn('work_order_payments').orderBy('created_at', 'asc'),
    isMechanicOnly ? Promise.resolve([]) : conn('sales').orderBy('sale_number', 'desc'),
    isMechanicOnly ? Promise.resolve([]) : conn('sale_items').orderBy('id', 'asc'),
    isMechanicOnly ? Promise.resolve([]) : conn('suppliers').orderBy('name', 'asc'),
    isMechanicOnly ? Promise.resolve([]) : conn('purchases').orderBy('purchase_date', 'desc').limit(100),
    isMechanicOnly ? Promise.resolve([]) : conn('purchase_items').orderBy('id', 'asc'),
    isMechanicOnly ? Promise.resolve([]) : conn('inventory_movements').orderBy('id', 'desc').limit(200),
    isMechanicOnly ? Promise.resolve([]) : conn('expenses').orderBy('expense_date', 'desc').limit(150),
    isMechanicOnly ? Promise.resolve(null) : getOpenCashSession(conn)
  ]);

  const groupBy = (rows, key) => {
    const map = {};
    for (const r of rows) {
      const k = r[key];
      if (!map[k]) map[k] = [];
      map[k].push(r);
    }
    return map;
  };

  const itemsByOrder = groupBy(workOrderItemRows, 'work_order_id');
  const photosByOrder = groupBy(workOrderPhotoRows, 'work_order_id');
  const logsByOrder = groupBy(workOrderLogRows, 'work_order_id');
  const paymentsByOrder = groupBy(workOrderPaymentRows, 'work_order_id');
  const itemsBySale = groupBy(saleItemRows, 'sale_id');
  const itemsByPurchase = groupBy(purchaseItemRows, 'purchase_id');

  const filteredOrders = isMechanicOnly && user?.mechanicId
    ? workOrderRows.filter((o) => o.mechanic_id === user.mechanicId || !o.mechanic_id)
    : workOrderRows;

  const currentCashSession = openSessionRow
    ? await computeSessionTotals(conn, openSessionRow)
    : null;

  return {
    settings: mapSettings(settingsRow) || FALLBACK_SETTINGS,
    mechanics: mechanicRows.map(mapMechanic),
    inventory: inventoryRows.map((r) => mapPart(r, { hideCosts })),
    services: serviceRows.map(mapService),
    clients: clientRows.map(mapClient),
    vehicles: vehicleRows.map(mapVehicle),
    workOrders: filteredOrders.map((o) =>
      mapWorkOrder(o, itemsByOrder[o.id] || [], {
        photos: photosByOrder[o.id] || [],
        logs: logsByOrder[o.id] || [],
        payments: paymentsByOrder[o.id] || []
      })
    ),
    sales: saleRows.map((s) => mapSale(s, itemsBySale[s.id] || [])),
    suppliers: supplierRows.map(mapSupplier),
    purchases: purchaseRows.map((p) => mapPurchase(p, itemsByPurchase[p.id] || [])),
    inventoryMovements: movementRows.map(mapMovement),
    expenses: expenseRows.map(mapExpense),
    currentCashSession
  };
}

module.exports = {
  fetchBootstrapData
};

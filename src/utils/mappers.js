function toMySqlDate(value, fallback = null) {
  if (!value) return fallback;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

function toIsoStringOrNull(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name || '',
    role: row.role || 'admin',
    mechanicId: row.mechanic_id || null,
    isActive: row.is_active !== undefined ? Boolean(row.is_active) : true,
    createdAt: toIsoStringOrNull(row.created_at)
  };
}

function mapSettings(row) {
  if (!row) return null;
  return {
    name: row.name,
    nit: row.nit || '',
    phone: row.phone || '',
    address: row.address || '',
    currency: row.currency || '$',
    invoiceFooter: row.invoice_footer || '',
    logoUrl: row.logo_url || ''
  };
}

function mapMechanic(row) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone || '',
    specialty: row.specialty || 'General',
    commissionRate: row.commission_rate !== undefined ? Number(row.commission_rate) : 40
  };
}

function mapPart(row, { hideCosts = false } = {}) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    stock: Number(row.stock) || 0,
    minStock: Number(row.min_stock) || 0,
    costPrice: hideCosts ? 0 : Number(row.cost_price) || 0,
    sellPrice: Number(row.sell_price) || 0
  };
}

function mapService(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    price: Number(row.price) || 0
  };
}

function mapClient(row) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone || '',
    document: row.document || '',
    email: row.email || ''
  };
}

function mapVehicle(row) {
  return {
    id: row.id,
    clientId: row.client_id,
    plate: row.plate,
    brand: row.brand || '',
    model: row.model || '',
    cylinder: row.cylinder || '',
    year: row.year || '',
    color: row.color || '',
    km: Number(row.km) || 0,
    fuelLevel: row.fuel_level || '1/2'
  };
}

function mapPhoto(row) {
  return {
    id: row.id,
    workOrderId: row.work_order_id,
    url: row.file_path,
    caption: row.caption || '',
    stage: row.stage || 'recepcion',
    uploadedBy: row.uploaded_by || '',
    createdAt: toIsoStringOrNull(row.created_at)
  };
}

function mapOrderLog(row) {
  return {
    id: row.id,
    workOrderId: row.work_order_id,
    fromStatus: row.from_status || null,
    toStatus: row.to_status,
    note: row.note || '',
    changedBy: row.changed_by || '',
    createdAt: toIsoStringOrNull(row.created_at)
  };
}

function mapOrderPayment(row) {
  return {
    id: row.id,
    workOrderId: row.work_order_id,
    cashSessionId: row.cash_session_id || null,
    amount: Number(row.amount) || 0,
    paymentMethod: row.payment_method || 'Efectivo',
    note: row.note || '',
    createdBy: row.created_by || '',
    createdAt: toIsoStringOrNull(row.created_at)
  };
}

function mapWorkOrder(row, items = [], extras = {}) {
  let visualCheck = { casco: true, espejos: true, rayones: false, luces: true, aceiteOk: true };
  if (row.visual_check) {
    try {
      visualCheck = typeof row.visual_check === 'string' ? JSON.parse(row.visual_check) : row.visual_check;
    } catch {
      // keep default
    }
  }

  return {
    id: row.id,
    orderNumber: Number(row.order_number),
    vehicleId: row.vehicle_id,
    clientId: row.client_id,
    mechanicId: row.mechanic_id || null,
    mechanicName: row.mechanic_name || '',
    status: row.status,
    approvalStatus: row.approval_status || 'aprobada',
    trackingCode: row.tracking_code || '',
    warrantyDays: row.warranty_days !== undefined ? Number(row.warranty_days) : 30,
    parentOrderId: row.parent_order_id || null,
    entryDate: toIsoStringOrNull(row.entry_date),
    deliveryDate: toIsoStringOrNull(row.delivery_date),
    nextServiceKm: row.next_service_km ? Number(row.next_service_km) : null,
    nextServiceDate: toIsoStringOrNull(row.next_service_date),
    issueDescription: row.issue_description || '',
    visualCheck,
    items: items.map((item) => ({
      type: item.item_type,
      id: item.item_ref_id,
      name: item.name,
      qty: Number(item.qty) || 1,
      price: Number(item.price) || 0,
      costPrice: Number(item.cost_price) || 0
    })),
    photos: (extras.photos || []).map(mapPhoto),
    logs: (extras.logs || []).map(mapOrderLog),
    payments: (extras.payments || []).map(mapOrderPayment),
    totalAmount: Number(row.total_amount) || 0,
    paidAmount: Number(row.paid_amount) || 0,
    paymentMethod: row.payment_method || 'Efectivo',
    isPaid: Boolean(row.is_paid)
  };
}

function mapSale(row, items = []) {
  return {
    id: row.id,
    saleNumber: Number(row.sale_number),
    date: toIsoStringOrNull(row.sale_date),
    clientName: row.client_name || 'Cliente Mostrador',
    paymentMethod: row.payment_method || 'Efectivo',
    cashSessionId: row.cash_session_id || null,
    items: items.map((item) => ({
      id: item.part_id,
      code: item.code || '',
      name: item.name,
      qty: Number(item.qty) || 1,
      price: Number(item.price) || 0,
      costPrice: Number(item.cost_price) || 0
    })),
    totalAmount: Number(row.total_amount) || 0,
    isCancelled: Boolean(row.is_cancelled),
    status: row.status || 'completada'
  };
}

function mapSupplier(row) {
  return {
    id: row.id,
    name: row.name,
    nit: row.nit || '',
    phone: row.phone || '',
    email: row.email || '',
    address: row.address || '',
    notes: row.notes || ''
  };
}

function mapPurchase(row, items = []) {
  return {
    id: row.id,
    supplierId: row.supplier_id || null,
    invoiceNumber: row.invoice_number || '',
    purchaseDate: toIsoStringOrNull(row.purchase_date),
    totalAmount: Number(row.total_amount) || 0,
    notes: row.notes || '',
    createdBy: row.created_by || '',
    items: items.map((item) => ({
      partId: item.part_id,
      code: item.code || '',
      name: item.name,
      qty: Number(item.qty) || 1,
      unitCost: Number(item.unit_cost) || 0
    }))
  };
}

function mapMovement(row) {
  return {
    id: row.id,
    partId: row.part_id,
    movementType: row.movement_type,
    qtyChange: Number(row.qty_change),
    stockBefore: Number(row.stock_before),
    stockAfter: Number(row.stock_after),
    unitCost: Number(row.unit_cost) || 0,
    referenceType: row.reference_type || '',
    referenceId: row.reference_id || '',
    note: row.note || '',
    createdBy: row.created_by || '',
    createdAt: toIsoStringOrNull(row.created_at)
  };
}

function mapCashSession(row) {
  if (!row) return null;
  return {
    id: row.id,
    openedBy: row.opened_by,
    closedBy: row.closed_by || null,
    openedAt: toIsoStringOrNull(row.opened_at),
    closedAt: toIsoStringOrNull(row.closed_at),
    openingAmount: Number(row.opening_amount) || 0,
    expectedCash: Number(row.expected_cash) || 0,
    countedCash: row.counted_cash !== null && row.counted_cash !== undefined ? Number(row.counted_cash) : null,
    difference: row.difference !== null && row.difference !== undefined ? Number(row.difference) : null,
    totalCash: Number(row.total_cash) || 0,
    totalTransfer: Number(row.total_transfer) || 0,
    totalCard: Number(row.total_card) || 0,
    totalExpenses: Number(row.total_expenses) || 0,
    status: row.status,
    notes: row.notes || ''
  };
}

function mapExpense(row) {
  return {
    id: row.id,
    cashSessionId: row.cash_session_id || null,
    category: row.category || 'General',
    description: row.description,
    amount: Number(row.amount) || 0,
    paymentMethod: row.payment_method || 'Efectivo',
    expenseDate: toIsoStringOrNull(row.expense_date),
    createdBy: row.created_by || ''
  };
}

module.exports = {
  toMySqlDate,
  toIsoStringOrNull,
  mapUser,
  mapSettings,
  mapMechanic,
  mapPart,
  mapService,
  mapClient,
  mapVehicle,
  mapPhoto,
  mapOrderLog,
  mapOrderPayment,
  mapWorkOrder,
  mapSale,
  mapSupplier,
  mapPurchase,
  mapMovement,
  mapCashSession,
  mapExpense
};

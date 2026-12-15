require('dotenv').config();
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/config/db');

let server;
let baseUrl;
let adminToken;
let recepToken;
let mechToken;

async function api(path, options = {}, token = null) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  await db.migrate.latest();
  await db.seed.run();

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}/api`;
});

after(async () => {
  await db('users').whereIn('email', ['recep@motofix.com', 'mecanico@motofix.com']).del();
  await db.seed.run();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await db.destroy();
});

test('1. Health & setup-status & auth login', async () => {
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const setup = await api('/auth/setup-status');
  assert.equal(setup.status, 200);
  assert.equal(setup.data.hasUsers, true);

  // Public registration must be blocked when users exist
  const pubReg = await api('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'intruder@test.com', password: 'password123' })
  });
  assert.equal(pubReg.status, 403);

  const login = await api('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@motofix.com', password: 'admin123' })
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);
  assert.equal(login.data.user.role, 'admin');
  adminToken = login.data.token;
});

test('2. Role-based users creation and permissions', async () => {
  const createRecep = await api(
    '/users',
    {
      method: 'POST',
      body: JSON.stringify({
        email: 'recep@motofix.com',
        password: 'password123',
        name: 'Recepcionista Test',
        role: 'recepcion'
      })
    },
    adminToken
  );
  assert.equal(createRecep.status, 201);

  const createMech = await api(
    '/users',
    {
      method: 'POST',
      body: JSON.stringify({
        email: 'mecanico@motofix.com',
        password: 'password123',
        name: 'Carlos Mecánico',
        role: 'mecanico',
        mechanicId: 'm1'
      })
    },
    adminToken
  );
  assert.equal(createMech.status, 201);

  recepToken = (
    await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'recep@motofix.com', password: 'password123' })
    })
  ).data.token;

  mechToken = (
    await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'mecanico@motofix.com', password: 'password123' })
    })
  ).data.token;

  // Mechanic cannot view financial reports or open cash register
  const mechReport = await api('/reports/summary', {}, mechToken);
  assert.equal(mechReport.status, 403);

  const mechCash = await api('/cash-register/current', {}, mechToken);
  assert.equal(mechCash.status, 403);

  // Receptionist cannot access admin-only users endpoint
  const recepUsers = await api('/users', {}, recepToken);
  assert.equal(recepUsers.status, 403);
});

test('3. Cash register open, expenses, partial payment, order deliver + Kardex', async () => {
  const openRes = await api(
    '/cash-register/open',
    { method: 'POST', body: JSON.stringify({ openingAmount: 100000, notes: 'Turno mañana' }) },
    recepToken
  );
  assert.equal(openRes.status, 201);
  assert.equal(openRes.data.session.openingAmount, 100000);

  const expRes = await api(
    '/cash-register/expenses',
    {
      method: 'POST',
      body: JSON.stringify({
        category: 'Insumos',
        description: 'Desengrasante y trapos',
        amount: 20000,
        paymentMethod: 'Efectivo'
      })
    },
    recepToken
  );
  assert.equal(expRes.status, 201);
  assert.equal(expRes.data.session.expectedCash, 80000);

  const boot = await api('/data/bootstrap', {}, adminToken);
  const p1Before = boot.data.inventory.find((p) => p.id === 'p1');
  const stockBefore = p1Before.stock;

  const orderRes = await api(
    '/work-orders/full',
    {
      method: 'POST',
      body: JSON.stringify({
        client: { name: 'Cliente Test Pro', phone: '3001234567', document: '10101010' },
        vehicle: { plate: 'PRO-99X', brand: 'KTM Duke 200', km: 12000, fuelLevel: '1/2' },
        order: {
          mechanicId: 'm1',
          mechanicName: 'Carlos Mecánico',
          issueDescription: 'Revisión general y cambio de aceite',
          approvalStatus: 'pendiente',
          items: [
            { type: 'part', id: 'p1', name: p1Before.name, qty: 2, price: p1Before.sellPrice },
            { type: 'service', id: 's1', name: 'Mantenimiento General Preventivo', qty: 1, price: 65000 }
          ],
          totalAmount: p1Before.sellPrice * 2 + 65000
        }
      })
    },
    recepToken
  );
  assert.equal(orderRes.status, 201);
  const order = orderRes.data.workOrder;
  assert.ok(order.trackingCode);

  // Public tracking works without auth
  const track = await api(`/public/track?plate=PRO-99X&code=${order.trackingCode}`);
  assert.equal(track.status, 200);
  assert.equal(track.data.order.orderNumber, order.orderNumber);

  // Partial payment (abono)
  const payRes = await api(
    `/work-orders/${order.id}/payments`,
    { method: 'POST', body: JSON.stringify({ amount: 50000, paymentMethod: 'Efectivo', note: 'Abono' }) },
    recepToken
  );
  assert.equal(payRes.status, 201);
  assert.equal(payRes.data.workOrder.paidAmount, 50000);
  assert.equal(payRes.data.currentCashSession.expectedCash, 130000);

  // Deliver order (collects remaining balance & deducts stock + writes Kardex)
  const delRes = await api(
    `/work-orders/${order.id}/status`,
    { method: 'PATCH', body: JSON.stringify({ status: 'entregada', paymentMethod: 'Efectivo' }) },
    recepToken
  );
  assert.equal(delRes.status, 200);
  const p1After = delRes.data.inventory.find((p) => p.id === 'p1');
  assert.equal(p1After.stock, stockBefore - 2);
  assert.equal(delRes.data.workOrder.isPaid, true);

  // Close cash register
  const closeRes = await api(
    '/cash-register/close',
    { method: 'POST', body: JSON.stringify({ countedCash: delRes.data.currentCashSession.expectedCash }) },
    recepToken
  );
  assert.equal(closeRes.status, 200);
  assert.equal(closeRes.data.session.status, 'cerrada');
  assert.equal(closeRes.data.session.difference, 0);
});

test('4. Purchases + Kardex + Profit & Commissions Report', async () => {
  const purRes = await api(
    '/purchases',
    {
      method: 'POST',
      body: JSON.stringify({
        supplierId: 'sup1',
        invoiceNumber: 'FAC-991',
        items: [{ partId: 'p5', qty: 5, unitCost: 14000 }]
      })
    },
    adminToken
  );
  assert.equal(purRes.status, 201);
  const p5 = purRes.data.inventory.find((p) => p.id === 'p5');
  assert.equal(p5.stock, 7); // 2 seed + 5 purchase
  assert.equal(p5.costPrice, 14000);

  const report = await api('/reports/summary', {}, adminToken);
  assert.equal(report.status, 200);
  assert.ok(report.data.totalRevenue > 0);
  assert.ok(report.data.mechanicCommissions.length > 0);
});

test('5. Workshop configurable logo upload, public branding, and delete', async () => {
  // 1x1 transparent PNG in base64
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  // Receptionist cannot change logo
  const forbidden = await api(
    '/settings/logo',
    { method: 'POST', body: JSON.stringify({ imageBase64: tinyPng }) },
    recepToken
  );
  assert.equal(forbidden.status, 403);

  // Admin uploads logo
  const uploadRes = await api(
    '/settings/logo',
    { method: 'POST', body: JSON.stringify({ imageBase64: tinyPng }) },
    adminToken
  );
  assert.equal(uploadRes.status, 200);
  assert.ok(uploadRes.data.settings.logoUrl.startsWith('/uploads/branding/logo.png'));

  // Public branding reflects logo without auth
  const branding = await api('/public/branding');
  assert.equal(branding.status, 200);
  assert.equal(branding.data.logoUrl, uploadRes.data.settings.logoUrl);

  // Admin deletes logo
  const delRes = await api('/settings/logo', { method: 'DELETE' }, adminToken);
  assert.equal(delRes.status, 200);
  assert.equal(delRes.data.settings.logoUrl, '');
});


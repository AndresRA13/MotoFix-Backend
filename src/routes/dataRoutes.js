const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { fetchBootstrapData } = require('../services/bootstrapService');
const { resetWorkshopData } = require('../db/seedHelper');
const { toMySqlDate } = require('../utils/mappers');

const router = express.Router();
router.use(authenticateToken);

router.get('/bootstrap', async (req, res, next) => {
  try {
    const payload = await fetchBootstrapData(db, req.user);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post('/reset-demo', requireRoles('admin'), async (req, res, next) => {
  try {
    await db.transaction(async (trx) => {
      await resetWorkshopData(trx, { preserveUsers: true });
    });
    const payload = await fetchBootstrapData(db, req.user);
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post('/import', requireRoles('admin'), async (req, res, next) => {
  try {
    const body = req.body;
    if (!body || !Array.isArray(body.inventory) || !Array.isArray(body.workOrders)) {
      return res.status(400).json({ error: 'Archivo JSON de backup inválido' });
    }

    await db.transaction(async (trx) => {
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
      await trx('users').update({ mechanic_id: null });
      await trx('mechanics').del();
      await trx('settings').del();

      if (body.settings) {
        await trx('settings').insert({
          id: 1,
          name: body.settings.name || 'MotoFix Pro - Taller & Repuestos',
          nit: body.settings.nit || '',
          phone: body.settings.phone || '',
          address: body.settings.address || '',
          currency: body.settings.currency || '$',
          invoice_footer: body.settings.invoiceFooter || '',
          logo_url: body.settings.logoUrl || '',
          updated_at: new Date()
        });
      }

      const mechanics = (body.mechanics || []).filter(Boolean);
      if (mechanics.length > 0) {
        await trx('mechanics').insert(
          mechanics.map((m, idx) => ({
            id: String(m.id || `m_${Date.now()}_${idx}`),
            name: m.name || 'Mecánico',
            phone: m.phone || '',
            specialty: m.specialty || 'General',
            commission_rate: m.commissionRate !== undefined ? Number(m.commissionRate) : 40
          }))
        );
      }

      const inventory = (body.inventory || []).filter(Boolean);
      if (inventory.length > 0) {
        await trx('inventory').insert(
          inventory.map((p, idx) => ({
            id: String(p.id || `p_${Date.now()}_${idx}`),
            code: p.code || `REF-${idx + 1}`,
            name: p.name || 'Repuesto',
            category: p.category || 'Varios',
            stock: Number(p.stock) || 0,
            min_stock: Number(p.minStock) || 0,
            cost_price: Number(p.costPrice) || 0,
            sell_price: Number(p.sellPrice) || 0
          }))
        );
      }

      const services = (body.services || []).filter(Boolean);
      if (services.length > 0) {
        await trx('services').insert(
          services.map((s, idx) => ({
            id: String(s.id || `s_${Date.now()}_${idx}`),
            name: s.name || 'Servicio',
            description: s.description || '',
            price: Number(s.price) || 0
          }))
        );
      }

      const clients = (body.clients || []).filter(Boolean);
      const clientIds = new Set();
      if (clients.length > 0) {
        await trx('clients').insert(
          clients.map((c, idx) => {
            const id = String(c.id || `c_${Date.now()}_${idx}`);
            clientIds.add(id);
            return {
              id,
              name: c.name || 'Cliente',
              phone: c.phone || '',
              document: c.document || '',
              email: c.email || ''
            };
          })
        );
      }

      const vehicles = (body.vehicles || []).filter((v) => v && clientIds.has(String(v.clientId)));
      const vehicleIds = new Set();
      if (vehicles.length > 0) {
        await trx('vehicles').insert(
          vehicles.map((v, idx) => {
            const id = String(v.id || `v_${Date.now()}_${idx}`);
            vehicleIds.add(id);
            return {
              id,
              client_id: String(v.clientId),
              plate: String(v.plate || '').toUpperCase(),
              brand: v.brand || '',
              model: v.model || '',
              cylinder: v.cylinder || '',
              year: v.year || '',
              color: v.color || '',
              km: Number(v.km) || 0,
              fuel_level: v.fuelLevel || '1/2'
            };
          })
        );
      }

      const workOrders = (body.workOrders || []).filter(
        (o) => o && clientIds.has(String(o.clientId)) && vehicleIds.has(String(o.vehicleId))
      );
      for (let idx = 0; idx < workOrders.length; idx++) {
        const o = workOrders[idx];
        const orderId = String(o.id || `ot-${Date.now()}-${idx}`);
        const orderNum = Number(o.orderNumber) || 1001 + idx;
        await trx('work_orders').insert({
          id: orderId,
          order_number: orderNum,
          vehicle_id: String(o.vehicleId),
          client_id: String(o.clientId),
          mechanic_id: o.mechanicId || null,
          mechanic_name: o.mechanicName || '',
          status: o.status || 'recibida',
          approval_status: o.approvalStatus || 'aprobada',
          tracking_code: o.trackingCode || `MF-${orderNum}`,
          warranty_days: o.warrantyDays !== undefined ? Number(o.warrantyDays) : 30,
          parent_order_id: o.parentOrderId || null,
          entry_date: toMySqlDate(o.entryDate, new Date()),
          delivery_date: toMySqlDate(o.deliveryDate, null),
          issue_description: o.issueDescription || '',
          visual_check: JSON.stringify(o.visualCheck || {}),
          total_amount: Number(o.totalAmount) || 0,
          paid_amount: Number(o.paidAmount) || (o.isPaid ? Number(o.totalAmount) || 0 : 0),
          payment_method: o.paymentMethod || 'Efectivo',
          is_paid: Boolean(o.isPaid)
        });

        const items = (o.items || []).filter(Boolean);
        if (items.length > 0) {
          await trx('work_order_items').insert(
            items.map((item) => ({
              work_order_id: orderId,
              item_type: item.type === 'service' ? 'service' : 'part',
              item_ref_id: String(item.id || ''),
              name: item.name || '',
              qty: Number(item.qty) || 1,
              price: Number(item.price) || 0,
              cost_price: Number(item.costPrice) || 0
            }))
          );
        }
      }

      const sales = (body.sales || []).filter(Boolean);
      for (let idx = 0; idx < sales.length; idx++) {
        const s = sales[idx];
        const saleId = String(s.id || `sale-${Date.now()}-${idx}`);
        await trx('sales').insert({
          id: saleId,
          sale_number: Number(s.saleNumber) || 5001 + idx,
          sale_date: toMySqlDate(s.date, new Date()),
          client_name: s.clientName || 'Cliente Mostrador',
          payment_method: s.paymentMethod || 'Efectivo',
          total_amount: Number(s.totalAmount) || 0,
          is_cancelled: Boolean(s.isCancelled),
          status: s.status || (s.isCancelled ? 'anulada' : 'completada')
        });

        const items = (s.items || []).filter(Boolean);
        if (items.length > 0) {
          await trx('sale_items').insert(
            items.map((item) => ({
              sale_id: saleId,
              part_id: String(item.id || ''),
              code: item.code || '',
              name: item.name || '',
              qty: Number(item.qty) || 1,
              price: Number(item.price) || 0,
              cost_price: Number(item.costPrice) || 0
            }))
          );
        }
      }
    });

    const payload = await fetchBootstrapData(db, req.user);
    return res.json(payload);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

const express = require('express');
const db = require('../config/db');
const { mapSettings, mapPhoto, mapOrderLog, toIsoStringOrNull } = require('../utils/mappers');

const router = express.Router();

router.get('/branding', async (_req, res, next) => {
  try {
    const row = await db('settings').where({ id: 1 }).first();
    res.json({
      name: row?.name || 'MotoFix Pro - Taller & Repuestos',
      logoUrl: row?.logo_url || ''
    });
  } catch (err) {
    next(err);
  }
});

router.get('/track', async (req, res, next) => {
  try {
    const plate = String(req.query.plate || '').trim().toUpperCase();
    const code = String(req.query.code || '').trim().toUpperCase();

    if (!plate || !code) {
      return res.status(400).json({ error: 'Placa y código de seguimiento son obligatorios' });
    }

    const vehicle = await db('vehicles').whereRaw('UPPER(plate) = ?', [plate]).first();
    if (!vehicle) {
      return res.status(404).json({ error: 'No se encontró ninguna orden con esa placa y código' });
    }

    const order = await db('work_orders')
      .where({ vehicle_id: vehicle.id })
      .andWhereRaw('UPPER(tracking_code) = ?', [code])
      .orderBy('order_number', 'desc')
      .first();

    if (!order) {
      return res.status(404).json({ error: 'No se encontró ninguna orden con esa placa y código' });
    }

    const [settingsRow, items, photos, logs] = await Promise.all([
      db('settings').where({ id: 1 }).first(),
      db('work_order_items').where({ work_order_id: order.id }).orderBy('id', 'asc'),
      db('work_order_photos').where({ work_order_id: order.id }).orderBy('created_at', 'asc'),
      db('work_order_logs').where({ work_order_id: order.id }).orderBy('id', 'asc')
    ]);

    let visualCheck = {};
    try {
      visualCheck = order.visual_check ? JSON.parse(order.visual_check) : {};
    } catch {
      visualCheck = {};
    }

    res.json({
      workshop: mapSettings(settingsRow),
      order: {
        orderNumber: Number(order.order_number),
        trackingCode: order.tracking_code,
        status: order.status,
        approvalStatus: order.approval_status,
        warrantyDays: Number(order.warranty_days) || 30,
        mechanicName: order.mechanic_name || '',
        entryDate: toIsoStringOrNull(order.entry_date),
        deliveryDate: toIsoStringOrNull(order.delivery_date),
        issueDescription: order.issue_description || '',
        visualCheck,
        totalAmount: Number(order.total_amount) || 0,
        paidAmount: Number(order.paid_amount) || 0,
        isPaid: Boolean(order.is_paid),
        items: items.map((i) => ({
          type: i.item_type,
          name: i.name,
          qty: Number(i.qty) || 1,
          price: Number(i.price) || 0
        })),
        photos: photos.map(mapPhoto),
        logs: logs.map(mapOrderLog)
      },
      vehicle: {
        plate: vehicle.plate,
        brand: vehicle.brand,
        model: vehicle.model,
        km: Number(vehicle.km) || 0
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;


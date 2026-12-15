const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const {
  toMySqlDate,
  mapClient,
  mapVehicle,
  mapWorkOrder,
  mapPart,
  mapMovement,
  mapPhoto
} = require('../utils/mappers');
const { adjustPartStock } = require('../services/kardexService');
const { getOpenCashSession, computeSessionTotals } = require('../services/cashService');

const router = express.Router();
router.use(authenticateToken);

const UPLOADS_ROOT = path.join(__dirname, '..', '..', 'uploads', 'orders');

async function loadFullOrder(conn, orderId) {
  const row = await conn('work_orders').where({ id: orderId }).first();
  if (!row) return null;

  const [items, photos, logs, payments] = await Promise.all([
    conn('work_order_items').where({ work_order_id: orderId }).orderBy('id', 'asc'),
    conn('work_order_photos').where({ work_order_id: orderId }).orderBy('created_at', 'asc'),
    conn('work_order_logs').where({ work_order_id: orderId }).orderBy('id', 'asc'),
    conn('work_order_payments').where({ work_order_id: orderId }).orderBy('created_at', 'asc')
  ]);

  return mapWorkOrder(row, items, { photos, logs, payments });
}

router.get('/', async (req, res, next) => {
  try {
    const page = Number(req.query.page) || 0;
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const status = req.query.status ? String(req.query.status) : null;

    let query = db('work_orders').orderBy('order_number', 'desc');
    if (status) query = query.where({ status });
    if (req.user.role === 'mecanico' && req.user.mechanicId) {
      query = query.where({ mechanic_id: req.user.mechanicId });
    }
    if (page > 0) {
      query = query.limit(limit).offset((page - 1) * limit);
    }

    const orders = await query;
    const orderIds = orders.map((o) => o.id);
    if (orderIds.length === 0) {
      return res.json({ workOrders: [] });
    }

    const [items, photos, logs, payments] = await Promise.all([
      db('work_order_items').whereIn('work_order_id', orderIds).orderBy('id', 'asc'),
      db('work_order_photos').whereIn('work_order_id', orderIds).orderBy('created_at', 'asc'),
      db('work_order_logs').whereIn('work_order_id', orderIds).orderBy('id', 'asc'),
      db('work_order_payments').whereIn('work_order_id', orderIds).orderBy('created_at', 'asc')
    ]);

    const groupBy = (arr) => {
      const m = {};
      for (const x of arr) {
        if (!m[x.work_order_id]) m[x.work_order_id] = [];
        m[x.work_order_id].push(x);
      }
      return m;
    };

    const itemsBy = groupBy(items);
    const photosBy = groupBy(photos);
    const logsBy = groupBy(logs);
    const paymentsBy = groupBy(payments);

    return res.json({
      workOrders: orders.map((o) =>
        mapWorkOrder(o, itemsBy[o.id] || [], {
          photos: photosBy[o.id] || [],
          logs: logsBy[o.id] || [],
          payments: paymentsBy[o.id] || []
        })
      )
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/full', requireRoles('admin', 'recepcion', 'mecanico'), async (req, res, next) => {
  try {
    const clientData = req.body.client || {};
    const vehicleData = req.body.vehicle || {};
    const orderData = req.body.order || {};

    if (!String(clientData.name || '').trim() || !String(vehicleData.plate || '').trim()) {
      return res.status(400).json({ error: 'Cliente y placa son obligatorios' });
    }

    const result = await db.transaction(async (trx) => {
      // 1. Resolve client
      let clientRow = null;
      if (clientData.document) {
        clientRow = await trx('clients').where({ document: String(clientData.document).trim() }).first();
      }
      if (!clientRow && clientData.id) {
        clientRow = await trx('clients').where({ id: String(clientData.id) }).first();
      }

      if (!clientRow) {
        clientRow = {
          id: 'c_' + Date.now(),
          name: String(clientData.name).trim(),
          phone: String(clientData.phone || '').trim(),
          document: String(clientData.document || '').trim(),
          email: String(clientData.email || '').trim(),
          created_at: new Date(),
          updated_at: new Date()
        };
        await trx('clients').insert(clientRow);
      } else {
        const updateClient = {
          name: String(clientData.name).trim(),
          phone: String(clientData.phone ?? clientRow.phone ?? '').trim(),
          document: String(clientData.document ?? clientRow.document ?? '').trim(),
          email: String(clientData.email ?? clientRow.email ?? '').trim(),
          updated_at: new Date()
        };
        await trx('clients').where({ id: clientRow.id }).update(updateClient);
        clientRow = { ...clientRow, ...updateClient };
      }

      // 2. Resolve vehicle
      const normalizedPlate = String(vehicleData.plate).trim().toUpperCase();
      let vehicleRow = await trx('vehicles')
        .whereRaw('UPPER(plate) = ?', [normalizedPlate])
        .first();

      if (!vehicleRow) {
        vehicleRow = {
          id: 'v_' + (Date.now() + 1),
          client_id: clientRow.id,
          plate: normalizedPlate,
          brand: String(vehicleData.brand || '').trim(),
          model: String(vehicleData.model || '').trim(),
          cylinder: String(vehicleData.cylinder || '').trim(),
          year: String(vehicleData.year || '').trim(),
          color: String(vehicleData.color || '').trim(),
          km: Number(vehicleData.km) || 0,
          fuel_level: String(vehicleData.fuelLevel || '1/2'),
          created_at: new Date(),
          updated_at: new Date()
        };
        await trx('vehicles').insert(vehicleRow);
      } else {
        const updateVehicle = {
          client_id: clientRow.id,
          plate: normalizedPlate,
          brand: String(vehicleData.brand ?? vehicleRow.brand ?? '').trim(),
          model: vehicleData.model !== undefined ? String(vehicleData.model).trim() : vehicleRow.model,
          cylinder: vehicleData.cylinder !== undefined ? String(vehicleData.cylinder).trim() : vehicleRow.cylinder,
          year: vehicleData.year !== undefined ? String(vehicleData.year).trim() : vehicleRow.year,
          color: vehicleData.color !== undefined ? String(vehicleData.color).trim() : vehicleRow.color,
          km: vehicleData.km !== undefined ? Number(vehicleData.km) || 0 : vehicleRow.km,
          fuel_level: String(vehicleData.fuelLevel ?? vehicleRow.fuel_level ?? '1/2'),
          updated_at: new Date()
        };
        await trx('vehicles').where({ id: vehicleRow.id }).update(updateVehicle);
        vehicleRow = { ...vehicleRow, ...updateVehicle };
      }

      // 3. Resolve mechanic
      let mechanicRow = null;
      if (orderData.mechanicId) {
        mechanicRow = await trx('mechanics').where({ id: String(orderData.mechanicId) }).first();
      }
      if (!mechanicRow && orderData.mechanicName) {
        mechanicRow = await trx('mechanics').where({ name: String(orderData.mechanicName).trim() }).first();
      }

      // 4. Validate stock for part items and snapshot cost_price
      const incomingItems = Array.isArray(orderData.items) ? orderData.items : [];
      const existingOrder = orderData.id
        ? await trx('work_orders').where({ id: String(orderData.id) }).first()
        : null;

      const partQtyTotals = {};
      const resolvedItems = [];
      for (const item of incomingItems) {
        const type = item.type === 'service' ? 'service' : 'part';
        const qty = Math.max(1, Number(item.qty) || 1);
        let costPrice = Number(item.costPrice) || 0;

        if (type === 'part' && item.id) {
          partQtyTotals[item.id] = (partQtyTotals[item.id] || 0) + qty;
          const partRow = await trx('inventory').where({ id: String(item.id) }).first();
          if (partRow) {
            costPrice = Number(partRow.cost_price) || 0;
          }
        }

        resolvedItems.push({
          item_type: type,
          item_ref_id: String(item.id || ''),
          name: String(item.name || ''),
          qty,
          price: Number(item.price) || 0,
          cost_price: costPrice
        });
      }

      if (!existingOrder || (existingOrder.status !== 'entregada' && !existingOrder.is_paid)) {
        for (const [partId, totalQty] of Object.entries(partQtyTotals)) {
          const partRow = await trx('inventory').where({ id: partId }).first();
          if (partRow && Number(partRow.stock) < totalQty) {
            const err = new Error(
              `Stock insuficiente para "${partRow.name}" (disponible: ${partRow.stock}, solicitado: ${totalQty})`
            );
            err.status = 400;
            throw err;
          }
        }
      }

      // 5. Create or update work order
      let orderId;
      if (!existingOrder) {
        const maxRow = await trx('work_orders').max('order_number as maxNum').first();
        const nextNum = Math.max(1000, Number(maxRow?.maxNum) || 1000) + 1;
        orderId = orderData.id ? String(orderData.id) : 'ot-' + Date.now();
        const trackingCode = String(orderData.trackingCode || `MF-${nextNum}`).toUpperCase();

        await trx('work_orders').insert({
          id: orderId,
          order_number: nextNum,
          vehicle_id: vehicleRow.id,
          client_id: clientRow.id,
          mechanic_id: mechanicRow ? mechanicRow.id : null,
          mechanic_name: mechanicRow ? mechanicRow.name : String(orderData.mechanicName || ''),
          status: String(orderData.status || 'recibida'),
          approval_status: String(orderData.approvalStatus || 'aprobada'),
          tracking_code: trackingCode,
          warranty_days:
            orderData.warrantyDays !== undefined ? Number(orderData.warrantyDays) : 30,
          parent_order_id: orderData.parentOrderId || null,
          entry_date: toMySqlDate(orderData.entryDate, new Date()),
          delivery_date: toMySqlDate(orderData.deliveryDate, null),
          next_service_km: orderData.nextServiceKm ? Number(orderData.nextServiceKm) : null,
          next_service_date: toMySqlDate(orderData.nextServiceDate, null),
          issue_description: String(orderData.issueDescription || ''),
          visual_check: JSON.stringify(orderData.visualCheck || {}),
          total_amount: Number(orderData.totalAmount) || 0,
          paid_amount: Number(orderData.paidAmount) || 0,
          payment_method: String(orderData.paymentMethod || 'Efectivo'),
          is_paid: Boolean(orderData.isPaid),
          created_at: new Date(),
          updated_at: new Date()
        });

        await trx('work_order_logs').insert({
          work_order_id: orderId,
          from_status: null,
          to_status: String(orderData.status || 'recibida'),
          note: 'Orden creada en recepción',
          changed_by: req.user.email,
          created_at: new Date()
        });
      } else {
        orderId = existingOrder.id;
        await trx('work_orders')
          .where({ id: orderId })
          .update({
            vehicle_id: vehicleRow.id,
            client_id: clientRow.id,
            mechanic_id: mechanicRow ? mechanicRow.id : existingOrder.mechanic_id,
            mechanic_name: mechanicRow
              ? mechanicRow.name
              : String(orderData.mechanicName ?? existingOrder.mechanic_name ?? ''),
            approval_status: String(orderData.approvalStatus ?? existingOrder.approval_status ?? 'aprobada'),
            warranty_days:
              orderData.warrantyDays !== undefined
                ? Number(orderData.warrantyDays)
                : existingOrder.warranty_days,
            issue_description: String(
              orderData.issueDescription ?? existingOrder.issue_description ?? ''
            ),
            visual_check: orderData.visualCheck
              ? JSON.stringify(orderData.visualCheck)
              : existingOrder.visual_check,
            total_amount:
              orderData.totalAmount !== undefined
                ? Number(orderData.totalAmount) || 0
                : existingOrder.total_amount,
            updated_at: new Date()
          });

        await trx('work_order_items').where({ work_order_id: orderId }).del();
      }

      if (resolvedItems.length > 0) {
        await trx('work_order_items').insert(
          resolvedItems.map((i) => ({
            work_order_id: orderId,
            ...i
          }))
        );
      }

      const workOrder = await loadFullOrder(trx, orderId);
      return {
        client: mapClient(clientRow),
        vehicle: mapVehicle(vehicleRow),
        workOrder
      };
    });

    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/status', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, deliveryDate, paymentMethod, note, nextServiceKm, nextServiceDate } = req.body;
    if (!status) {
      return res.status(400).json({ error: 'El estado es obligatorio' });
    }
    if (status === 'entregada' && req.user.role === 'mecanico') {
      return res.status(403).json({ error: 'Solo recepción o administrador puede entregar y cobrar órdenes' });
    }

    const result = await db.transaction(async (trx) => {
      const currentOrder = await trx('work_orders').where({ id }).first();
      if (!currentOrder) return null;

      const items = await trx('work_order_items').where({ work_order_id: id }).orderBy('id', 'asc');
      const isTransitioningToEntregada =
        status === 'entregada' && currentOrder.status !== 'entregada' && !currentOrder.is_paid;

      const updateFields = {
        status,
        updated_at: new Date()
      };

      if (status === 'entregada') {
        const method = paymentMethod ? String(paymentMethod) : currentOrder.payment_method || 'Efectivo';
        const totalAmt = Number(currentOrder.total_amount) || 0;
        const alreadyPaid = Number(currentOrder.paid_amount) || 0;
        const remaining = Math.max(0, totalAmt - alreadyPaid);

        updateFields.is_paid = true;
        updateFields.paid_amount = totalAmt;
        updateFields.payment_method = method;
        updateFields.delivery_date = toMySqlDate(
          deliveryDate,
          toMySqlDate(currentOrder.delivery_date, new Date())
        );

        const vehicle = await trx('vehicles').where({ id: currentOrder.vehicle_id }).first();
        updateFields.next_service_km =
          nextServiceKm !== undefined
            ? Number(nextServiceKm)
            : currentOrder.next_service_km || (vehicle ? (Number(vehicle.km) || 0) + 2500 : null);
        updateFields.next_service_date =
          nextServiceDate !== undefined
            ? toMySqlDate(nextServiceDate)
            : currentOrder.next_service_date || new Date(Date.now() + 90 * 86400000);

        if (isTransitioningToEntregada) {
          for (const item of items) {
            if (item.item_type === 'part') {
              await adjustPartStock(trx, {
                partId: item.item_ref_id,
                qtyChange: -(Number(item.qty) || 1),
                movementType: 'salida_orden',
                referenceType: 'work_order',
                referenceId: id,
                note: `Entrega Orden #${currentOrder.order_number}`,
                createdBy: req.user.email
              });
            }
          }

          if (remaining > 0) {
            const openCash = await getOpenCashSession(trx);
            await trx('work_order_payments').insert({
              id: 'pay_' + Date.now(),
              work_order_id: id,
              cash_session_id: openCash ? openCash.id : null,
              amount: remaining,
              payment_method: method,
              note: `Cobro final Orden #${currentOrder.order_number}`,
              created_by: req.user.email,
              created_at: new Date()
            });
          }
        }
      }

      await trx('work_orders').where({ id }).update(updateFields);

      if (currentOrder.status !== status) {
        await trx('work_order_logs').insert({
          work_order_id: id,
          from_status: currentOrder.status,
          to_status: status,
          note: String(note || `Cambio de estado a ${status}`),
          changed_by: req.user.email,
          created_at: new Date()
        });
      }

      const [workOrder, inventoryRows, movementRows, openCash] = await Promise.all([
        loadFullOrder(trx, id),
        trx('inventory').orderBy('created_at', 'desc'),
        trx('inventory_movements').orderBy('id', 'desc').limit(200),
        getOpenCashSession(trx)
      ]);

      return {
        workOrder,
        inventory: inventoryRows.map((r) => mapPart(r, { hideCosts: req.user.role !== 'admin' })),
        inventoryMovements: movementRows.map(mapMovement),
        currentCashSession: openCash ? await computeSessionTotals(trx, openCash) : null
      };
    });

    if (!result) {
      return res.status(404).json({ error: 'Orden de trabajo no encontrada' });
    }
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/approval', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const approvalStatus = String(req.body.approvalStatus || '');
    if (!['pendiente', 'aprobada', 'rechazada'].includes(approvalStatus)) {
      return res.status(400).json({ error: 'Estado de aprobación inválido' });
    }

    const workOrder = await db.transaction(async (trx) => {
      const existing = await trx('work_orders').where({ id }).first();
      if (!existing) return null;

      await trx('work_orders').where({ id }).update({
        approval_status: approvalStatus,
        updated_at: new Date()
      });

      await trx('work_order_logs').insert({
        work_order_id: id,
        from_status: existing.status,
        to_status: existing.status,
        note: `Cotización marcada como: ${approvalStatus}`,
        changed_by: req.user.email,
        created_at: new Date()
      });

      return loadFullOrder(trx, id);
    });

    if (!workOrder) {
      return res.status(404).json({ error: 'Orden de trabajo no encontrada' });
    }
    return res.json({ workOrder });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/payments', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const amount = Number(req.body.amount) || 0;
    const paymentMethod = String(req.body.paymentMethod || 'Efectivo');
    const note = String(req.body.note || '').trim() || 'Abono a orden de trabajo';

    if (amount <= 0) {
      return res.status(400).json({ error: 'El monto del abono debe ser mayor a cero' });
    }

    const result = await db.transaction(async (trx) => {
      const order = await trx('work_orders').where({ id }).first();
      if (!order) return null;

      const openCash = await getOpenCashSession(trx);
      await trx('work_order_payments').insert({
        id: 'pay_' + Date.now(),
        work_order_id: id,
        cash_session_id: openCash ? openCash.id : null,
        amount,
        payment_method: paymentMethod,
        note,
        created_by: req.user.email,
        created_at: new Date()
      });

      const nextPaid = Number(order.paid_amount || 0) + amount;
      const isPaid = nextPaid >= Number(order.total_amount || 0) && Number(order.total_amount || 0) > 0;

      await trx('work_orders').where({ id }).update({
        paid_amount: nextPaid,
        is_paid: isPaid || Boolean(order.is_paid),
        updated_at: new Date()
      });

      await trx('work_order_logs').insert({
        work_order_id: id,
        from_status: order.status,
        to_status: order.status,
        note: `Abono registrado: ${amount} (${paymentMethod})`,
        changed_by: req.user.email,
        created_at: new Date()
      });

      return {
        workOrder: await loadFullOrder(trx, id),
        currentCashSession: openCash ? await computeSessionTotals(trx, openCash) : null
      };
    });

    if (!result) {
      return res.status(404).json({ error: 'Orden de trabajo no encontrada' });
    }
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/photos', async (req, res, next) => {
  try {
    const { id } = req.params;
    const order = await db('work_orders').where({ id }).first();
    if (!order) {
      return res.status(404).json({ error: 'Orden de trabajo no encontrada' });
    }

    const imageBase64 = String(req.body.imageBase64 || '');
    const match = imageBase64.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ error: 'Formato de imagen inválido (usa JPG, PNG o WEBP)' });
    }

    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'La imagen supera el límite de 5 MB' });
    }

    const photoId = 'ph_' + Date.now();
    const orderDir = path.join(UPLOADS_ROOT, id);
    fs.mkdirSync(orderDir, { recursive: true });
    const filename = `${photoId}.${ext}`;
    fs.writeFileSync(path.join(orderDir, filename), buffer);

    const filePath = `/uploads/orders/${id}/${filename}`;
    const record = {
      id: photoId,
      work_order_id: id,
      file_path: filePath,
      caption: String(req.body.caption || '').trim(),
      stage: String(req.body.stage || 'recepcion'),
      uploaded_by: req.user.email,
      created_at: new Date()
    };

    await db('work_order_photos').insert(record);
    const workOrder = await loadFullOrder(db, id);
    return res.status(201).json({ photo: mapPhoto(record), workOrder });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id/photos/:photoId', requireRoles('admin', 'recepcion', 'mecanico'), async (req, res, next) => {
  try {
    const { id, photoId } = req.params;
    const photo = await db('work_order_photos').where({ id: photoId, work_order_id: id }).first();
    if (!photo) {
      return res.status(404).json({ error: 'Foto no encontrada' });
    }

    await db('work_order_photos').where({ id: photoId }).del();
    const diskPath = path.join(__dirname, '..', '..', photo.file_path.replace(/^\//, ''));
    if (fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
    }

    const workOrder = await loadFullOrder(db, id);
    return res.json({ deleted: true, workOrder });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/warranty', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const issueDescription = String(req.body.issueDescription || '').trim();
    if (!issueDescription) {
      return res.status(400).json({ error: 'Describe el motivo del reingreso por garantía' });
    }

    const workOrder = await db.transaction(async (trx) => {
      const parent = await trx('work_orders').where({ id }).first();
      if (!parent) return null;

      const maxRow = await trx('work_orders').max('order_number as maxNum').first();
      const nextNum = Math.max(1000, Number(maxRow?.maxNum) || 1000) + 1;
      const newId = 'ot-' + Date.now();

      await trx('work_orders').insert({
        id: newId,
        order_number: nextNum,
        vehicle_id: parent.vehicle_id,
        client_id: parent.client_id,
        mechanic_id: parent.mechanic_id,
        mechanic_name: parent.mechanic_name,
        status: 'recibida',
        approval_status: 'aprobada',
        tracking_code: `MF-${nextNum}`,
        warranty_days: parent.warranty_days || 30,
        parent_order_id: parent.id,
        entry_date: new Date(),
        issue_description: `[GARANTÍA Orden #${parent.order_number}] ${issueDescription}`,
        visual_check: parent.visual_check,
        total_amount: 0,
        paid_amount: 0,
        payment_method: 'Garantía',
        is_paid: false,
        created_at: new Date(),
        updated_at: new Date()
      });

      await trx('work_order_logs').insert({
        work_order_id: newId,
        from_status: null,
        to_status: 'recibida',
        note: `Reingreso por garantía de Orden #${parent.order_number}`,
        changed_by: req.user.email,
        created_at: new Date()
      });

      return loadFullOrder(trx, newId);
    });

    if (!workOrder) {
      return res.status(404).json({ error: 'Orden original no encontrada' });
    }
    return res.status(201).json({ workOrder });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/cancel', requireRoles('admin', 'recepcion'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await db.transaction(async (trx) => {
      const currentOrder = await trx('work_orders').where({ id }).first();
      if (!currentOrder) return null;

      const items = await trx('work_order_items').where({ work_order_id: id }).orderBy('id', 'asc');

      if (currentOrder.status !== 'cancelada') {
        const wasDeliveredOrPaid =
          currentOrder.status === 'entregada' || Boolean(currentOrder.is_paid);

        await trx('work_orders').where({ id }).update({
          status: 'cancelada',
          is_paid: false,
          paid_amount: 0,
          updated_at: new Date()
        });

        await trx('work_order_payments').where({ work_order_id: id }).del();

        if (wasDeliveredOrPaid) {
          for (const item of items) {
            if (item.item_type === 'part') {
              await adjustPartStock(trx, {
                partId: item.item_ref_id,
                qtyChange: Number(item.qty) || 1,
                movementType: 'devolucion_orden',
                referenceType: 'work_order_cancel',
                referenceId: id,
                note: `Anulación Orden #${currentOrder.order_number}`,
                createdBy: req.user.email
              });
            }
          }
        }

        await trx('work_order_logs').insert({
          work_order_id: id,
          from_status: currentOrder.status,
          to_status: 'cancelada',
          note: 'Orden anulada',
          changed_by: req.user.email,
          created_at: new Date()
        });
      }

      const [workOrder, inventoryRows, movementRows, openCash] = await Promise.all([
        loadFullOrder(trx, id),
        trx('inventory').orderBy('created_at', 'desc'),
        trx('inventory_movements').orderBy('id', 'desc').limit(200),
        getOpenCashSession(trx)
      ]);

      return {
        workOrder,
        inventory: inventoryRows.map((r) => mapPart(r, { hideCosts: req.user.role !== 'admin' })),
        inventoryMovements: movementRows.map(mapMovement),
        currentCashSession: openCash ? await computeSessionTotals(trx, openCash) : null
      };
    });

    if (!result) {
      return res.status(404).json({ error: 'Orden de trabajo no encontrada' });
    }
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requireRoles('admin'), async (req, res, next) => {
  try {
    const deleted = await db('work_orders').where({ id: req.params.id }).del();
    if (!deleted) {
      return res.status(404).json({ error: 'Orden de trabajo no encontrada' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

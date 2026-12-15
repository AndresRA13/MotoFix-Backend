const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken, requireRoles('admin'));

router.get('/summary', async (req, res, next) => {
  try {
    const now = new Date();
    const from = req.query.from
      ? new Date(`${req.query.from}T00:00:00`)
      : new Date(now.getFullYear(), now.getMonth(), 1);
    const to = req.query.to
      ? new Date(`${req.query.to}T23:59:59.999`)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const [orders, orderItems, sales, saleItems, expenses, mechanics, inventory] = await Promise.all([
      db('work_orders').whereNot('status', 'cancelada'),
      db('work_order_items'),
      db('sales').where({ is_cancelled: false }),
      db('sale_items'),
      db('expenses').whereBetween('expense_date', [from, to]),
      db('mechanics'),
      db('inventory')
    ]);

    const partCostFallback = {};
    for (const p of inventory) {
      partCostFallback[p.id] = Number(p.cost_price) || 0;
    }

    const itemsByOrder = {};
    for (const item of orderItems) {
      if (!itemsByOrder[item.work_order_id]) itemsByOrder[item.work_order_id] = [];
      itemsByOrder[item.work_order_id].push(item);
    }

    const itemsBySale = {};
    for (const item of saleItems) {
      if (!itemsBySale[item.sale_id]) itemsBySale[item.sale_id] = [];
      itemsBySale[item.sale_id].push(item);
    }

    const inRange = (d) => {
      if (!d) return false;
      const dt = new Date(d);
      return dt >= from && dt <= to;
    };

    const paidOrders = orders.filter(
      (o) => (Boolean(o.is_paid) || o.status === 'entregada') && inRange(o.delivery_date || o.entry_date)
    );
    const periodSales = sales.filter((s) => inRange(s.sale_date));

    let orderRevenue = 0;
    let laborRevenue = 0;
    let orderPartsRevenue = 0;
    let orderPartsCost = 0;

    const mechanicMap = {};
    for (const m of mechanics) {
      mechanicMap[m.id] = {
        mechanicId: m.id,
        mechanicName: m.name,
        commissionRate: Number(m.commission_rate) || 40,
        ordersCount: 0,
        laborRevenue: 0,
        totalBilled: 0,
        commissionAmount: 0
      };
    }

    for (const o of paidOrders) {
      const total = Number(o.total_amount) || 0;
      orderRevenue += total;
      const items = itemsByOrder[o.id] || [];
      let orderLabor = 0;

      for (const item of items) {
        const qty = Number(item.qty) || 1;
        const price = Number(item.price) || 0;
        const lineTotal = qty * price;
        if (item.item_type === 'service') {
          laborRevenue += lineTotal;
          orderLabor += lineTotal;
        } else {
          orderPartsRevenue += lineTotal;
          const unitCost =
            Number(item.cost_price) > 0
              ? Number(item.cost_price)
              : partCostFallback[item.item_ref_id] || 0;
          orderPartsCost += qty * unitCost;
        }
      }

      const mechKey = o.mechanic_id || o.mechanic_name || 'Sin asignar';
      if (!mechanicMap[mechKey]) {
        const matched = mechanics.find((m) => m.name === o.mechanic_name);
        mechanicMap[mechKey] = {
          mechanicId: matched?.id || null,
          mechanicName: o.mechanic_name || 'Sin asignar',
          commissionRate: matched ? Number(matched.commission_rate) || 40 : 40,
          ordersCount: 0,
          laborRevenue: 0,
          totalBilled: 0,
          commissionAmount: 0
        };
      }
      mechanicMap[mechKey].ordersCount += 1;
      mechanicMap[mechKey].laborRevenue += orderLabor;
      mechanicMap[mechKey].totalBilled += total;
    }

    let salesRevenue = 0;
    let salesCost = 0;
    for (const s of periodSales) {
      salesRevenue += Number(s.total_amount) || 0;
      const items = itemsBySale[s.id] || [];
      for (const item of items) {
        const qty = Number(item.qty) || 1;
        const unitCost =
          Number(item.cost_price) > 0
            ? Number(item.cost_price)
            : partCostFallback[item.part_id] || 0;
        salesCost += qty * unitCost;
      }
    }

    const mechanicCommissions = Object.values(mechanicMap)
      .filter((m) => m.ordersCount > 0)
      .map((m) => ({
        ...m,
        commissionAmount: Math.round((m.laborRevenue * m.commissionRate) / 100)
      }))
      .sort((a, b) => b.commissionAmount - a.commissionAmount);

    const totalCommissions = mechanicCommissions.reduce((sum, m) => sum + m.commissionAmount, 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const totalRevenue = orderRevenue + salesRevenue;
    const totalCostOfGoods = orderPartsCost + salesCost;
    const grossProfit = totalRevenue - totalCostOfGoods;
    const netProfit = grossProfit - totalExpenses - totalCommissions;

    res.json({
      from: from.toISOString(),
      to: to.toISOString(),
      totalRevenue,
      orderRevenue,
      salesRevenue,
      laborRevenue,
      partsRevenue: orderPartsRevenue + salesRevenue,
      totalCostOfGoods,
      grossProfit,
      totalExpenses,
      totalCommissions,
      netProfit,
      ordersCount: paidOrders.length,
      salesCount: periodSales.length,
      mechanicCommissions
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;


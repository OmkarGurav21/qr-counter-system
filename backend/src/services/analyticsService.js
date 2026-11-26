const db = require('../config/db');
const { getCafeDateString } = require('./etaService');

async function computeDailyMetrics(dateStr = getCafeDateString()) {
  const { rows: dayOrders } = await db.query(
    `SELECT id, customer_name, whatsapp_number, total_amount, estimated_minutes,
            paid_at, ready_at, created_at
     FROM orders
     WHERE order_date = $1 AND payment_status = 'paid'`,
    [dateStr]
  );

  const paidOrders = dayOrders.length;
  const grossRevenue = dayOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const avgOrderValue = paidOrders > 0 ? grossRevenue / paidOrders : 0;

  // Compute unique and repeat customers across all historical paid orders
  const dayNumbers = [...new Set(dayOrders.map((o) => o.whatsapp_number).filter(Boolean))];
  let repeatCustomers = 0;

  if (dayNumbers.length > 0) {
    const placeholders = dayNumbers.map((_, i) => `$${i + 1}`).join(',');
    const { rows: counts } = await db.query(
      `SELECT whatsapp_number, COUNT(*) AS total_orders
       FROM orders
       WHERE payment_status = 'paid' AND whatsapp_number IN (${placeholders})
       GROUP BY whatsapp_number`,
      dayNumbers
    );
    repeatCustomers = counts.filter((c) => Number(c.total_orders) > 1).length;
  }

  const uniqueCustomers = dayNumbers.length;
  const repeatRatePct = uniqueCustomers > 0 ? Math.round((repeatCustomers / uniqueCustomers) * 100) : 0;

  // Peak hour breakdown (in cafe timezone)
  const tz = process.env.CAFE_TIMEZONE || 'Asia/Kolkata';
  const hourBuckets = new Map();
  let prepSamples = [];

  for (const order of dayOrders) {
    const ts = new Date(order.paid_at || order.created_at);
    if (Number.isFinite(ts.getTime())) {
      const hourStr = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour: 'numeric',
        hour12: true,
      }).format(ts);
      const entry = hourBuckets.get(hourStr) || { hour: hourStr, orders: 0, revenue: 0 };
      entry.orders += 1;
      entry.revenue += Number(order.total_amount || 0);
      hourBuckets.set(hourStr, entry);
    }

    if (order.paid_at && order.ready_at) {
      const diffMins = (new Date(order.ready_at).getTime() - new Date(order.paid_at).getTime()) / 60000;
      if (Number.isFinite(diffMins) && diffMins >= 0 && diffMins <= 120) {
        prepSamples.push(diffMins);
      }
    }
  }

  const hourlyBreakdown = Array.from(hourBuckets.values()).sort((a, b) => b.orders - a.orders);
  const peakHourLabel = hourlyBreakdown.length
    ? `${hourlyBreakdown[0].hour} (${hourlyBreakdown[0].orders} orders)`
    : 'N/A';

  const avgActualPrepMinutes = prepSamples.length
    ? Number((prepSamples.reduce((a, b) => a + b, 0) / prepSamples.length).toFixed(1))
    : null;

  // Item breakdown
  const { rows: itemStats } = await db.query(
    `SELECT oi.menu_item_id, oi.item_name AS name,
            SUM(oi.qty) AS qty_sold,
            SUM(oi.qty * oi.unit_price) AS revenue
     FROM order_items oi
     JOIN orders o ON oi.order_id = o.id
     WHERE o.order_date = $1 AND o.payment_status = 'paid'
     GROUP BY oi.menu_item_id, oi.item_name
     ORDER BY qty_sold DESC`,
    [dateStr]
  );

  const topItems = itemStats.slice(0, 5).map((r) => ({
    id: r.menu_item_id,
    name: r.name,
    qtySold: Number(r.qty_sold),
    revenue: Number(r.revenue),
  }));

  const soldIds = new Set(itemStats.map((r) => r.menu_item_id));
  const { rows: activeMenu } = await db.query(
    'SELECT id, name, category, price FROM menu_items WHERE active = true'
  );
  const lowMovers = activeMenu
    .filter((m) => !soldIds.has(m.id))
    .slice(0, 5)
    .map((m) => ({ id: m.id, name: m.name, category: m.category, price: Number(m.price) }));

  return {
    date: dateStr,
    paidOrders,
    grossRevenue,
    avgOrderValue: Number(avgOrderValue.toFixed(2)),
    uniqueCustomers,
    repeatCustomers,
    repeatRatePct,
    peakHourLabel,
    avgActualPrepMinutes,
    topItems,
    lowMovers,
    hourlyBreakdown: hourlyBreakdown.slice(0, 6),
  };
}

async function getRecentCoOccurrencePairs() {
  const { rows } = await db.query(
    `SELECT oi.order_id, oi.menu_item_id, oi.item_name
     FROM order_items oi
     JOIN orders o ON oi.order_id = o.id
     WHERE o.payment_status = 'paid'
     ORDER BY o.id DESC
     LIMIT 400`
  );

  const byOrder = new Map();
  for (const r of rows) {
    if (!r.menu_item_id) continue;
    const list = byOrder.get(r.order_id) || [];
    list.push({ id: r.menu_item_id, name: r.item_name });
    byOrder.set(r.order_id, list);
  }

  const pairCounts = new Map();
  for (const items of byOrder.values()) {
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i];
        const b = items[j];
        if (a.id === b.id) continue;
        const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
        const existing = pairCounts.get(key) || { items: [a.name, b.name], count: 0 };
        existing.count += 1;
        pairCounts.set(key, existing);
      }
    }
  }

  return Array.from(pairCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

module.exports = {
  computeDailyMetrics,
  getRecentCoOccurrencePairs,
};

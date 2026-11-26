const db = require('../config/db');

function getCafeDateString(date = new Date()) {
  const tz = process.env.CAFE_TIMEZONE || 'Asia/Kolkata';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Predicts realistic counter pickup ETA (in minutes) from live kitchen queue depth
 * and item prep weights, factoring in parallel preparation across drinks & hot plates.
 */
async function predictQueueEta(candidateItems = []) {
  const { rows: activeOrders } = await db.query(
    `SELECT o.id, o.status, o.paid_at, o.created_at
     FROM orders o
     WHERE o.payment_status = 'paid' AND o.status IN ('queued', 'preparing')
     ORDER BY o.paid_at ASC, o.id ASC`
  );

  let queueLoadMinutes = 0;
  let queuedCount = 0;
  let preparingCount = 0;

  if (activeOrders.length > 0) {
    const orderIds = activeOrders.map((o) => o.id);
    const placeholders = orderIds.map((_, idx) => `$${idx + 1}`).join(',');
    const { rows: activeItems } = await db.query(
      `SELECT oi.order_id, oi.qty, COALESCE(m.prep_minutes, 4) AS prep_minutes
       FROM order_items oi
       LEFT JOIN menu_items m ON oi.menu_item_id = m.id
       WHERE oi.order_id IN (${placeholders})`,
      orderIds
    );

    const itemsByOrder = new Map();
    for (const row of activeItems) {
      const list = itemsByOrder.get(row.order_id) || [];
      list.push(row);
      itemsByOrder.set(row.order_id, list);
    }

    const nowMs = Date.now();
    for (const order of activeOrders) {
      if (order.status === 'queued') queuedCount += 1;
      if (order.status === 'preparing') preparingCount += 1;

      const items = itemsByOrder.get(order.id) || [];
      const orderWork = estimateItemsPrepMinutes(items);
      const startedMs = new Date(order.paid_at || order.created_at).getTime();
      const elapsedMins = Number.isFinite(startedMs) ? Math.max(0, (nowMs - startedMs) / 60000) : 0;

      // Orders already preparing have consumed part of their prep budget
      const remaining = order.status === 'preparing'
        ? Math.max(1.5, orderWork * 0.65 - elapsedMins * 0.5)
        : orderWork * 0.6;
      queueLoadMinutes += remaining;
    }
  }

  const candidatePrep = candidateItems.length > 0
    ? estimateItemsPrepMinutes(candidateItems)
    : 4;

  // Parallel kitchen efficiency dampens steep linear growth during rush
  const dampenedQueue = Math.min(28, Math.round(queueLoadMinutes * 0.72));
  const estimatedMinutes = Math.max(3, Math.min(40, Math.round(candidatePrep + dampenedQueue)));

  let loadLabel = 'Fast Counter';
  if (activeOrders.length >= 6) loadLabel = 'Peak Rush';
  else if (activeOrders.length >= 3) loadLabel = 'Steady Queue';

  return {
    estimatedMinutes,
    ordersAhead: activeOrders.length,
    queuedCount,
    preparingCount,
    loadLabel,
  };
}

function estimateItemsPrepMinutes(items = []) {
  if (!items.length) return 3;
  let maxSinglePrep = 2;
  let totalQty = 0;

  for (const item of items) {
    const prep = Number(item.prep_minutes || 4);
    const qty = Number(item.qty || 1);
    if (prep > maxSinglePrep) maxSinglePrep = prep;
    totalQty += qty;
  }

  // Dominant dish + minor batch overhead for extra items
  return Math.max(2, maxSinglePrep + Math.max(0, totalQty - 1) * 0.65);
}

module.exports = {
  getCafeDateString,
  predictQueueEta,
  estimateItemsPrepMinutes,
};

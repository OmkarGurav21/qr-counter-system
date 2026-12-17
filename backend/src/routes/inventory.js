const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { getCafeDateString } = require('../services/etaService');
const { recordActivity } = require('../services/activityLogService');

const VALID_STATUSES = new Set(['ok', 'low', 'out']);

function broadcastInventoryUpdate(req, payload = {}) {
  const io = req.app.get('io');
  if (io) {
    io.to('admin').emit('inventory-updated', payload);
    io.to('kitchen').emit('inventory-updated', payload);
  }
}

// GET /api/inventory/summary?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get('/summary', async (req, res) => {
  const today = getCafeDateString();
  const from = String(req.query.from || today);
  const to = String(req.query.to || today);

  try {
    const [ordersRes, lineItemsRes, menuRes, stockRes, restocksRes] = await Promise.all([
      db.query(
        `SELECT id, total_amount
         FROM orders
         WHERE payment_status = 'paid' AND order_date >= $1 AND order_date <= $2`,
        [from, to]
      ),
      db.query(
        `SELECT oi.menu_item_id, oi.item_name, oi.unit_price, oi.qty,
                COALESCE(m.cost_price, 0) AS cost_price
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         LEFT JOIN menu_items m ON m.id = oi.menu_item_id
         WHERE o.payment_status = 'paid' AND o.order_date >= $1 AND o.order_date <= $2`,
        [from, to]
      ),
      db.query('SELECT id, cost_price FROM menu_items'),
      db.query(
        `SELECT id, name, category, unit, par_level, status, current_qty,
                last_checked_by, last_checked_at, active, created_at
         FROM stock_items
         WHERE active = true
         ORDER BY CASE status WHEN 'out' THEN 0 WHEN 'low' THEN 1 ELSE 2 END, category ASC, id ASC`
      ),
      db.query(
        `SELECT id, stock_item_id, item_name, qty_label, total_cost, supplier, notes, restocked_at, created_at
         FROM stock_restocks
         WHERE restocked_at >= $1 AND restocked_at <= $2
         ORDER BY restocked_at DESC, id DESC`,
        [from, to]
      ),
    ]);

    const grossRevenue = ordersRes.rows.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const orderCount = ordersRes.rows.length;

    let estimatedCogs = 0;
    const itemMap = new Map();
    for (const li of lineItemsRes.rows) {
      const qty = Number(li.qty || 0);
      const unitPrice = Number(li.unit_price || 0);
      const costPrice = Number(li.cost_price || 0);
      const lineRev = unitPrice * qty;
      const lineCost = costPrice * qty;
      estimatedCogs += lineCost;

      const key = li.menu_item_id || li.item_name;
      const prev = itemMap.get(key) || {
        menu_item_id: li.menu_item_id,
        item_name: li.item_name,
        units_sold: 0,
        revenue: 0,
        cost: 0,
        has_cost: costPrice > 0,
      };
      prev.units_sold += qty;
      prev.revenue += lineRev;
      prev.cost += lineCost;
      prev.has_cost = prev.has_cost || costPrice > 0;
      itemMap.set(key, prev);
    }

    const topItems = Array.from(itemMap.values())
      .map((item) => ({
        ...item,
        revenue: Number(item.revenue.toFixed(2)),
        cost: Number(item.cost.toFixed(2)),
        profit: Number((item.revenue - item.cost).toFixed(2)),
      }))
      .sort((a, b) => b.units_sold - a.units_sold)
      .slice(0, 6);

    const restocks = restocksRes.rows.map((r) => ({
      ...r,
      total_cost: Number(r.total_cost || 0),
    }));
    const restockSpend = restocks.reduce((sum, r) => sum + Number(r.total_cost || 0), 0);

    const cashProfit = grossRevenue - restockSpend;
    const cashMarginPct = grossRevenue > 0 ? Math.round((cashProfit / grossRevenue) * 100) : 0;
    const menuMarginProfit = grossRevenue - estimatedCogs;
    const itemsWithCostCount = menuRes.rows.filter((m) => Number(m.cost_price || 0) > 0).length;

    const stockItems = stockRes.rows;
    const counts = {
      total: stockItems.length,
      ok: stockItems.filter((s) => s.status === 'ok').length,
      low: stockItems.filter((s) => s.status === 'low').length,
      out: stockItems.filter((s) => s.status === 'out').length,
    };

    res.json({
      from,
      to,
      profitPulse: {
        grossRevenue: Number(grossRevenue.toFixed(2)),
        orderCount,
        restockSpend: Number(restockSpend.toFixed(2)),
        cashProfit: Number(cashProfit.toFixed(2)),
        cashMarginPct,
        estimatedCogs: Number(estimatedCogs.toFixed(2)),
        menuMarginProfit: Number(menuMarginProfit.toFixed(2)),
        itemsWithCostCount,
        totalMenuItems: menuRes.rows.length,
        topItems,
      },
      stockItems,
      restocks,
      counts,
    });
  } catch (err) {
    console.error('Error fetching inventory summary:', err);
    res.status(500).json({ error: 'Failed to load inventory & profit summary' });
  }
});

// POST /api/inventory/items - Add a new raw stock / supply item
router.post('/items', async (req, res) => {
  const { name, category = 'Kitchen Prep', unit = 'units', par_level = '', current_qty = '', status = 'ok' } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Stock item name is required' });
  }
  const safeStatus = VALID_STATUSES.has(String(status).toLowerCase()) ? String(status).toLowerCase() : 'ok';

  try {
    const { rows } = await db.query(
      `INSERT INTO stock_items (name, category, unit, par_level, status, current_qty, active)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING *`,
      [
        String(name).trim(),
        String(category || 'Kitchen Prep').trim(),
        String(unit || 'units').trim(),
        String(par_level || '').trim(),
        safeStatus,
        String(current_qty || '').trim(),
      ]
    );
    broadcastInventoryUpdate(req, { action: 'item_created', id: rows[0].id });
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Error creating stock item:', err);
    res.status(500).json({ error: 'Failed to add stock item' });
  }
});

// PUT /api/inventory/items/:id - Update status or details of a stock item
router.put('/items/:id', async (req, res) => {
  const { id } = req.params;
  const { name, category, unit, par_level, status, current_qty, last_checked_by } = req.body;

  if (status !== undefined && !VALID_STATUSES.has(String(status).toLowerCase())) {
    return res.status(400).json({ error: 'Status must be ok, low, or out' });
  }

  try {
    const touchChecked = status !== undefined || current_qty !== undefined;
    const { rows } = await db.query(
      `UPDATE stock_items
       SET name = COALESCE($1, name),
           category = COALESCE($2, category),
           unit = COALESCE($3, unit),
           par_level = COALESCE($4, par_level),
           status = COALESCE($5, status),
           current_qty = COALESCE($6, current_qty),
           last_checked_by = COALESCE($7, last_checked_by),
           last_checked_at = CASE WHEN $8 THEN CURRENT_TIMESTAMP ELSE last_checked_at END
       WHERE id = $9
       RETURNING *`,
      [
        name !== undefined ? String(name).trim() : null,
        category !== undefined ? String(category).trim() : null,
        unit !== undefined ? String(unit).trim() : null,
        par_level !== undefined ? String(par_level).trim() : null,
        status !== undefined ? String(status).toLowerCase() : null,
        current_qty !== undefined ? String(current_qty).trim() : null,
        last_checked_by !== undefined ? String(last_checked_by).trim() : null,
        Boolean(touchChecked),
        Number(id),
      ]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Stock item not found' });
    }

    broadcastInventoryUpdate(req, { action: 'item_updated', id: rows[0].id, status: rows[0].status });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating stock item:', err);
    res.status(500).json({ error: 'Failed to update stock item' });
  }
});

// POST /api/inventory/eod-check - Batch EOD closing check from Kitchen/Staff
router.post('/eod-check', async (req, res) => {
  const { updates, checked_by = 'Kitchen Staff' } = req.body;
  if (!Array.isArray(updates) || updates.length === 0) {
    return res.status(400).json({ error: 'Updates array is required' });
  }

  try {
    let okCount = 0;
    let lowCount = 0;
    let outCount = 0;

    await db.transaction(async (tx) => {
      for (const u of updates) {
        const safeStatus = VALID_STATUSES.has(String(u.status).toLowerCase())
          ? String(u.status).toLowerCase()
          : 'ok';
        if (safeStatus === 'ok') okCount += 1;
        else if (safeStatus === 'low') lowCount += 1;
        else if (safeStatus === 'out') outCount += 1;

        await tx.query(
          `UPDATE stock_items
           SET status = $1,
               current_qty = COALESCE($2, current_qty),
               last_checked_by = $3,
               last_checked_at = CURRENT_TIMESTAMP
           WHERE id = $4`,
          [
            safeStatus,
            u.current_qty !== undefined ? String(u.current_qty).trim() : null,
            String(checked_by || 'Kitchen Staff').trim(),
            Number(u.id),
          ]
        );
      }
    });

    await recordActivity(
      {
        screen: 'Kitchen',
        action: 'eod_stock_check',
        actor: String(checked_by || 'Kitchen Staff').trim(),
        summary: `Closing stock check: ${okCount} OK, ${lowCount} Low, ${outCount} Out`,
      },
      req.app.get('io')
    );

    broadcastInventoryUpdate(req, { action: 'eod_check', okCount, lowCount, outCount });
    res.json({ saved: updates.length, okCount, lowCount, outCount });
  } catch (err) {
    console.error('Error saving EOD stock check:', err);
    res.status(500).json({ error: 'Failed to save closing stock check' });
  }
});

// DELETE /api/inventory/items/:id
router.delete('/items/:id', async (req, res) => {
  try {
    const { rows } = await db.query('DELETE FROM stock_items WHERE id = $1 RETURNING id', [
      Number(req.params.id),
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Stock item not found' });
    }
    broadcastInventoryUpdate(req, { action: 'item_deleted', id: rows[0].id });
    res.json({ deleted: true, id: rows[0].id });
  } catch (err) {
    console.error('Error deleting stock item:', err);
    res.status(500).json({ error: 'Failed to delete stock item' });
  }
});

// POST /api/inventory/restocks - Log a supplier restock bill & mark item OK
router.post('/restocks', async (req, res) => {
  const {
    stock_item_id = null,
    item_name,
    qty_label = '',
    total_cost,
    supplier = '',
    notes = '',
    restocked_at,
  } = req.body;

  if (!item_name || total_cost === undefined || Number.isNaN(Number(total_cost))) {
    return res.status(400).json({ error: 'Item name and restock cost are required' });
  }

  const dateStr = String(restocked_at || getCafeDateString());

  try {
    const created = await db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `INSERT INTO stock_restocks (stock_item_id, item_name, qty_label, total_cost, supplier, notes, restocked_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          stock_item_id ? Number(stock_item_id) : null,
          String(item_name).trim(),
          String(qty_label || '').trim(),
          Math.max(0, Number(total_cost)),
          String(supplier || '').trim(),
          String(notes || '').trim(),
          dateStr,
        ]
      );

      if (stock_item_id) {
        await tx.query(
          `UPDATE stock_items
           SET status = 'ok',
               current_qty = CASE WHEN $1 <> '' THEN $1 ELSE current_qty END,
               last_checked_by = 'Owner Restock',
               last_checked_at = CURRENT_TIMESTAMP
           WHERE id = $2`,
          [String(qty_label || '').trim(), Number(stock_item_id)]
        );
      }

      return rows[0];
    });

    await recordActivity(
      {
        screen: 'Admin',
        action: 'stock_restocked',
        actor: 'Owner',
        summary: `Restocked "${created.item_name}" (${created.qty_label || 'batch'}) for ₹${Number(created.total_cost).toFixed(0)}`,
      },
      req.app.get('io')
    );

    broadcastInventoryUpdate(req, { action: 'restock_logged', id: created.id });
    res.status(201).json({ ...created, total_cost: Number(created.total_cost || 0) });
  } catch (err) {
    console.error('Error logging restock:', err);
    res.status(500).json({ error: 'Failed to log restock' });
  }
});

// DELETE /api/inventory/restocks/:id
router.delete('/restocks/:id', async (req, res) => {
  try {
    const { rows } = await db.query('DELETE FROM stock_restocks WHERE id = $1 RETURNING id', [
      Number(req.params.id),
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Restock entry not found' });
    }
    broadcastInventoryUpdate(req, { action: 'restock_deleted', id: rows[0].id });
    res.json({ deleted: true, id: rows[0].id });
  } catch (err) {
    console.error('Error deleting restock:', err);
    res.status(500).json({ error: 'Failed to delete restock' });
  }
});

module.exports = router;

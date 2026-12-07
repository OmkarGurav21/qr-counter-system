const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { getCafeDateString, predictQueueEta } = require('../services/etaService');
const { createCheckoutSession, verifyPaymentSignature } = require('../services/paymentService');
const {
  normalizeWhatsAppNumber,
  sendOrderReceipt,
  sendOrderReadyAlert,
} = require('../services/whatsappService');
const { generateDynamicCartUpsells } = require('../services/aiService');

function safeParseJson(str, fallback = []) {
  try {
    return JSON.parse(str || '[]');
  } catch {
    return fallback;
  }
}

async function getOrderWithDetails(orderId) {
  const { rows: orders } = await db.query(
    `SELECT id, token_no, table_no, order_date, customer_name, whatsapp_number, notes,
            total_amount, estimated_minutes, payment_status, payment_provider,
            payment_order_id, payment_id, status, whatsapp_receipt_status,
            whatsapp_ready_status, paid_at, ready_at, completed_at, created_at
     FROM orders
     WHERE id = $1`,
    [Number(orderId)]
  );

  if (orders.length === 0) return null;

  const { rows: items } = await db.query(
    `SELECT oi.id, oi.menu_item_id, oi.item_name AS name, oi.unit_price AS price, oi.qty
     FROM order_items oi
     WHERE oi.order_id = $1
     ORDER BY oi.id ASC`,
    [Number(orderId)]
  );

  const { rows: whatsappLogs } = await db.query(
    `SELECT id, message_type, body, provider, delivery_status, provider_message_id, created_at
     FROM whatsapp_logs
     WHERE order_id = $1
     ORDER BY id ASC`,
    [Number(orderId)]
  );

  return {
    ...orders[0],
    total_amount: Number(orders[0].total_amount),
    items: items.map((i) => ({ ...i, price: Number(i.price) })),
    whatsappLogs,
  };
}

// GET /api/orders/eta - Current kitchen queue load & estimated wait time
router.get('/eta', async (req, res) => {
  try {
    const eta = await predictQueueEta([]);
    res.json(eta);
  } catch (err) {
    console.error('Error predicting ETA:', err);
    res.status(500).json({ error: 'Failed to predict ETA' });
  }
});

// POST /api/orders/upsells - Automated AI bag-aware upsell recommendations
router.post('/upsells', async (req, res) => {
  try {
    const cartItemIds = Array.isArray(req.body?.cartItemIds)
      ? req.body.cartItemIds.map(Number).filter(Boolean)
      : [];

    if (cartItemIds.length === 0) {
      return res.json({ suggestions: [] });
    }

    const settingsRes = await db.query('SELECT ai_upsells_enabled FROM cafe_settings WHERE id = 1');
    if (settingsRes.rows[0] && settingsRes.rows[0].ai_upsells_enabled === false) {
      return res.json({ suggestions: [] });
    }

    const { rows: activeMenu } = await db.query(
      'SELECT id, name, category, description, price, prep_minutes, is_veg, upsell_targets, active FROM menu_items WHERE active = true'
    );

    const byId = new Map(activeMenu.map((m) => [m.id, m]));
    const cartItems = cartItemIds.map((id) => byId.get(id)).filter(Boolean);
    const result = await generateDynamicCartUpsells({ cartItems, activeMenu });

    res.json(result);
  } catch (err) {
    console.error('Error resolving cart upsells:', err);
    res.status(500).json({ error: 'Failed to resolve upsells' });
  }
});

// GET /api/orders/whatsapp-logs - Recent WhatsApp message outbox for Admin
router.get('/whatsapp-logs', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT w.*, o.token_no, o.customer_name
       FROM whatsapp_logs w
       LEFT JOIN orders o ON w.order_id = o.id
       ORDER BY w.id DESC
       LIMIT 50`
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching WhatsApp logs:', err);
    res.status(500).json({ error: 'Failed to fetch WhatsApp logs' });
  }
});

// GET /api/orders/kitchen - Only PAID orders reach the kitchen display!
router.get('/kitchen', async (req, res) => {
  try {
    const { rows: orders } = await db.query(
      `SELECT id, token_no, table_no, order_date, customer_name, whatsapp_number, notes,
              total_amount, estimated_minutes, status, paid_at, ready_at, created_at
       FROM orders
       WHERE payment_status = 'paid' AND status IN ('queued', 'preparing', 'ready')
       ORDER BY paid_at ASC, id ASC`
    );

    if (orders.length === 0) {
      return res.json([]);
    }

    const orderIds = orders.map((o) => o.id);
    const placeholders = orderIds.map((_, idx) => `$${idx + 1}`).join(',');
    const { rows: allItems } = await db.query(
      `SELECT order_id, menu_item_id, item_name AS name, unit_price AS price, qty
       FROM order_items
       WHERE order_id IN (${placeholders})
       ORDER BY id ASC`,
      orderIds
    );

    const itemsByOrder = new Map();
    for (const item of allItems) {
      const list = itemsByOrder.get(item.order_id) || [];
      list.push({ ...item, price: Number(item.price) });
      itemsByOrder.set(item.order_id, list);
    }

    res.json(
      orders.map((order) => ({
        ...order,
        total_amount: Number(order.total_amount),
        items: itemsByOrder.get(order.id) || [],
      }))
    );
  } catch (err) {
    console.error('Error fetching kitchen orders:', err);
    res.status(500).json({ error: 'Failed to fetch kitchen orders' });
  }
});

// POST /api/orders/checkout - Create unpaid order & payment session (not sent to kitchen yet)
router.post('/checkout', async (req, res) => {
  const { customer_name, whatsapp_number, notes = '', items, table_no } = req.body;
  const cleanName = String(customer_name || '').trim();
  const normalizedPhone = normalizeWhatsAppNumber(whatsapp_number);
  const parsedTableNo =
    table_no !== undefined && table_no !== null && String(table_no).trim() !== ''
      ? Number.parseInt(String(table_no), 10)
      : null;
  const validTableNo =
    Number.isInteger(parsedTableNo) && parsedTableNo > 0 && parsedTableNo <= 200
      ? parsedTableNo
      : null;

  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ error: 'Please enter your name' });
  }
  if (!normalizedPhone || normalizedPhone.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit WhatsApp number' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Your cart is empty' });
  }

  try {
    // Validate items & compute authoritative prices from DB
    const requestedIds = [...new Set(items.map((i) => Number(i.menu_item_id)).filter(Boolean))];
    if (requestedIds.length === 0) {
      return res.status(400).json({ error: 'Invalid cart items' });
    }

    const placeholders = requestedIds.map((_, idx) => `$${idx + 1}`).join(',');
    const { rows: dbItems } = await db.query(
      `SELECT id, name, price, prep_minutes, active FROM menu_items WHERE id IN (${placeholders})`,
      requestedIds
    );
    const dbItemMap = new Map(dbItems.map((m) => [m.id, m]));

    const lineItems = [];
    let totalAmount = 0;
    for (const reqItem of items) {
      const menuRow = dbItemMap.get(Number(reqItem.menu_item_id));
      const qty = Math.max(1, Math.min(50, Math.floor(Number(reqItem.qty) || 0)));
      if (!menuRow || !menuRow.active) {
        return res.status(400).json({ error: 'One or more selected items are unavailable' });
      }
      totalAmount += Number(menuRow.price) * qty;
      lineItems.push({
        menu_item_id: menuRow.id,
        name: menuRow.name,
        price: Number(menuRow.price),
        prep_minutes: Number(menuRow.prep_minutes || 4),
        qty,
      });
    }

    const [eta, settingsRes] = await Promise.all([
      predictQueueEta(lineItems),
      db.query('SELECT cafe_name, upi_id FROM cafe_settings WHERE id = 1'),
    ]);
    const cafeName = settingsRes.rows[0]?.cafe_name || 'Garix Brew & Bite';
    const upiId = settingsRes.rows[0]?.upi_id || 'garixcafe@upi';
    const orderDate = getCafeDateString();

    const createdOrder = await db.transaction(async (tx) => {
      const { rows } = await tx.query(
        `INSERT INTO orders
           (order_date, table_no, customer_name, whatsapp_number, notes, total_amount, estimated_minutes, payment_status, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', 'awaiting_payment')
         RETURNING *`,
        [
          orderDate,
          validTableNo,
          cleanName,
          normalizedPhone,
          String(notes || '').trim(),
          totalAmount,
          eta.estimatedMinutes,
        ]
      );
      const order = rows[0];

      for (const li of lineItems) {
        await tx.query(
          `INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, qty)
           VALUES ($1, $2, $3, $4, $5)`,
          [order.id, li.menu_item_id, li.name, li.price, li.qty]
        );
      }

      return order;
    });

    const session = await createCheckoutSession({
      orderId: createdOrder.id,
      amountInr: totalAmount,
      customerName: cleanName,
      whatsappNumber: normalizedPhone,
      cafeName,
    });

    await db.query(
      'UPDATE orders SET payment_provider = $1, payment_order_id = $2 WHERE id = $3',
      [session.provider, session.paymentOrderId, createdOrder.id]
    );

    res.status(201).json({
      orderId: createdOrder.id,
      tableNo: validTableNo,
      amount: totalAmount,
      estimatedMinutes: eta.estimatedMinutes,
      ordersAhead: eta.ordersAhead,
      upiId,
      customer: {
        name: cleanName,
        whatsappNumber: normalizedPhone,
      },
      payment: session,
    });
  } catch (err) {
    console.error('Checkout error:', err);
    res.status(500).json({ error: err.message || 'Failed to initiate checkout' });
  }
});

// POST /api/orders/:id/verify-payment - Verify payment, assign Token #, send to Kitchen & WhatsApp!
router.post('/:id/verify-payment', async (req, res) => {
  const orderId = Number(req.params.id);
  const { payment_order_id, payment_id, signature } = req.body;

  try {
    const existingRes = await db.query('SELECT * FROM orders WHERE id = $1', [orderId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const existing = existingRes.rows[0];

    // Idempotent return if already paid
    if (existing.payment_status === 'paid') {
      const full = await getOrderWithDetails(orderId);
      return res.json({ order: full, alreadyPaid: true });
    }

    const isValid = verifyPaymentSignature({
      provider: existing.payment_provider,
      orderId,
      paymentOrderId: payment_order_id || existing.payment_order_id,
      paymentId: payment_id || `demo_pay_${Date.now()}`,
      signature,
    });

    if (!isValid) {
      await db.query("UPDATE orders SET payment_status = 'failed' WHERE id = $1", [orderId]);
      return res.status(400).json({ error: 'Payment signature verification failed' });
    }

    const { rows: itemRows } = await db.query(
      `SELECT oi.qty, COALESCE(m.prep_minutes, 4) AS prep_minutes
       FROM order_items oi
       LEFT JOIN menu_items m ON oi.menu_item_id = m.id
       WHERE oi.order_id = $1`,
      [orderId]
    );
    const freshEta = await predictQueueEta(itemRows);
    const paidTimestamp = new Date().toISOString();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await db.transaction(async (tx) => {
          const tokenRes = await tx.query(
            `SELECT COALESCE(MAX(token_no), 100) + 1 AS next_token
             FROM orders
             WHERE order_date = $1 AND payment_status = 'paid'`,
            [existing.order_date]
          );
          const nextToken = Number(tokenRes.rows[0].next_token || 101) + attempt;

          await tx.query(
            `UPDATE orders
             SET token_no = $1,
                 payment_status = 'paid',
                 payment_id = $2,
                 status = 'queued',
                 estimated_minutes = $3,
                 paid_at = $4
             WHERE id = $5 AND payment_status != 'paid'`,
            [
              nextToken,
              payment_id || `demo_pay_${Date.now()}`,
              freshEta.estimatedMinutes,
              paidTimestamp,
              orderId,
            ]
          );
        });
        break;
      } catch (err) {
        if (!/unique|constraint/i.test(String(err.message || '')) || attempt === 4) throw err;
      }
    }

    const io = req.app.get('io');
    const settingsRes = await db.query('SELECT cafe_name FROM cafe_settings WHERE id = 1');
    const cafeName = settingsRes.rows[0]?.cafe_name || 'Garix Brew & Bite';

    const completeOrder = await getOrderWithDetails(orderId);

    // Emit paid order to Kitchen & customer live tracker
    if (io) {
      io.to('kitchen').emit('new-order', completeOrder);
      io.to(`order:${orderId}`).emit('order-updated', completeOrder);
    }

    // Dispatch WhatsApp confirmation with Token # & order summary
    const whatsappLog = await sendOrderReceipt({ cafeName, order: completeOrder, io });
    const updatedOrder = await getOrderWithDetails(orderId);

    res.json({ order: updatedOrder, whatsappLog });
  } catch (err) {
    console.error('Payment verification error:', err);
    res.status(500).json({ error: 'Failed to verify payment' });
  }
});

// PUT /api/orders/:id/status - Kitchen transitions (queued -> preparing -> ready -> completed)
router.put('/:id/status', async (req, res) => {
  const orderId = Number(req.params.id);
  const { status } = req.body;
  const validStatuses = ['queued', 'preparing', 'ready', 'completed'];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  try {
    const existingRes = await db.query('SELECT * FROM orders WHERE id = $1', [orderId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const existing = existingRes.rows[0];
    if (existing.payment_status !== 'paid') {
      return res.status(400).json({ error: 'Unpaid orders cannot enter kitchen workflow' });
    }

    const nowIso = new Date().toISOString();
    const readyAt = status === 'ready' && !existing.ready_at ? nowIso : existing.ready_at;
    const completedAt = status === 'completed' && !existing.completed_at ? nowIso : existing.completed_at;

    await db.query(
      `UPDATE orders
       SET status = $1, ready_at = $2, completed_at = $3
       WHERE id = $4`,
      [status, readyAt, completedAt, orderId]
    );

    const io = req.app.get('io');
    let updatedOrder = await getOrderWithDetails(orderId);

    if (status === 'ready' && existing.status !== 'ready') {
      const settingsRes = await db.query('SELECT cafe_name FROM cafe_settings WHERE id = 1');
      const cafeName = settingsRes.rows[0]?.cafe_name || 'Garix Brew & Bite';
      await sendOrderReadyAlert({ cafeName, order: updatedOrder, io });
      updatedOrder = await getOrderWithDetails(orderId);
    }

    if (io) {
      io.to('kitchen').emit('order-updated', updatedOrder);
      io.to(`order:${orderId}`).emit('order-updated', updatedOrder);
    }

    res.json(updatedOrder);
  } catch (err) {
    console.error('Error updating order status:', err);
    res.status(500).json({ error: 'Failed to update order status' });
  }
});

function csvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// PUT /api/orders/table/:tableNo/complete - Mark all active paid orders for a table as completed/served
router.put('/table/:tableNo/complete', async (req, res) => {
  const tableNo = Number.parseInt(req.params.tableNo, 10);
  if (!Number.isInteger(tableNo) || tableNo <= 0) {
    return res.status(400).json({ error: 'Valid table number is required' });
  }

  try {
    const completedAt = new Date().toISOString();
    const { rows } = await db.query(
      `UPDATE orders
       SET status = 'completed', completed_at = COALESCE(completed_at, $1)
       WHERE table_no = $2 AND payment_status = 'paid' AND status IN ('queued', 'preparing', 'ready')
       RETURNING id`,
      [completedAt, tableNo]
    );

    const io = req.app.get('io');
    if (io) {
      io.to('kitchen').emit('table-completed', { table_no: tableNo, completedCount: rows.length });
      for (const row of rows) {
        const full = await getOrderWithDetails(row.id);
        if (full) io.to(`order:${row.id}`).emit('order-updated', full);
      }
    }

    res.json({ table_no: tableNo, completedCount: rows.length });
  } catch (err) {
    console.error('Error settling table orders:', err);
    res.status(500).json({ error: 'Failed to settle table orders' });
  }
});

// GET /api/orders/export - POS / Tally / Vyapar / Inventory compatible export (CSV or JSON)
router.get('/export', async (req, res) => {
  const format = String(req.query.format || 'json').toLowerCase();
  const type = String(req.query.type || 'orders').toLowerCase();
  const today = getCafeDateString();
  const from = String(req.query.from || today);
  const to = String(req.query.to || today);

  try {
    const { rows: orders } = await db.query(
      `SELECT id, token_no, table_no, order_date, customer_name, whatsapp_number, notes,
              total_amount, payment_status, payment_provider, payment_id, status,
              paid_at, ready_at, completed_at, created_at
       FROM orders
       WHERE payment_status = 'paid' AND order_date >= $1 AND order_date <= $2
       ORDER BY id DESC`,
      [from, to]
    );

    const { rows: lineItems } = await db.query(
      `SELECT oi.order_id, oi.menu_item_id, oi.item_name, oi.unit_price, oi.qty,
              COALESCE(m.category, 'Counter') AS category
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN menu_items m ON m.id = oi.menu_item_id
       WHERE o.payment_status = 'paid' AND o.order_date >= $1 AND o.order_date <= $2
       ORDER BY oi.order_id DESC, oi.id ASC`,
      [from, to]
    );

    if (type === 'inventory') {
      const { rows: allMenu } = await db.query(
        'SELECT id, name, category, price, active FROM menu_items ORDER BY id ASC'
      );
      const soldMap = new Map();
      for (const li of lineItems) {
        const key = li.menu_item_id || li.item_name;
        const prev = soldMap.get(key) || { units_sold: 0, gross_sales: 0 };
        soldMap.set(key, {
          units_sold: prev.units_sold + Number(li.qty || 0),
          gross_sales: prev.gross_sales + Number(li.unit_price || 0) * Number(li.qty || 0),
        });
      }
      const inventoryRows = allMenu.map((m) => {
        const agg = soldMap.get(m.id) || { units_sold: 0, gross_sales: 0 };
        return {
          sku_code: `GRX-${String(m.id).padStart(3, '0')}`,
          menu_item_id: m.id,
          item_name: m.name,
          category: m.category,
          unit_price: Number(m.price),
          units_sold: agg.units_sold,
          gross_sales: Number(agg.gross_sales.toFixed(2)),
          active: Boolean(m.active),
        };
      });

      if (format === 'csv') {
        const header = 'sku_code,menu_item_id,item_name,category,unit_price,units_sold,gross_sales,active';
        const lines = inventoryRows.map((r) =>
          [r.sku_code, r.menu_item_id, r.item_name, r.category, r.unit_price, r.units_sold, r.gross_sales, r.active]
            .map(csvCell)
            .join(',')
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="garix-inventory-${from}-to-${to}.csv"`);
        return res.send([header, ...lines].join('\n'));
      }
      return res.json({ from, to, count: inventoryRows.length, inventory: inventoryRows });
    }

    const itemsByOrder = new Map();
    for (const li of lineItems) {
      const list = itemsByOrder.get(li.order_id) || [];
      list.push({
        sku_code: li.menu_item_id ? `GRX-${String(li.menu_item_id).padStart(3, '0')}` : '',
        menu_item_id: li.menu_item_id,
        item_name: li.item_name,
        category: li.category,
        qty: Number(li.qty),
        unit_price: Number(li.unit_price),
        line_total: Number((Number(li.unit_price) * Number(li.qty)).toFixed(2)),
      });
      itemsByOrder.set(li.order_id, list);
    }

    const enriched = orders.map((o) => ({
      ...o,
      total_amount: Number(o.total_amount),
      items: itemsByOrder.get(o.id) || [],
    }));

    if (format === 'csv') {
      const header =
        'order_id,token_no,service_target,order_date,paid_at,customer_name,whatsapp_number,sku_code,item_name,category,qty,unit_price,line_total,order_total,payment_provider,payment_id,status,kitchen_notes';
      const lines = [];
      for (const ord of enriched) {
        const targetLabel = ord.table_no ? `Table #${ord.table_no}` : 'Counter';
        if (ord.items.length === 0) {
          lines.push(
            [
              ord.id,
              ord.token_no || ord.id,
              targetLabel,
              ord.order_date,
              ord.paid_at || ord.created_at,
              ord.customer_name,
              ord.whatsapp_number,
              '',
              '',
              '',
              0,
              0,
              0,
              ord.total_amount,
              ord.payment_provider || '',
              ord.payment_id || '',
              ord.status,
              ord.notes || '',
            ]
              .map(csvCell)
              .join(',')
          );
        } else {
          for (const li of ord.items) {
            lines.push(
              [
                ord.id,
                ord.token_no || ord.id,
                targetLabel,
                ord.order_date,
                ord.paid_at || ord.created_at,
                ord.customer_name,
                ord.whatsapp_number,
                li.sku_code,
                li.item_name,
                li.category,
                li.qty,
                li.unit_price,
                li.line_total,
                ord.total_amount,
                ord.payment_provider || '',
                ord.payment_id || '',
                ord.status,
                ord.notes || '',
              ]
                .map(csvCell)
                .join(',')
            );
          }
        }
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="garix-orders-${from}-to-${to}.csv"`);
      return res.send([header, ...lines].join('\n'));
    }

    res.json({ from, to, count: enriched.length, orders: enriched });
  } catch (err) {
    console.error('Error exporting orders:', err);
    res.status(500).json({ error: 'Failed to export billing & inventory data' });
  }
});

// PUT /api/orders/:id/notes - Save kitchen/billing remark on an order
router.put('/:id/notes', async (req, res) => {
  const orderId = Number(req.params.id);
  const notes = String(req.body?.notes ?? '').trim();
  try {
    const { rows } = await db.query('SELECT id FROM orders WHERE id = $1', [orderId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Order not found' });

    await db.query('UPDATE orders SET notes = $1 WHERE id = $2', [notes, orderId]);
    const updatedOrder = await getOrderWithDetails(orderId);
    const io = req.app.get('io');
    if (io) {
      io.to('kitchen').emit('order-updated', updatedOrder);
      io.to(`order:${orderId}`).emit('order-updated', updatedOrder);
    }
    res.json(updatedOrder);
  } catch (err) {
    console.error('Error updating order notes:', err);
    res.status(500).json({ error: 'Failed to save kitchen note' });
  }
});

// GET /api/orders/:id - Customer live order tracking endpoint
router.get('/:id', async (req, res) => {
  try {
    const order = await getOrderWithDetails(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    const eta = await predictQueueEta([]);
    res.json({ order, queueEta: eta });
  } catch (err) {
    console.error('Error fetching order:', err);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

module.exports = router;

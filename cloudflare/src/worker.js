import { DurableObject } from 'cloudflare:workers';

export class RealtimeHub extends DurableObject {
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }
    const url = new URL(request.url);
    const room = url.searchParams.get('room') || 'kitchen';

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server, [room]);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message === 'string' && message.includes('ping')) {
      ws.send(JSON.stringify({ event: 'pong', ts: Date.now() }));
    }
  }

  async webSocketClose(ws, code, reason) {
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
      ws.close(code, reason);
    } else {
      ws.close();
    }
  }

  async webSocketError(ws) {
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // Ignore already closed socket
    }
  }

  async broadcast(room, event, payload) {
    const message = JSON.stringify({ event, payload });
    const targets = this.ctx.getWebSockets(room);
    for (const client of targets) {
      if (client.readyState === 1 || client.readyState === WebSocket.OPEN) {
        try {
          client.send(message);
        } catch {
          // Socket may close concurrently
        }
      }
    }
  }
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      ...extraHeaders,
    },
  });
}

function safeParseJson(str, fallback = []) {
  try {
    return JSON.parse(str || '[]');
  } catch {
    return fallback;
  }
}

function normalizeMenuRow(row) {
  if (!row) return row;
  return {
    ...row,
    price: Number(row.price),
    prep_minutes: Number(row.prep_minutes || 4),
    is_veg: Boolean(row.is_veg),
    active: Boolean(row.active),
    upsell_targets: safeParseJson(row.upsell_targets, []),
  };
}

function getCafeDateString(env, date = new Date()) {
  const tz = env.CAFE_TIMEZONE || 'Asia/Kolkata';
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

function normalizeWhatsAppNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

function getPaymentMode(env) {
  const configured = (env.PAYMENT_MODE || 'auto').toLowerCase();
  const hasRzp = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  if (configured === 'demo') return 'demo';
  if (configured === 'razorpay') return hasRzp ? 'razorpay' : 'demo';
  return hasRzp ? 'razorpay' : 'demo';
}

function getWhatsAppMode(env) {
  const configured = (env.WHATSAPP_MODE || 'auto').toLowerCase();
  const hasMeta = Boolean(env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_ACCESS_TOKEN);
  const hasN8n = Boolean(env.N8N_WHATSAPP_WEBHOOK_URL);
  if (configured === 'sandbox') return 'sandbox';
  if (configured === 'n8n') return hasN8n ? 'n8n' : 'sandbox';
  if (configured === 'meta') return hasMeta ? 'meta' : 'sandbox';
  if (hasMeta) return 'meta';
  if (hasN8n) return 'n8n';
  return 'sandbox';
}

async function hmacSha256Hex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyHmacSha256Hex(secret, message, providedHex) {
  if (!providedHex || typeof providedHex !== 'string') return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const cleanHex = providedHex.trim();
  if (cleanHex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(cleanHex)) return false;
  const sigBytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < sigBytes.length; i += 1) {
    sigBytes[i] = parseInt(cleanHex.slice(i * 2, i * 2 + 2), 16);
  }
  return crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(message));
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
  return Math.max(2, maxSinglePrep + Math.max(0, totalQty - 1) * 0.65);
}

async function predictQueueEta(env, candidateItems = []) {
  const { results: activeOrders } = await env.DB.prepare(
    `SELECT id, status, paid_at, created_at
     FROM orders
     WHERE payment_status = 'paid' AND status IN ('queued', 'preparing')
     ORDER BY paid_at ASC, id ASC`
  ).all();

  let queueLoadMinutes = 0;
  let queuedCount = 0;
  let preparingCount = 0;

  if (activeOrders.length > 0) {
    const ids = activeOrders.map((o) => o.id);
    const placeholders = ids.map(() => '?').join(',');
    const { results: activeItems } = await env.DB.prepare(
      `SELECT oi.order_id, oi.qty, COALESCE(m.prep_minutes, 4) AS prep_minutes
       FROM order_items oi
       LEFT JOIN menu_items m ON oi.menu_item_id = m.id
       WHERE oi.order_id IN (${placeholders})`
    )
      .bind(...ids)
      .all();

    const byOrder = new Map();
    for (const row of activeItems) {
      const list = byOrder.get(row.order_id) || [];
      list.push(row);
      byOrder.set(row.order_id, list);
    }

    const nowMs = Date.now();
    for (const order of activeOrders) {
      if (order.status === 'queued') queuedCount += 1;
      if (order.status === 'preparing') preparingCount += 1;
      const orderWork = estimateItemsPrepMinutes(byOrder.get(order.id) || []);
      const startedMs = new Date(order.paid_at || order.created_at).getTime();
      const elapsed = Number.isFinite(startedMs) ? Math.max(0, (nowMs - startedMs) / 60000) : 0;
      const remaining =
        order.status === 'preparing'
          ? Math.max(1.5, orderWork * 0.65 - elapsed * 0.5)
          : orderWork * 0.6;
      queueLoadMinutes += remaining;
    }
  }

  const candidatePrep = candidateItems.length > 0 ? estimateItemsPrepMinutes(candidateItems) : 4;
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

async function getOrderWithDetails(env, orderId) {
  const order = await env.DB.prepare(
    `SELECT id, token_no, order_date, customer_name, whatsapp_number, notes,
            total_amount, estimated_minutes, payment_status, payment_provider,
            payment_order_id, payment_id, status, whatsapp_receipt_status,
            whatsapp_ready_status, paid_at, ready_at, completed_at, created_at
     FROM orders WHERE id = ?`
  )
    .bind(Number(orderId))
    .first();

  if (!order) return null;

  const { results: items } = await env.DB.prepare(
    `SELECT id, menu_item_id, item_name AS name, unit_price AS price, qty
     FROM order_items WHERE order_id = ? ORDER BY id ASC`
  )
    .bind(Number(orderId))
    .all();

  const { results: whatsappLogs } = await env.DB.prepare(
    `SELECT id, message_type, body, provider, delivery_status, provider_message_id, created_at
     FROM whatsapp_logs WHERE order_id = ? ORDER BY id ASC`
  )
    .bind(Number(orderId))
    .all();

  return {
    ...order,
    total_amount: Number(order.total_amount),
    items: items.map((i) => ({ ...i, price: Number(i.price) })),
    whatsappLogs,
  };
}

async function broadcastEvent(env, room, event, payload) {
  const stub = env.REALTIME_HUB.getByName('global-hub');
  await stub.broadcast(room, event, payload);
}

function buildReceiptMessage(cafeName, order) {
  const lines = (order.items || [])
    .map((i) => `• ${i.qty}x ${i.name} — ₹${Number(i.price) * i.qty}`)
    .join('\n');
  const noteLine = order.notes ? `\n📝 Note: ${order.notes}` : '';

  return [
    `✅ *Order Confirmed — Token #${order.token_no}*`,
    `Hi ${order.customer_name}, thanks for ordering at *${cafeName}*!`,
    '',
    `🧾 *Order Details:*`,
    lines,
    noteLine,
    '',
    `💳 Paid: *₹${Number(order.total_amount).toFixed(0)}* (${order.payment_provider === 'razorpay' ? 'Verified Online' : 'UPI Sandbox'})`,
    `⏱ Est. Pickup: *~${order.estimated_minutes} mins*`,
    '',
    `We'll message you right here as soon as *Token #${order.token_no}* is ready at the counter!`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

function buildReadyMessage(cafeName, order) {
  return [
    `🔔 *Token #${order.token_no} is READY!*`,
    `Hi ${order.customer_name}, your order from *${cafeName}* is hot & ready at the pickup counter.`,
    '',
    `Please show *Token #${order.token_no}* at the counter to collect.`,
  ].join('\n');
}

async function dispatchWhatsApp(env, { orderId = null, recipient, messageType, body, templateName = '', templateParams = [] }) {
  const toDigits = normalizeWhatsAppNumber(recipient);
  const mode = getWhatsAppMode(env);
  let deliveryStatus = 'simulated';
  let provider = 'sandbox';
  let providerMessageId = `sim_wamid_${Date.now()}`;
  let errorDetail = null;

  if (mode === 'meta' && toDigits) {
    provider = 'meta_cloud';
    const version = env.WHATSAPP_API_VERSION || 'v21.0';
    const endpoint = `https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
    const payload = templateName
      ? {
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'en' },
            components: templateParams.length
              ? [{ type: 'body', parameters: templateParams.map((t) => ({ type: 'text', text: String(t) })) }]
              : undefined,
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'text',
          text: { preview_url: false, body },
        };

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.error?.message || `Meta API HTTP ${resp.status}`);
      deliveryStatus = 'sent';
      providerMessageId = json?.messages?.[0]?.id || providerMessageId;
    } catch (err) {
      deliveryStatus = 'failed';
      errorDetail = err.message;
    }
  } else if (mode === 'n8n' && toDigits) {
    provider = 'n8n';
    try {
      const resp = await fetch(env.N8N_WHATSAPP_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'qr-counter-system-cf',
          orderId,
          recipient: toDigits,
          messageType,
          body,
          templateName: templateName || null,
          templateParams,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.message || `n8n webhook HTTP ${resp.status}`);
      deliveryStatus = 'sent';
      providerMessageId = json?.messages?.[0]?.id || json?.executionId || `n8n_${Date.now()}`;
    } catch (err) {
      deliveryStatus = 'failed';
      errorDetail = err.message;
    }
  }

  const inserted = await env.DB.prepare(
    `INSERT INTO whatsapp_logs
       (order_id, recipient, message_type, body, provider, delivery_status, provider_message_id, error_detail)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING *`
  )
    .bind(orderId, toDigits, messageType, body, provider, deliveryStatus, providerMessageId, errorDetail)
    .first();

  if (orderId) {
    await broadcastEvent(env, `order:${orderId}`, 'whatsapp-dispatched', inserted);
  }
  await broadcastEvent(env, 'admin', 'whatsapp-dispatched', inserted);

  return inserted;
}

async function callGeminiStructured(env, { input, schema }) {
  if (!env.GEMINI_API_KEY) return null;
  const model = env.GEMINI_MODEL || 'gemini-3.8-flash';
  const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': env.GEMINI_API_KEY,
      'Content-Type': 'application/json',
      'Api-Revision': '2026-05-20',
    },
    body: JSON.stringify({
      model,
      input,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini API HTTP ${resp.status}: ${errText}`);
  }

  const data = await resp.json();
  const outputText =
    data.output_text ||
    data.steps
      ?.filter((s) => s.type === 'model_output')
      .flatMap((s) => s.content || [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('') ||
    '{}';
  return { model, parsed: JSON.parse(outputText) };
}

function parseMenuTextFallback(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const items = [];
  let currentCategory = 'Signature';

  for (const line of lines) {
    if (!/\d/.test(line) && line.length <= 32) {
      currentCategory = line.replace(/[:\-–—]+$/, '').trim() || currentCategory;
      continue;
    }
    const match = line.match(/^(.+?)\s*(?:[-–—:]|₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)\s*$/i);
    if (match) {
      const name = match[1].replace(/[•*|-]+/g, '').trim();
      const price = Number(match[2]);
      if (name && Number.isFinite(price) && price > 0) {
        const lower = name.toLowerCase();
        const isBev = /(coffee|chai|tea|latte|espresso|shake|juice|cooler|mojito|soda)/.test(lower);
        const isNonVeg = /(chicken|egg|mutton|fish|prawn|bacon|ham|keema)/.test(lower);
        items.push({
          name,
          category: isBev ? 'Coffee & Chai' : currentCategory,
          description: '',
          price,
          prep_minutes: isBev ? 3 : 5,
          is_veg: !isNonVeg,
        });
      }
    }
  }
  return items;
}

function buildFallbackPairings(activeMenu) {
  const drinks = activeMenu.filter((m) => /coffee|chai|tea|drink|beverage|brew/i.test(`${m.category} ${m.name}`));
  const bites = activeMenu.filter((m) => !/coffee|chai|tea|drink|beverage|brew/i.test(`${m.category} ${m.name}`));
  return activeMenu.map((item) => {
    const isDrink = /coffee|chai|tea|drink|beverage|brew/i.test(`${item.category} ${item.name}`);
    const pool = isDrink ? bites : drinks;
    const candidates = (pool.length ? pool : activeMenu.filter((x) => x.id !== item.id))
      .filter((x) => x.id !== item.id)
      .sort((a, b) => Number(a.price) - Number(b.price))
      .slice(0, 2);
    return {
      source_item_id: item.id,
      targets: candidates.map((c) => ({
        item_id: c.id,
        pitch: isDrink
          ? `Add ${c.name} for just ₹${Number(c.price).toFixed(0)}`
          : `Pair with ${c.name} (₹${Number(c.price).toFixed(0)})`,
      })),
    };
  });
}

async function computeDailyMetrics(env, dateStr) {
  const { results: dayOrders } = await env.DB.prepare(
    `SELECT id, customer_name, whatsapp_number, total_amount, estimated_minutes,
            paid_at, ready_at, created_at
     FROM orders WHERE order_date = ? AND payment_status = 'paid'`
  )
    .bind(dateStr)
    .all();

  const paidOrders = dayOrders.length;
  const grossRevenue = dayOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const avgOrderValue = paidOrders > 0 ? grossRevenue / paidOrders : 0;

  const dayNumbers = [...new Set(dayOrders.map((o) => o.whatsapp_number).filter(Boolean))];
  let repeatCustomers = 0;

  if (dayNumbers.length > 0) {
    const ph = dayNumbers.map(() => '?').join(',');
    const { results: counts } = await env.DB.prepare(
      `SELECT whatsapp_number, COUNT(*) AS total_orders
       FROM orders WHERE payment_status = 'paid' AND whatsapp_number IN (${ph})
       GROUP BY whatsapp_number`
    )
      .bind(...dayNumbers)
      .all();
    repeatCustomers = counts.filter((c) => Number(c.total_orders) > 1).length;
  }

  const uniqueCustomers = dayNumbers.length;
  const repeatRatePct = uniqueCustomers > 0 ? Math.round((repeatCustomers / uniqueCustomers) * 100) : 0;

  const tz = env.CAFE_TIMEZONE || 'Asia/Kolkata';
  const hourBuckets = new Map();
  const prepSamples = [];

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
      const diff = (new Date(order.ready_at).getTime() - new Date(order.paid_at).getTime()) / 60000;
      if (Number.isFinite(diff) && diff >= 0 && diff <= 120) prepSamples.push(diff);
    }
  }

  const hourlyBreakdown = Array.from(hourBuckets.values()).sort((a, b) => b.orders - a.orders);
  const peakHourLabel = hourlyBreakdown.length
    ? `${hourlyBreakdown[0].hour} (${hourlyBreakdown[0].orders} orders)`
    : 'N/A';
  const avgActualPrepMinutes = prepSamples.length
    ? Number((prepSamples.reduce((a, b) => a + b, 0) / prepSamples.length).toFixed(1))
    : null;

  const { results: itemStats } = await env.DB.prepare(
    `SELECT oi.menu_item_id, oi.item_name AS name,
            SUM(oi.qty) AS qty_sold,
            SUM(oi.qty * oi.unit_price) AS revenue
     FROM order_items oi
     JOIN orders o ON oi.order_id = o.id
     WHERE o.order_date = ? AND o.payment_status = 'paid'
     GROUP BY oi.menu_item_id, oi.item_name
     ORDER BY qty_sold DESC`
  )
    .bind(dateStr)
    .all();

  const topItems = itemStats.slice(0, 5).map((r) => ({
    id: r.menu_item_id,
    name: r.name,
    qtySold: Number(r.qty_sold),
    revenue: Number(r.revenue),
  }));

  const soldIds = new Set(itemStats.map((r) => r.menu_item_id));
  const { results: activeMenu } = await env.DB.prepare(
    'SELECT id, name, category, price FROM menu_items WHERE active = 1'
  ).all();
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

function buildFallbackDigestNarrative(cafeName, metrics) {
  const topLine = metrics.topItems.length
    ? `${metrics.topItems[0].name} (${metrics.topItems[0].qtySold} sold)`
    : 'No paid orders yet';
  const slowLine = metrics.lowMovers.length
    ? metrics.lowMovers[0].name
    : 'All active items had orders';

  const headline =
    metrics.paidOrders > 0
      ? `₹${metrics.grossRevenue.toFixed(0)} across ${metrics.paidOrders} counter orders (${metrics.repeatRatePct}% repeat)`
      : 'Quiet day — ready for tomorrow’s counter rush';

  const insights = [
    `Top seller: ${topLine}. Peak rush window: ${metrics.peakHourLabel}.`,
    `Repeat visitors: ${metrics.repeatCustomers} of ${metrics.uniqueCustomers} customers (${metrics.repeatRatePct}%) ordered before via WhatsApp.`,
    metrics.lowMovers.length
      ? `Slow mover alert: ${slowLine} had low movement today — consider pairing it as a cart upsell.`
      : 'Healthy velocity across your active menu items today.',
  ];

  const promo_idea =
    metrics.topItems.length && metrics.lowMovers.length
      ? `Bundle "${metrics.topItems[0].name} + ${metrics.lowMovers[0].name}" as a counter combo with ₹10 off to lift average ticket size.`
      : 'Feature your fastest-prep drink + snack pairing at the top of the checkout upsell bar.';

  const whatsapp_summary = [
    `📊 *${cafeName} — Daily AI Digest (${metrics.date})*`,
    `• Paid Orders: *${metrics.paidOrders}*`,
    `• Revenue: *₹${metrics.grossRevenue.toFixed(0)}* (Avg ₹${metrics.avgOrderValue.toFixed(0)})`,
    `• Repeat Customers: *${metrics.repeatCustomers}/${metrics.uniqueCustomers}* (${metrics.repeatRatePct}%)`,
    `• Peak Rush: *${metrics.peakHourLabel}*`,
    `• Top Item: *${topLine}*`,
    '',
    `💡 *Tomorrow's Move:* ${promo_idea}`,
  ].join('\n');

  return {
    engine: 'deterministic-digest',
    headline,
    insights,
    promo_idea,
    whatsapp_summary,
  };
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return jsonResponse({}, 204);
    }

    const url = new URL(request.url);
    const { pathname } = url;

    // WebSocket upgrade routed to Durable Object Hub
    if (pathname === '/ws') {
      const stub = env.REALTIME_HUB.getByName('global-hub');
      return stub.fetch(request);
    }

    // API Router
    if (pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, url, env, ctx);
      } catch (err) {
        console.error('Worker API error:', err);
        return jsonResponse({ error: err.message || 'Internal error' }, 500);
      }
    }

    // Serve Cloudflare Workers Static Assets when attached
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response(
      `<!doctype html><html><body style="font-family:sans-serif;padding:40px;background:#141519;color:#fff">
        <h1>QR Counter System API &amp; WebSockets Live</h1>
        <p>Cloudflare Worker + D1 + Durable Objects are live. Run <code>npm run cf:deploy</code> to attach the static frontend assets.</p>
        <p><a href="/api/health" style="color:#f97316">/api/health</a> · <a href="/api/menu" style="color:#f97316">/api/menu</a></p>
      </body></html>`,
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  },
};

async function handleApi(request, url, env, ctx) {
  const { pathname } = url;
  const method = request.method;

  if (pathname === '/api/health' && method === 'GET') {
    await env.DB.prepare('SELECT 1 AS ok').first();
    return jsonResponse({
      status: 'ok',
      mode: 'counter-pickup',
      database: 'cloudflare-d1',
      timestamp: new Date().toISOString(),
    });
  }

  // MENU ROUTES
  if (pathname === '/api/menu' && method === 'GET') {
    const [{ results }, eta, cafe] = await Promise.all([
      env.DB.prepare(
        `SELECT id, name, category, description, price, prep_minutes, is_veg, active, upsell_targets
         FROM menu_items WHERE active = 1 ORDER BY category ASC, id ASC`
      ).all(),
      predictQueueEta(env, []),
      env.DB.prepare('SELECT cafe_name, tagline, upi_id, ai_upsells_enabled FROM cafe_settings WHERE id = 1').first(),
    ]);

    return jsonResponse({
      items: results.map(normalizeMenuRow),
      eta,
      cafe: cafe
        ? { ...cafe, ai_upsells_enabled: Boolean(cafe.ai_upsells_enabled) }
        : { cafe_name: 'Garix Brew & Bite', tagline: 'Scan · Pay · Pick Up at Counter', ai_upsells_enabled: true },
    });
  }

  if (pathname === '/api/menu/all' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT id, name, category, description, price, prep_minutes, is_veg, active, upsell_targets, created_at
       FROM menu_items ORDER BY id ASC`
    ).all();
    return jsonResponse(results.map(normalizeMenuRow));
  }

  if (pathname === '/api/menu' && method === 'POST') {
    const body = await request.json();
    const { name, category = 'Signature', description = '', price, prep_minutes = 4, is_veg = true } = body || {};
    if (!name || price === undefined || Number.isNaN(Number(price))) {
      return jsonResponse({ error: 'Valid name and price are required' }, 400);
    }
    const created = await env.DB.prepare(
      `INSERT INTO menu_items (name, category, description, price, prep_minutes, is_veg, active)
       VALUES (?, ?, ?, ?, ?, ?, 1) RETURNING *`
    )
      .bind(
        String(name).trim(),
        String(category || 'Signature').trim(),
        String(description || '').trim(),
        Number(price),
        Math.max(1, Math.min(45, Number(prep_minutes) || 4)),
        is_veg ? 1 : 0
      )
      .first();
    return jsonResponse(normalizeMenuRow(created), 201);
  }

  if (pathname === '/api/menu/bulk' && method === 'POST') {
    const { items } = await request.json();
    if (!Array.isArray(items) || items.length === 0) {
      return jsonResponse({ error: 'Items array is required' }, 400);
    }
    const inserted = [];
    for (const item of items) {
      if (!item?.name || item.price === undefined || Number.isNaN(Number(item.price))) continue;
      const row = await env.DB.prepare(
        `INSERT INTO menu_items (name, category, description, price, prep_minutes, is_veg, active)
         VALUES (?, ?, ?, ?, ?, ?, 1) RETURNING *`
      )
        .bind(
          String(item.name).trim(),
          String(item.category || 'Signature').trim(),
          String(item.description || '').trim(),
          Number(item.price),
          Math.max(1, Math.min(45, Number(item.prep_minutes) || 4)),
          item.is_veg !== false ? 1 : 0
        )
        .first();
      inserted.push(normalizeMenuRow(row));
    }
    return jsonResponse({ importedCount: inserted.length, items: inserted }, 201);
  }

  const menuIdMatch = pathname.match(/^\/api\/menu\/(\d+)$/);
  if (menuIdMatch) {
    const itemId = Number(menuIdMatch[1]);
    if (method === 'PUT') {
      const body = await request.json();
      const updated = await env.DB.prepare(
        `UPDATE menu_items
         SET name = COALESCE(?, name),
             category = COALESCE(?, category),
             description = COALESCE(?, description),
             price = COALESCE(?, price),
             prep_minutes = COALESCE(?, prep_minutes),
             is_veg = COALESCE(?, is_veg),
             active = COALESCE(?, active)
         WHERE id = ? RETURNING *`
      )
        .bind(
          body.name !== undefined ? String(body.name).trim() : null,
          body.category !== undefined ? String(body.category).trim() : null,
          body.description !== undefined ? String(body.description).trim() : null,
          body.price !== undefined ? Number(body.price) : null,
          body.prep_minutes !== undefined ? Math.max(1, Number(body.prep_minutes)) : null,
          body.is_veg !== undefined ? (body.is_veg ? 1 : 0) : null,
          body.active !== undefined ? (body.active ? 1 : 0) : null,
          itemId
        )
        .first();
      if (!updated) return jsonResponse({ error: 'Menu item not found' }, 404);
      return jsonResponse(normalizeMenuRow(updated));
    }
    if (method === 'DELETE') {
      const deleted = await env.DB.prepare('DELETE FROM menu_items WHERE id = ? RETURNING id')
        .bind(itemId)
        .first();
      if (!deleted) return jsonResponse({ error: 'Menu item not found' }, 404);
      return jsonResponse({ deleted: true, id: deleted.id });
    }
  }

  // ORDER ROUTES
  if (pathname === '/api/orders/eta' && method === 'GET') {
    return jsonResponse(await predictQueueEta(env, []));
  }

  if (pathname === '/api/orders/upsells' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const cartItemIds = Array.isArray(body?.cartItemIds) ? body.cartItemIds.map(Number).filter(Boolean) : [];
    if (cartItemIds.length === 0) return jsonResponse({ suggestions: [] });

    const settings = await env.DB.prepare('SELECT ai_upsells_enabled FROM cafe_settings WHERE id = 1').first();
    if (settings && !settings.ai_upsells_enabled) return jsonResponse({ suggestions: [] });

    const { results: activeMenu } = await env.DB.prepare(
      'SELECT id, name, category, description, price, prep_minutes, is_veg, upsell_targets FROM menu_items WHERE active = 1'
    ).all();
    const byId = new Map(activeMenu.map((m) => [m.id, m]));
    const inCart = new Set(cartItemIds);
    const candidates = new Map();

    for (const cid of cartItemIds) {
      const source = byId.get(cid);
      if (!source) continue;
      for (const t of safeParseJson(source.upsell_targets, [])) {
        if (inCart.has(t.item_id)) continue;
        const target = byId.get(t.item_id);
        if (!target || candidates.has(target.id)) continue;
        candidates.set(target.id, {
          id: target.id,
          name: target.name,
          category: target.category,
          price: Number(target.price),
          prep_minutes: Number(target.prep_minutes || 3),
          is_veg: Boolean(target.is_veg),
          pitch: t.pitch || `Pairs well with ${source.name}`,
        });
      }
    }
    return jsonResponse({ suggestions: Array.from(candidates.values()).slice(0, 2) });
  }

  if (pathname === '/api/orders/whatsapp-logs' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT w.*, o.token_no, o.customer_name
       FROM whatsapp_logs w
       LEFT JOIN orders o ON w.order_id = o.id
       ORDER BY w.id DESC LIMIT 50`
    ).all();
    return jsonResponse(results);
  }

  if (pathname === '/api/orders/kitchen' && method === 'GET') {
    const { results: orders } = await env.DB.prepare(
      `SELECT id, token_no, order_date, customer_name, whatsapp_number, notes,
              total_amount, estimated_minutes, status, paid_at, ready_at, created_at
       FROM orders
       WHERE payment_status = 'paid' AND status IN ('queued', 'preparing', 'ready')
       ORDER BY paid_at ASC, id ASC`
    ).all();

    if (orders.length === 0) return jsonResponse([]);

    const ids = orders.map((o) => o.id);
    const ph = ids.map(() => '?').join(',');
    const { results: items } = await env.DB.prepare(
      `SELECT order_id, menu_item_id, item_name AS name, unit_price AS price, qty
       FROM order_items WHERE order_id IN (${ph}) ORDER BY id ASC`
    )
      .bind(...ids)
      .all();

    const byOrder = new Map();
    for (const i of items) {
      const list = byOrder.get(i.order_id) || [];
      list.push({ ...i, price: Number(i.price) });
      byOrder.set(i.order_id, list);
    }

    return jsonResponse(
      orders.map((o) => ({
        ...o,
        total_amount: Number(o.total_amount),
        items: byOrder.get(o.id) || [],
      }))
    );
  }

  if (pathname === '/api/orders/checkout' && method === 'POST') {
    const body = await request.json();
    const cleanName = String(body.customer_name || '').trim();
    const normalizedPhone = normalizeWhatsAppNumber(body.whatsapp_number);
    const items = body.items;

    if (cleanName.length < 2) return jsonResponse({ error: 'Please enter your name' }, 400);
    if (normalizedPhone.length < 10) return jsonResponse({ error: 'Please enter a valid 10-digit WhatsApp number' }, 400);
    if (!Array.isArray(items) || items.length === 0) return jsonResponse({ error: 'Your cart is empty' }, 400);

    const requestedIds = [...new Set(items.map((i) => Number(i.menu_item_id)).filter(Boolean))];
    if (requestedIds.length === 0) return jsonResponse({ error: 'Invalid cart items' }, 400);

    const ph = requestedIds.map(() => '?').join(',');
    const { results: dbItems } = await env.DB.prepare(
      `SELECT id, name, price, prep_minutes, active FROM menu_items WHERE id IN (${ph})`
    )
      .bind(...requestedIds)
      .all();
    const itemMap = new Map(dbItems.map((m) => [m.id, m]));

    const lineItems = [];
    let totalAmount = 0;
    for (const reqItem of items) {
      const row = itemMap.get(Number(reqItem.menu_item_id));
      const qty = Math.max(1, Math.min(50, Math.floor(Number(reqItem.qty) || 0)));
      if (!row || !row.active) {
        return jsonResponse({ error: 'One or more selected items are unavailable' }, 400);
      }
      totalAmount += Number(row.price) * qty;
      lineItems.push({
        menu_item_id: row.id,
        name: row.name,
        price: Number(row.price),
        prep_minutes: Number(row.prep_minutes || 4),
        qty,
      });
    }

    const [eta, settings] = await Promise.all([
      predictQueueEta(env, lineItems),
      env.DB.prepare('SELECT cafe_name, upi_id FROM cafe_settings WHERE id = 1').first(),
    ]);
    const cafeName = settings?.cafe_name || 'Garix Brew & Bite';
    const upiId = settings?.upi_id || 'garixcafe@upi';
    const orderDate = getCafeDateString(env);

    const createdOrder = await env.DB.prepare(
      `INSERT INTO orders
         (order_date, customer_name, whatsapp_number, notes, total_amount, estimated_minutes, payment_status, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', 'awaiting_payment') RETURNING *`
    )
      .bind(orderDate, cleanName, normalizedPhone, String(body.notes || '').trim(), totalAmount, eta.estimatedMinutes)
      .first();

    await env.DB.batch(
      lineItems.map((li) =>
        env.DB.prepare(
          `INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, qty)
           VALUES (?, ?, ?, ?, ?)`
        ).bind(createdOrder.id, li.menu_item_id, li.name, li.price, li.qty)
      )
    );

    const mode = getPaymentMode(env);
    const amountPaise = Math.round(totalAmount * 100);
    let session;

    if (mode === 'razorpay') {
      const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
      const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: `order_${createdOrder.id}_${Date.now()}`,
          notes: { internal_order_id: String(createdOrder.id), customer_name: cleanName, whatsapp_number: normalizedPhone },
        }),
      });
      if (!rzpResp.ok) throw new Error(`Razorpay order creation failed: ${await rzpResp.text()}`);
      const rzp = await rzpResp.json();
      session = { provider: 'razorpay', paymentOrderId: rzp.id, amountPaise, currency: 'INR', keyId: env.RAZORPAY_KEY_ID, cafeName };
    } else {
      const randBytes = new Uint8Array(4);
      crypto.getRandomValues(randBytes);
      const hex = Array.from(randBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
      const paymentOrderId = `demo_ord_${createdOrder.id}_${hex}`;
      const secret = env.DEMO_CHECKOUT_SECRET || 'garix-demo-checkout-secret';
      const demoSignature = await hmacSha256Hex(secret, `${createdOrder.id}:${paymentOrderId}`);
      session = { provider: 'demo', paymentOrderId, amountPaise, currency: 'INR', demoSignature, cafeName };
    }

    await env.DB.prepare('UPDATE orders SET payment_provider = ?, payment_order_id = ? WHERE id = ?')
      .bind(session.provider, session.paymentOrderId, createdOrder.id)
      .run();

    return jsonResponse(
      {
        orderId: createdOrder.id,
        amount: totalAmount,
        estimatedMinutes: eta.estimatedMinutes,
        ordersAhead: eta.ordersAhead,
        upiId,
        customer: { name: cleanName, whatsappNumber: normalizedPhone },
        payment: session,
      },
      201
    );
  }

  const verifyMatch = pathname.match(/^\/api\/orders\/(\d+)\/verify-payment$/);
  if (verifyMatch && method === 'POST') {
    const orderId = Number(verifyMatch[1]);
    const body = await request.json();
    const existing = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
    if (!existing) return jsonResponse({ error: 'Order not found' }, 404);

    if (existing.payment_status === 'paid') {
      return jsonResponse({ order: await getOrderWithDetails(env, orderId), alreadyPaid: true });
    }

    const paymentOrderId = body.payment_order_id || existing.payment_order_id;
    const paymentId = body.payment_id || `demo_pay_${Date.now()}`;
    let valid = false;

    if (existing.payment_provider === 'razorpay') {
      valid = await verifyHmacSha256Hex(
        env.RAZORPAY_KEY_SECRET || '',
        `${paymentOrderId}|${paymentId}`,
        body.signature
      );
    } else {
      const secret = env.DEMO_CHECKOUT_SECRET || 'garix-demo-checkout-secret';
      valid = await verifyHmacSha256Hex(secret, `${orderId}:${paymentOrderId}`, body.signature);
    }

    if (!valid) {
      await env.DB.prepare("UPDATE orders SET payment_status = 'failed' WHERE id = ?").bind(orderId).run();
      return jsonResponse({ error: 'Payment signature verification failed' }, 400);
    }

    const { results: itemRows } = await env.DB.prepare(
      `SELECT oi.qty, COALESCE(m.prep_minutes, 4) AS prep_minutes
       FROM order_items oi LEFT JOIN menu_items m ON oi.menu_item_id = m.id
       WHERE oi.order_id = ?`
    )
      .bind(orderId)
      .all();

    const freshEta = await predictQueueEta(env, itemRows);
    const paidAt = new Date().toISOString();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const maxRow = await env.DB.prepare(
        "SELECT COALESCE(MAX(token_no), 100) + 1 AS next_token FROM orders WHERE order_date = ? AND payment_status = 'paid'"
      )
        .bind(existing.order_date)
        .first();
      const nextToken = Number(maxRow?.next_token || 101) + attempt;
      try {
        await env.DB.prepare(
          `UPDATE orders
           SET token_no = ?, payment_status = 'paid', payment_id = ?,
               status = 'queued', estimated_minutes = ?, paid_at = ?
           WHERE id = ? AND payment_status != 'paid'`
        )
          .bind(nextToken, paymentId, freshEta.estimatedMinutes, paidAt, orderId)
          .run();
        break;
      } catch (err) {
        if (!String(err.message).includes('UNIQUE') || attempt === 4) throw err;
      }
    }

    const settings = await env.DB.prepare('SELECT cafe_name FROM cafe_settings WHERE id = 1').first();
    const cafeName = settings?.cafe_name || 'Garix Brew & Bite';
    const completeOrder = await getOrderWithDetails(env, orderId);

    await broadcastEvent(env, 'kitchen', 'new-order', completeOrder);
    await broadcastEvent(env, `order:${orderId}`, 'order-updated', completeOrder);

    const runReceiptWhatsApp = async () => {
      const whatsappLog = await dispatchWhatsApp(env, {
        orderId,
        recipient: completeOrder.whatsapp_number,
        messageType: 'receipt',
        body: buildReceiptMessage(cafeName, completeOrder),
        templateName: env.WHATSAPP_TEMPLATE_RECEIPT || '',
        templateParams: [
          completeOrder.customer_name,
          `#${completeOrder.token_no}`,
          cafeName,
          `₹${Number(completeOrder.total_amount).toFixed(0)}`,
          `${completeOrder.estimated_minutes} mins`,
        ],
      });

      await env.DB.prepare('UPDATE orders SET whatsapp_receipt_status = ? WHERE id = ?')
        .bind(whatsappLog.delivery_status, orderId)
        .run();
      return whatsappLog;
    };

    if (getWhatsAppMode(env) === 'sandbox') {
      const whatsappLog = await runReceiptWhatsApp();
      return jsonResponse({ order: await getOrderWithDetails(env, orderId), whatsappLog });
    }

    if (ctx?.waitUntil) {
      ctx.waitUntil(runReceiptWhatsApp().catch((err) => console.error('Async receipt WhatsApp error:', err)));
    } else {
      runReceiptWhatsApp().catch((err) => console.error('Async receipt WhatsApp error:', err));
    }

    return jsonResponse({ order: completeOrder, whatsappPending: true });
  }

  const statusMatch = pathname.match(/^\/api\/orders\/(\d+)\/status$/);
  if (statusMatch && method === 'PUT') {
    const orderId = Number(statusMatch[1]);
    const { status } = await request.json();
    if (!['queued', 'preparing', 'ready', 'completed'].includes(status)) {
      return jsonResponse({ error: 'Invalid status' }, 400);
    }

    const existing = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
    if (!existing) return jsonResponse({ error: 'Order not found' }, 404);
    if (existing.payment_status !== 'paid') {
      return jsonResponse({ error: 'Unpaid orders cannot enter kitchen workflow' }, 400);
    }

    const nowIso = new Date().toISOString();
    const readyAt = status === 'ready' && !existing.ready_at ? nowIso : existing.ready_at;
    const completedAt = status === 'completed' && !existing.completed_at ? nowIso : existing.completed_at;

    await env.DB.prepare('UPDATE orders SET status = ?, ready_at = ?, completed_at = ? WHERE id = ?')
      .bind(status, readyAt, completedAt, orderId)
      .run();

    const updated = await getOrderWithDetails(env, orderId);

    // Broadcast immediately before any external WhatsApp API/webhook call
    await broadcastEvent(env, 'kitchen', 'order-updated', updated);
    await broadcastEvent(env, `order:${orderId}`, 'order-updated', updated);

    if (status === 'ready' && existing.status !== 'ready') {
      const runReadyWhatsApp = async () => {
        const settings = await env.DB.prepare('SELECT cafe_name FROM cafe_settings WHERE id = 1').first();
        const cafeName = settings?.cafe_name || 'Garix Brew & Bite';
        const readyLog = await dispatchWhatsApp(env, {
          orderId,
          recipient: updated.whatsapp_number,
          messageType: 'ready_alert',
          body: buildReadyMessage(cafeName, updated),
          templateName: env.WHATSAPP_TEMPLATE_READY || '',
          templateParams: [updated.customer_name, `#${updated.token_no}`, cafeName],
        });
        await env.DB.prepare('UPDATE orders SET whatsapp_ready_status = ? WHERE id = ?')
          .bind(readyLog.delivery_status, orderId)
          .run();
      };

      if (ctx?.waitUntil) {
        ctx.waitUntil(runReadyWhatsApp().catch((err) => console.error('Async ready WhatsApp error:', err)));
      } else {
        runReadyWhatsApp().catch((err) => console.error('Async ready WhatsApp error:', err));
      }
    }

    return jsonResponse(updated);
  }

  const orderGetMatch = pathname.match(/^\/api\/orders\/(\d+)$/);
  if (orderGetMatch && method === 'GET') {
    const order = await getOrderWithDetails(env, orderGetMatch[1]);
    if (!order) return jsonResponse({ error: 'Order not found' }, 404);
    return jsonResponse({ order, queueEta: await predictQueueEta(env, []) });
  }

  // AI ROUTES
  if (pathname === '/api/ai/status' && method === 'GET') {
    return jsonResponse({
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      model: env.GEMINI_MODEL || 'gemini-3.8-flash',
      paymentMode: getPaymentMode(env),
      whatsappMode: getWhatsAppMode(env),
      ownerWhatsAppConfigured: Boolean(env.OWNER_WHATSAPP_NUMBER),
    });
  }

  if (pathname === '/api/ai/menu-import' && method === 'POST') {
    const { imageBase64, mimeType, rawText } = await request.json().catch(() => ({}));
    if (!imageBase64 && !String(rawText || '').trim()) {
      return jsonResponse({ error: 'Upload a menu image or paste menu text to scan' }, 400);
    }

    const cleanB64 = imageBase64 ? String(imageBase64).replace(/^data:[^;]+;base64,/, '') : null;

    if (!env.GEMINI_API_KEY) {
      if (cleanB64) {
        return jsonResponse({
          engine: 'unconfigured',
          requiresApiKey: true,
          message: 'Add GEMINI_API_KEY secret to Cloudflare Worker to enable AI photo menu scanning, or paste raw menu text below.',
          items: [],
        });
      }
      return jsonResponse({
        engine: 'deterministic-parser',
        requiresApiKey: false,
        cafe_style_note: 'Parsed from text without Gemini API key.',
        items: parseMenuTextFallback(rawText),
      });
    }

    const prompt = [
      'You are digitizing a walk-up counter cafe menu for a fast mobile QR ordering app.',
      'Extract all sellable food and beverage items accurately.',
      rawText ? `Additional menu text:\n${rawText}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const input = cleanB64
      ? [
          { type: 'text', text: prompt },
          { type: 'image', data: cleanB64, mime_type: mimeType || 'image/jpeg' },
        ]
      : prompt;

    const result = await callGeminiStructured(env, {
      input,
      schema: {
        type: 'object',
        properties: {
          cafe_style_note: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                category: { type: 'string' },
                description: { type: 'string' },
                price: { type: 'number' },
                prep_minutes: { type: 'integer' },
                is_veg: { type: 'boolean' },
              },
              required: ['name', 'category', 'price', 'prep_minutes', 'is_veg'],
            },
          },
        },
        required: ['items'],
      },
    });

    return jsonResponse({
      engine: result.model,
      requiresApiKey: false,
      cafe_style_note: result.parsed.cafe_style_note || '',
      items: result.parsed.items || [],
    });
  }

  if (pathname === '/api/ai/generate-upsells' && method === 'POST') {
    const { results: menuItems } = await env.DB.prepare(
      'SELECT id, name, category, price, active FROM menu_items WHERE active = 1 ORDER BY id ASC'
    ).all();

    let engine = 'smart-heuristic';
    let pairings = buildFallbackPairings(menuItems);

    if (env.GEMINI_API_KEY && menuItems.length >= 2) {
      const validIds = new Set(menuItems.map((m) => m.id));
      const res = await callGeminiStructured(env, {
        input: `Optimize cart upsells for a fast counter-pickup Indian cafe. Recommend 1-2 complementary add-on IDs from this menu list (never self):\n${JSON.stringify(menuItems)}`,
        schema: {
          type: 'object',
          properties: {
            pairings: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  source_item_id: { type: 'integer' },
                  targets: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: { item_id: { type: 'integer' }, pitch: { type: 'string' } },
                      required: ['item_id', 'pitch'],
                    },
                  },
                },
                required: ['source_item_id', 'targets'],
              },
            },
          },
          required: ['pairings'],
        },
      });
      if (res?.parsed?.pairings) {
        engine = res.model;
        pairings = res.parsed.pairings
          .filter((p) => validIds.has(p.source_item_id))
          .map((p) => ({
            source_item_id: p.source_item_id,
            targets: (p.targets || []).filter((t) => validIds.has(t.item_id) && t.item_id !== p.source_item_id).slice(0, 2),
          }));
      }
    }

    if (pairings.length > 0) {
      await env.DB.batch(
        pairings.map((p) =>
          env.DB.prepare('UPDATE menu_items SET upsell_targets = ? WHERE id = ?').bind(
            JSON.stringify(p.targets),
            p.source_item_id
          )
        )
      );
    }

    return jsonResponse({ engine, updatedCount: pairings.length, pairings });
  }

  if (pathname === '/api/ai/daily-digest' && method === 'GET') {
    const dateStr = url.searchParams.get('date') || getCafeDateString(env);
    const [metrics, settings] = await Promise.all([
      computeDailyMetrics(env, dateStr),
      env.DB.prepare('SELECT cafe_name FROM cafe_settings WHERE id = 1').first(),
    ]);
    const cafeName = settings?.cafe_name || 'Garix Brew & Bite';

    let narrative = buildFallbackDigestNarrative(cafeName, metrics);
    if (env.GEMINI_API_KEY) {
      try {
        const res = await callGeminiStructured(env, {
          input: `You are the commercial growth advisor for "${cafeName}". Using ONLY these exact metrics, write a daily owner digest:\n${JSON.stringify(metrics)}`,
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              insights: { type: 'array', items: { type: 'string' } },
              promo_idea: { type: 'string' },
              whatsapp_summary: { type: 'string' },
            },
            required: ['headline', 'insights', 'promo_idea', 'whatsapp_summary'],
          },
        });
        if (res?.parsed) narrative = { engine: res.model, ...res.parsed };
      } catch {
        // Fallback already populated
      }
    }

    await env.DB.prepare('INSERT INTO daily_digests (digest_date, summary_json, whatsapp_text) VALUES (?, ?, ?)')
      .bind(dateStr, JSON.stringify({ metrics, narrative }), narrative.whatsapp_summary)
      .run();

    return jsonResponse({ cafeName, metrics, narrative });
  }

  if (pathname === '/api/ai/daily-digest/send-whatsapp' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const dateStr = body.date || getCafeDateString(env);
    const recipient = body.recipient || env.OWNER_WHATSAPP_NUMBER || '919999999999';
    const [metrics, settings] = await Promise.all([
      computeDailyMetrics(env, dateStr),
      env.DB.prepare('SELECT cafe_name FROM cafe_settings WHERE id = 1').first(),
    ]);
    const cafeName = settings?.cafe_name || 'Garix Brew & Bite';
    const narrative = buildFallbackDigestNarrative(cafeName, metrics);

    const log = await dispatchWhatsApp(env, {
      orderId: null,
      recipient,
      messageType: 'owner_digest',
      body: narrative.whatsapp_summary,
    });

    return jsonResponse({ dispatched: true, log, narrative, metrics });
  }

  // SETTINGS ROUTES
  if (pathname === '/api/settings' && method === 'GET') {
    const settings = await env.DB.prepare(
      'SELECT cafe_name, tagline, upi_id, ai_upsells_enabled, updated_at FROM cafe_settings WHERE id = 1'
    ).first();
    const origin = url.origin;
    return jsonResponse({
      ...(settings
        ? { ...settings, ai_upsells_enabled: Boolean(settings.ai_upsells_enabled) }
        : { cafe_name: 'Garix Brew & Bite', tagline: 'Scan · Pay · Pick Up at Counter', upi_id: 'garixcafe@upi', ai_upsells_enabled: true }),
      orderUrl: `${env.APP_PUBLIC_URL || origin}/menu`,
      capabilities: {
        database: 'cloudflare-d1',
        paymentMode: getPaymentMode(env),
        whatsappMode: getWhatsAppMode(env),
        geminiConfigured: Boolean(env.GEMINI_API_KEY),
      },
    });
  }

  if (pathname === '/api/settings' && method === 'PUT') {
    const body = await request.json();
    const updated = await env.DB.prepare(
      `UPDATE cafe_settings
       SET cafe_name = COALESCE(?, cafe_name),
           tagline = COALESCE(?, tagline),
           upi_id = COALESCE(?, upi_id),
           ai_upsells_enabled = COALESCE(?, ai_upsells_enabled),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1
       RETURNING cafe_name, tagline, upi_id, ai_upsells_enabled, updated_at`
    )
      .bind(
        body.cafe_name !== undefined ? String(body.cafe_name).trim() : null,
        body.tagline !== undefined ? String(body.tagline).trim() : null,
        body.upi_id !== undefined ? String(body.upi_id).trim() : null,
        body.ai_upsells_enabled !== undefined ? (body.ai_upsells_enabled ? 1 : 0) : null
      )
      .first();
    return jsonResponse({ ...updated, ai_upsells_enabled: Boolean(updated.ai_upsells_enabled) });
  }

  return jsonResponse({ error: 'API route not found' }, 404);
}

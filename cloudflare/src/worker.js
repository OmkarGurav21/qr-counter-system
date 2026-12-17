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

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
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
    cost_price: Number(row.cost_price || 0),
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
    `SELECT id, token_no, table_no, order_date, customer_name, whatsapp_number, notes,
            total_amount, estimated_minutes, payment_status, payment_method,
            online_paid_amount, cash_due_amount, cash_paid_amount,
            payment_provider, payment_order_id, payment_id, status, whatsapp_receipt_status,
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
    online_paid_amount: Number(order.online_paid_amount || 0),
    cash_due_amount: Number(order.cash_due_amount || 0),
    cash_paid_amount: Number(order.cash_paid_amount || 0),
    items: items.map((i) => ({ ...i, price: Number(i.price) })),
    whatsappLogs,
  };
}

let _extendedSchemaReady = false;
async function ensureExtendedSchema(env) {
  if (_extendedSchemaReady) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        screen TEXT NOT NULL,
        action TEXT NOT NULL,
        actor TEXT DEFAULT 'System',
        order_id INTEGER,
        token_no INTEGER,
        table_no INTEGER,
        summary TEXT NOT NULL,
        metadata TEXT DEFAULT '{}',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`
    ).run();
    for (const stmt of [
      "ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'online'",
      'ALTER TABLE orders ADD COLUMN online_paid_amount REAL NOT NULL DEFAULT 0',
      'ALTER TABLE orders ADD COLUMN cash_due_amount REAL NOT NULL DEFAULT 0',
      'ALTER TABLE orders ADD COLUMN cash_paid_amount REAL NOT NULL DEFAULT 0',
      'ALTER TABLE menu_items ADD COLUMN cost_price REAL NOT NULL DEFAULT 0',
    ]) {
      try {
        await env.DB.prepare(stmt).run();
      } catch {
        // column already exists
      }
    }

    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS stock_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Kitchen Prep',
        unit TEXT NOT NULL DEFAULT 'units',
        par_level TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'ok',
        current_qty TEXT DEFAULT '',
        last_checked_by TEXT DEFAULT '',
        last_checked_at TEXT,
        active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`
    ).run();

    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS stock_restocks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stock_item_id INTEGER,
        item_name TEXT NOT NULL,
        qty_label TEXT DEFAULT '',
        total_cost REAL NOT NULL DEFAULT 0,
        supplier TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        restocked_at TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`
    ).run();

    const stockCountRow = await env.DB.prepare('SELECT COUNT(*) AS count FROM stock_items').first();
    if (Number(stockCountRow?.count || 0) === 0) {
      const starterStock = [
        ['Espresso Beans (House Roast)', 'Coffee & Dairy', 'kg', '3 kg', 'ok', '4.5 kg'],
        ['Full-Cream Milk', 'Coffee & Dairy', 'L', '12 L', 'low', '6 L'],
        ['Oat Milk Barista Edition', 'Coffee & Dairy', 'L', '4 L', 'ok', '5 L'],
        ['Vanilla & Caramel Syrups', 'Coffee & Dairy', 'bottles', '2 bottles', 'ok', '3 bottles'],
        ['Frozen French Fries', 'Kitchen Prep', 'kg', '5 kg', 'low', '2.5 kg'],
        ['Peri-Peri Seasoning & Sauces', 'Kitchen Prep', 'packs', '2 packs', 'ok', '4 packs'],
        ['Paneer & Mozzarella Block', 'Kitchen Prep', 'kg', '2 kg', 'ok', '3 kg'],
        ['French Butter Croissants', 'Bakery', 'pcs', '12 pcs', 'out', '0 pcs'],
        ['Brownie & Cheesecake Trays', 'Bakery', 'trays', '2 trays', 'ok', '2 trays'],
        ['Takeaway Cups, Lids & Boxes', 'Packaging', 'sleeves', '4 sleeves', 'ok', '7 sleeves'],
      ];
      for (const s of starterStock) {
        await env.DB.prepare(
          `INSERT INTO stock_items (name, category, unit, par_level, status, current_qty, active)
           VALUES (?, ?, ?, ?, ?, ?, 1)`
        )
          .bind(...s)
          .run();
      }
    }

    _extendedSchemaReady = true;
  } catch (err) {
    console.warn('D1 extended schema check warning:', err?.message || err);
  }
}

async function recordActivity(
  env,
  { screen = 'System', action, actor = 'System', orderId = null, tokenNo = null, tableNo = null, summary, metadata = {} }
) {
  try {
    await ensureExtendedSchema(env);
    const metaJson = typeof metadata === 'string' ? metadata : JSON.stringify(metadata || {});
    const entry = await env.DB.prepare(
      `INSERT INTO activity_logs (screen, action, actor, order_id, token_no, table_no, summary, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id, screen, action, actor, order_id, token_no, table_no, summary, metadata, created_at`
    )
      .bind(
        String(screen || 'System').slice(0, 40),
        String(action || 'event').slice(0, 60),
        String(actor || 'System').slice(0, 60),
        orderId ? Number(orderId) : null,
        tokenNo != null ? Number(tokenNo) : null,
        tableNo != null ? Number(tableNo) : null,
        String(summary || action),
        metaJson
      )
      .first();
    if (entry) {
      await broadcastEvent(env, 'admin', 'activity-log', entry);
    }
    return entry;
  } catch (err) {
    console.warn('Activity log write skipped:', err?.message || err);
    return null;
  }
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
  const whereBadge = order.table_no ? ` · Table #${order.table_no}` : '';
  const prepLine = order.table_no
    ? `⏱ Serving to *Table #${order.table_no}* in *~${order.estimated_minutes} mins*`
    : `⏱ Est. Pickup: *~${order.estimated_minutes} mins*`;
  const readyLine = order.table_no
    ? `We'll message you right here as soon as your order leaves for *Table #${order.table_no}*!`
    : `We'll message you right here as soon as *Token #${order.token_no}* is ready at the counter!`;

  return [
    `✅ *Order Confirmed — Token #${order.token_no}${whereBadge}*`,
    `Hi ${order.customer_name}, thanks for ordering at *${cafeName}*!`,
    '',
    `🧾 *Order Details:*`,
    lines,
    noteLine,
    '',
    `💳 Paid: *₹${Number(order.total_amount).toFixed(0)}* (${order.payment_provider === 'razorpay' ? 'Verified Online' : 'UPI Sandbox'})`,
    prepLine,
    '',
    readyLine,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

function buildReadyMessage(cafeName, order) {
  if (order.table_no) {
    return [
      `🔔 *Token #${order.token_no} (Table #${order.table_no}) is READY!*`,
      `Hi ${order.customer_name}, your order from *${cafeName}* is freshly prepared and heading to *Table #${order.table_no}* now.`,
    ].join('\n');
  }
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
  await recordActivity(env, {
    screen: 'WhatsApp',
    action: `whatsapp_${messageType}`,
    actor: 'System',
    orderId,
    summary: `WhatsApp ${messageType} (${deliveryStatus}) sent to ${toDigits} via ${provider}`,
  });

  return inserted;
}

function extractJsonObject(rawText = '') {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Invalid JSON from LLM');
  }
}

function getWorkerAiInfo(env) {
  if (env.GROQ_API_KEY) {
    return { configured: true, provider: 'groq', model: env.LLM_MODEL || 'llama-3.3-70b-versatile' };
  }
  if (env.OPENROUTER_API_KEY) {
    return {
      configured: true,
      provider: 'openrouter',
      model: env.LLM_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
    };
  }
  if (env.LLM_API_KEY) {
    return { configured: true, provider: 'openai-compat', model: env.LLM_MODEL || 'llama-3.3-70b-versatile' };
  }
  if (env.GEMINI_API_KEY) {
    return { configured: true, provider: 'gemini', model: env.GEMINI_MODEL || 'gemini-3.8-flash' };
  }
  if (env.AI) {
    return {
      configured: true,
      provider: 'workers-ai',
      model: env.WORKERS_AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    };
  }
  return { configured: false, provider: 'fallback', model: 'smart-heuristic' };
}

async function callStructuredWorkerAI(env, { systemPrompt = '', userPrompt = '', messages = [], schema }) {
  // 1. Open-Source OpenAI-compatible provider (Groq / OpenRouter / custom)
  const compatKey = env.GROQ_API_KEY || env.OPENROUTER_API_KEY || env.LLM_API_KEY;
  if (compatKey) {
    const baseUrl = (
      env.LLM_BASE_URL ||
      (env.GROQ_API_KEY
        ? 'https://api.groq.com/openai/v1'
        : env.OPENROUTER_API_KEY
        ? 'https://openrouter.ai/api/v1'
        : 'https://api.groq.com/openai/v1')
    ).replace(/\/$/, '');
    const model =
      env.LLM_MODEL ||
      (env.GROQ_API_KEY ? 'llama-3.3-70b-versatile' : 'meta-llama/llama-3.3-70b-instruct:free');
    const chatMessages = [];
    if (systemPrompt) {
      chatMessages.push({
        role: 'system',
        content: `${systemPrompt}\nRespond ONLY with valid raw JSON matching this schema:\n${JSON.stringify(schema)}`,
      });
    }
    for (const m of messages) {
      chatMessages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || m.content || '') });
    }
    if (userPrompt) chatMessages.push({ role: 'user', content: userPrompt });

    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${compatKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: chatMessages,
        temperature: 0.45,
        response_format: { type: 'json_object' },
      }),
    });
    if (!resp.ok) throw new Error(`OpenAI-compat HTTP ${resp.status}: ${await resp.text()}`);
    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content || '{}';
    return { model, parsed: extractJsonObject(content) };
  }

  // 2. Google Gemini
  if (env.GEMINI_API_KEY) {
    const historyLines = messages.map((m) => `${m.role === 'assistant' ? 'Garix' : 'Customer'}: ${m.text || m.content}`);
    const combinedInput = [systemPrompt, ...historyLines, userPrompt].filter(Boolean).join('\n\n');
    return callGeminiStructured(env, { input: combinedInput, schema });
  }

  // 3. Built-in Cloudflare Workers AI (Open-Source Llama — zero external API keys needed!)
  if (env.AI) {
    const cfModel = env.WORKERS_AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
    const chatMessages = [
      {
        role: 'system',
        content: `${systemPrompt || 'You are a helpful cafe assistant.'}\nRespond ONLY with valid JSON (no markdown, no commentary) matching this schema:\n${JSON.stringify(schema)}`,
      },
      ...messages.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.text || m.content || ''),
      })),
      ...(userPrompt ? [{ role: 'user', content: userPrompt }] : []),
    ];
    let aiResp;
    try {
      aiResp = await env.AI.run(cfModel, {
        messages: chatMessages,
        temperature: 0.45,
        max_tokens: 900,
        response_format: schema
          ? { type: 'json_schema', json_schema: schema }
          : { type: 'json_object' },
      });
    } catch (schemaErr) {
      console.warn('Workers AI json_schema fallback to plain prompt:', schemaErr?.message || schemaErr);
      aiResp = await env.AI.run(cfModel, {
        messages: chatMessages,
        temperature: 0.45,
        max_tokens: 900,
      });
    }
    if (aiResp && typeof aiResp.response === 'object' && aiResp.response !== null) {
      return { model: cfModel, parsed: aiResp.response };
    }
    const rawText = typeof aiResp?.response === 'string' ? aiResp.response : JSON.stringify(aiResp?.response || aiResp || '{}');
    try {
      return { model: cfModel, parsed: extractJsonObject(rawText) };
    } catch (parseErr) {
      console.error('Workers AI invalid JSON rawText:', rawText.slice(0, 400));
      throw parseErr;
    }
  }

  return null;
}

const workerBagUpsellCache = new Map();

async function refreshWorkerUpsellTargets(env) {
  workerBagUpsellCache.clear();
  const { results: menuItems } = await env.DB.prepare(
    'SELECT id, name, category, price, active FROM menu_items WHERE active = 1 ORDER BY id ASC'
  ).all();
  if (!menuItems || menuItems.length < 2) return;
  let pairings = buildFallbackPairings(menuItems);
  try {
    const validIds = new Set(menuItems.map((m) => m.id));
    const res = await callStructuredWorkerAI(env, {
      userPrompt: `Optimize cart upsells for a fast counter-pickup cafe. Recommend 1-2 complementary add-on IDs from this menu list (never self):\n${JSON.stringify(menuItems)}`,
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
      pairings = res.parsed.pairings
        .filter((p) => validIds.has(p.source_item_id))
        .map((p) => ({
          source_item_id: p.source_item_id,
          targets: (p.targets || []).filter((t) => validIds.has(t.item_id) && t.item_id !== p.source_item_id).slice(0, 2),
        }));
    }
  } catch {
    // Keep heuristic fallback pairings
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
  await ensureExtendedSchema(env);

  if (pathname === '/api/logs' && method === 'GET') {
    const screen = String(url.searchParams.get('screen') || '').trim();
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 150, 10), 500);
    let results;
    if (screen && screen !== 'all') {
      ({ results } = await env.DB.prepare(
        `SELECT id, screen, action, actor, order_id, token_no, table_no, summary, metadata, created_at
         FROM activity_logs WHERE screen = ? ORDER BY id DESC LIMIT ?`
      )
        .bind(screen, limit)
        .all());
    } else {
      ({ results } = await env.DB.prepare(
        `SELECT id, screen, action, actor, order_id, token_no, table_no, summary, metadata, created_at
         FROM activity_logs ORDER BY id DESC LIMIT ?`
      )
        .bind(limit)
        .all());
    }
    return jsonResponse({ logs: results || [] });
  }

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
      `SELECT id, name, category, description, price, cost_price, prep_minutes, is_veg, active, upsell_targets, created_at
       FROM menu_items ORDER BY id ASC`
    ).all();
    return jsonResponse(results.map(normalizeMenuRow));
  }

  if (pathname === '/api/menu' && method === 'POST') {
    const body = await request.json();
    const { name, category = 'Signature', description = '', price, cost_price = 0, prep_minutes = 4, is_veg = true } = body || {};
    if (!name || price === undefined || Number.isNaN(Number(price))) {
      return jsonResponse({ error: 'Valid name and price are required' }, 400);
    }
    const created = await env.DB.prepare(
      `INSERT INTO menu_items (name, category, description, price, cost_price, prep_minutes, is_veg, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1) RETURNING *`
    )
      .bind(
        String(name).trim(),
        String(category || 'Signature').trim(),
        String(description || '').trim(),
        Number(price),
        Math.max(0, Number(cost_price) || 0),
        Math.max(1, Math.min(45, Number(prep_minutes) || 4)),
        is_veg ? 1 : 0
      )
      .first();
    if (ctx?.waitUntil) {
      ctx.waitUntil(refreshWorkerUpsellTargets(env).catch(() => {}));
    } else {
      workerBagUpsellCache.clear();
    }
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
    if (ctx?.waitUntil) {
      ctx.waitUntil(refreshWorkerUpsellTargets(env).catch(() => {}));
    } else {
      workerBagUpsellCache.clear();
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
             cost_price = COALESCE(?, cost_price),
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
          body.cost_price !== undefined ? Math.max(0, Number(body.cost_price) || 0) : null,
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

  // INVENTORY & PROFIT PULSE ROUTES
  const VALID_STOCK_STATUSES = new Set(['ok', 'low', 'out']);

  if (pathname === '/api/inventory/summary' && method === 'GET') {
    const today = getCafeDateString(env);
    const from = String(url.searchParams.get('from') || today);
    const to = String(url.searchParams.get('to') || today);

    const [ordersRes, lineItemsRes, menuRes, stockRes, restocksRes] = await Promise.all([
      env.DB.prepare(
        `SELECT id, total_amount
         FROM orders
         WHERE payment_status = 'paid' AND order_date >= ? AND order_date <= ?`
      )
        .bind(from, to)
        .all(),
      env.DB.prepare(
        `SELECT oi.menu_item_id, oi.item_name, oi.unit_price, oi.qty,
                COALESCE(m.cost_price, 0) AS cost_price
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         LEFT JOIN menu_items m ON m.id = oi.menu_item_id
         WHERE o.payment_status = 'paid' AND o.order_date >= ? AND o.order_date <= ?`
      )
        .bind(from, to)
        .all(),
      env.DB.prepare('SELECT id, cost_price FROM menu_items').all(),
      env.DB.prepare(
        `SELECT id, name, category, unit, par_level, status, current_qty,
                last_checked_by, last_checked_at, active, created_at
         FROM stock_items
         WHERE active = 1
         ORDER BY CASE status WHEN 'out' THEN 0 WHEN 'low' THEN 1 ELSE 2 END, category ASC, id ASC`
      ).all(),
      env.DB.prepare(
        `SELECT id, stock_item_id, item_name, qty_label, total_cost, supplier, notes, restocked_at, created_at
         FROM stock_restocks
         WHERE restocked_at >= ? AND restocked_at <= ?
         ORDER BY restocked_at DESC, id DESC`
      )
        .bind(from, to)
        .all(),
    ]);

    const orders = ordersRes.results || [];
    const grossRevenue = orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const orderCount = orders.length;

    let estimatedCogs = 0;
    const itemMap = new Map();
    for (const li of lineItemsRes.results || []) {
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

    const restocks = (restocksRes.results || []).map((r) => ({
      ...r,
      total_cost: Number(r.total_cost || 0),
    }));
    const restockSpend = restocks.reduce((sum, r) => sum + Number(r.total_cost || 0), 0);
    const cashProfit = grossRevenue - restockSpend;
    const cashMarginPct = grossRevenue > 0 ? Math.round((cashProfit / grossRevenue) * 100) : 0;
    const menuMarginProfit = grossRevenue - estimatedCogs;
    const menuRows = menuRes.results || [];
    const itemsWithCostCount = menuRows.filter((m) => Number(m.cost_price || 0) > 0).length;
    const stockItems = stockRes.results || [];

    return jsonResponse({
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
        totalMenuItems: menuRows.length,
        topItems,
      },
      stockItems,
      restocks,
      counts: {
        total: stockItems.length,
        ok: stockItems.filter((s) => s.status === 'ok').length,
        low: stockItems.filter((s) => s.status === 'low').length,
        out: stockItems.filter((s) => s.status === 'out').length,
      },
    });
  }

  if (pathname === '/api/inventory/items' && method === 'POST') {
    const body = await request.json();
    const { name, category = 'Kitchen Prep', unit = 'units', par_level = '', current_qty = '', status = 'ok' } = body || {};
    if (!name || !String(name).trim()) {
      return jsonResponse({ error: 'Stock item name is required' }, 400);
    }
    const safeStatus = VALID_STOCK_STATUSES.has(String(status).toLowerCase()) ? String(status).toLowerCase() : 'ok';
    const created = await env.DB.prepare(
      `INSERT INTO stock_items (name, category, unit, par_level, status, current_qty, active)
       VALUES (?, ?, ?, ?, ?, ?, 1) RETURNING *`
    )
      .bind(
        String(name).trim(),
        String(category || 'Kitchen Prep').trim(),
        String(unit || 'units').trim(),
        String(par_level || '').trim(),
        safeStatus,
        String(current_qty || '').trim()
      )
      .first();
    await broadcastEvent(env, 'admin', 'inventory-updated', { action: 'item_created', id: created?.id });
    await broadcastEvent(env, 'kitchen', 'inventory-updated', { action: 'item_created', id: created?.id });
    return jsonResponse(created, 201);
  }

  const stockItemMatch = pathname.match(/^\/api\/inventory\/items\/(\d+)$/);
  if (stockItemMatch) {
    const stockId = Number(stockItemMatch[1]);
    if (method === 'PUT') {
      const body = await request.json();
      if (body?.status !== undefined && !VALID_STOCK_STATUSES.has(String(body.status).toLowerCase())) {
        return jsonResponse({ error: 'Status must be ok, low, or out' }, 400);
      }
      const touchChecked = body?.status !== undefined || body?.current_qty !== undefined ? 1 : 0;
      const updated = await env.DB.prepare(
        `UPDATE stock_items
         SET name = COALESCE(?, name),
             category = COALESCE(?, category),
             unit = COALESCE(?, unit),
             par_level = COALESCE(?, par_level),
             status = COALESCE(?, status),
             current_qty = COALESCE(?, current_qty),
             last_checked_by = COALESCE(?, last_checked_by),
             last_checked_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE last_checked_at END
         WHERE id = ? RETURNING *`
      )
        .bind(
          body?.name !== undefined ? String(body.name).trim() : null,
          body?.category !== undefined ? String(body.category).trim() : null,
          body?.unit !== undefined ? String(body.unit).trim() : null,
          body?.par_level !== undefined ? String(body.par_level).trim() : null,
          body?.status !== undefined ? String(body.status).toLowerCase() : null,
          body?.current_qty !== undefined ? String(body.current_qty).trim() : null,
          body?.last_checked_by !== undefined ? String(body.last_checked_by).trim() : null,
          touchChecked,
          stockId
        )
        .first();
      if (!updated) return jsonResponse({ error: 'Stock item not found' }, 404);
      await broadcastEvent(env, 'admin', 'inventory-updated', { action: 'item_updated', id: updated.id });
      await broadcastEvent(env, 'kitchen', 'inventory-updated', { action: 'item_updated', id: updated.id });
      return jsonResponse(updated);
    }
    if (method === 'DELETE') {
      const deleted = await env.DB.prepare('DELETE FROM stock_items WHERE id = ? RETURNING id')
        .bind(stockId)
        .first();
      if (!deleted) return jsonResponse({ error: 'Stock item not found' }, 404);
      await broadcastEvent(env, 'admin', 'inventory-updated', { action: 'item_deleted', id: deleted.id });
      await broadcastEvent(env, 'kitchen', 'inventory-updated', { action: 'item_deleted', id: deleted.id });
      return jsonResponse({ deleted: true, id: deleted.id });
    }
  }

  if (pathname === '/api/inventory/eod-check' && method === 'POST') {
    const body = await request.json();
    const updates = body?.updates;
    const checkedBy = String(body?.checked_by || 'Kitchen Staff').trim();
    if (!Array.isArray(updates) || updates.length === 0) {
      return jsonResponse({ error: 'Updates array is required' }, 400);
    }
    let okCount = 0;
    let lowCount = 0;
    let outCount = 0;
    for (const u of updates) {
      const safeStatus = VALID_STOCK_STATUSES.has(String(u.status).toLowerCase())
        ? String(u.status).toLowerCase()
        : 'ok';
      if (safeStatus === 'ok') okCount += 1;
      else if (safeStatus === 'low') lowCount += 1;
      else if (safeStatus === 'out') outCount += 1;

      await env.DB.prepare(
        `UPDATE stock_items
         SET status = ?,
             current_qty = COALESCE(?, current_qty),
             last_checked_by = ?,
             last_checked_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
        .bind(
          safeStatus,
          u.current_qty !== undefined ? String(u.current_qty).trim() : null,
          checkedBy,
          Number(u.id)
        )
        .run();
    }
    await recordActivity(env, {
      screen: 'Kitchen',
      action: 'eod_stock_check',
      actor: checkedBy,
      summary: `Closing stock check: ${okCount} OK, ${lowCount} Low, ${outCount} Out`,
    });
    await broadcastEvent(env, 'admin', 'inventory-updated', { action: 'eod_check', okCount, lowCount, outCount });
    await broadcastEvent(env, 'kitchen', 'inventory-updated', { action: 'eod_check', okCount, lowCount, outCount });
    return jsonResponse({ saved: updates.length, okCount, lowCount, outCount });
  }

  if (pathname === '/api/inventory/restocks' && method === 'POST') {
    const body = await request.json();
    const {
      stock_item_id = null,
      item_name,
      qty_label = '',
      total_cost,
      supplier = '',
      notes = '',
      restocked_at,
    } = body || {};
    if (!item_name || total_cost === undefined || Number.isNaN(Number(total_cost))) {
      return jsonResponse({ error: 'Item name and restock cost are required' }, 400);
    }
    const dateStr = String(restocked_at || getCafeDateString(env));
    const created = await env.DB.prepare(
      `INSERT INTO stock_restocks (stock_item_id, item_name, qty_label, total_cost, supplier, notes, restocked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
      .bind(
        stock_item_id ? Number(stock_item_id) : null,
        String(item_name).trim(),
        String(qty_label || '').trim(),
        Math.max(0, Number(total_cost)),
        String(supplier || '').trim(),
        String(notes || '').trim(),
        dateStr
      )
      .first();

    if (stock_item_id) {
      await env.DB.prepare(
        `UPDATE stock_items
         SET status = 'ok',
             current_qty = CASE WHEN ? <> '' THEN ? ELSE current_qty END,
             last_checked_by = 'Owner Restock',
             last_checked_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
        .bind(String(qty_label || '').trim(), String(qty_label || '').trim(), Number(stock_item_id))
        .run();
    }

    await recordActivity(env, {
      screen: 'Admin',
      action: 'stock_restocked',
      actor: 'Owner',
      summary: `Restocked "${created.item_name}" (${created.qty_label || 'batch'}) for ₹${Number(created.total_cost).toFixed(0)}`,
    });
    await broadcastEvent(env, 'admin', 'inventory-updated', { action: 'restock_logged', id: created.id });
    await broadcastEvent(env, 'kitchen', 'inventory-updated', { action: 'restock_logged', id: created.id });
    return jsonResponse({ ...created, total_cost: Number(created.total_cost || 0) }, 201);
  }

  const restockIdMatch = pathname.match(/^\/api\/inventory\/restocks\/(\d+)$/);
  if (restockIdMatch && method === 'DELETE') {
    const deleted = await env.DB.prepare('DELETE FROM stock_restocks WHERE id = ? RETURNING id')
      .bind(Number(restockIdMatch[1]))
      .first();
    if (!deleted) return jsonResponse({ error: 'Restock entry not found' }, 404);
    await broadcastEvent(env, 'admin', 'inventory-updated', { action: 'restock_deleted', id: deleted.id });
    await broadcastEvent(env, 'kitchen', 'inventory-updated', { action: 'restock_deleted', id: deleted.id });
    return jsonResponse({ deleted: true, id: deleted.id });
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
    const available = activeMenu.filter((m) => !inCart.has(m.id));
    if (available.length === 0) return jsonResponse({ suggestions: [] });

    const cacheKey = [...inCart].sort((a, b) => a - b).join(',');
    const cached = workerBagUpsellCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
      return jsonResponse(cached.payload);
    }

    const cartItems = cartItemIds.map((id) => byId.get(id)).filter(Boolean);
    try {
      const compactBag = cartItems.map((c) => ({ id: c.id, name: c.name, category: c.category, price: Number(c.price) }));
      const compactCandidates = available.map((m) => ({
        id: m.id,
        name: m.name,
        category: m.category,
        price: Number(m.price),
      }));
      const res = await callStructuredWorkerAI(env, {
        systemPrompt:
          'You are Garix AI increasing cafe counter average order value organically. Look at what is ALREADY in the customer bag and suggest exactly 2 complementary items NOT in the bag (e.g., if they have drinks, suggest flaky pastry/savory/dessert; if they have food, suggest coffee/iced drink). Write a specific 5-10 word pitch referencing their bag.',
        userPrompt: `Current bag:\n${JSON.stringify(compactBag)}\n\nAvailable menu options:\n${JSON.stringify(compactCandidates)}`,
        schema: {
          type: 'object',
          properties: {
            suggestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  item_id: { type: 'integer' },
                  pitch: { type: 'string' },
                },
                required: ['item_id', 'pitch'],
              },
            },
          },
          required: ['suggestions'],
        },
      });
      if (res?.parsed?.suggestions?.length) {
        const picks = res.parsed.suggestions
          .map((s) => {
            const target = byId.get(s.item_id);
            if (!target || inCart.has(target.id)) return null;
            return {
              id: target.id,
              name: target.name,
              category: target.category,
              price: Number(target.price),
              prep_minutes: Number(target.prep_minutes || 3),
              is_veg: Boolean(target.is_veg),
              pitch: s.pitch,
            };
          })
          .filter(Boolean)
          .slice(0, 2);
        if (picks.length > 0) {
          const payload = { engine: res.model, suggestions: picks };
          workerBagUpsellCache.set(cacheKey, { at: Date.now(), payload });
          return jsonResponse(payload);
        }
      }
    } catch (err) {
      console.error('Worker AI /api/orders/upsells error:', err?.message || err);
      // Fallback to stored pairings / cross-category balancing
    }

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
    if (candidates.size < 2 && cartItems.length > 0) {
      const bagCats = new Set(cartItems.map((c) => c.category));
      const crossCat = available.filter((m) => !bagCats.has(m.category));
      for (const m of [...crossCat, ...available]) {
        if (candidates.size >= 2) break;
        if (candidates.has(m.id)) continue;
        candidates.set(m.id, {
          id: m.id,
          name: m.name,
          category: m.category,
          price: Number(m.price),
          prep_minutes: Number(m.prep_minutes || 3),
          is_veg: Boolean(m.is_veg),
          pitch: `Balances your ${cartItems[0].name} nicely`,
        });
      }
    }
    const payload = { engine: 'smart-pairing', suggestions: Array.from(candidates.values()).slice(0, 2) };
    workerBagUpsellCache.set(cacheKey, { at: Date.now(), payload });
    return jsonResponse(payload);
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
      `SELECT id, token_no, table_no, order_date, customer_name, whatsapp_number, notes,
              total_amount, estimated_minutes, payment_status, payment_method,
              online_paid_amount, cash_due_amount, cash_paid_amount,
              status, paid_at, ready_at, created_at
       FROM orders
       WHERE payment_status IN ('paid', 'cash_pending', 'partial_paid')
         AND status IN ('queued', 'preparing', 'ready')
       ORDER BY created_at ASC, id ASC`
    ).all();

    if (orders.length === 0) return jsonResponse([]);

    const { results: items } = await env.DB.prepare(
      `SELECT oi.order_id, oi.menu_item_id, oi.item_name AS name, oi.unit_price AS price, oi.qty
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.payment_status IN ('paid', 'cash_pending', 'partial_paid')
         AND o.status IN ('queued', 'preparing', 'ready')
       ORDER BY oi.id ASC`
    ).all();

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
        online_paid_amount: Number(o.online_paid_amount || 0),
        cash_due_amount: Number(o.cash_due_amount || 0),
        cash_paid_amount: Number(o.cash_paid_amount || 0),
        items: byOrder.get(o.id) || [],
      }))
    );
  }

  if (pathname === '/api/orders/checkout' && method === 'POST') {
    const body = await request.json();
    const cleanName = String(body.customer_name || '').trim();
    const normalizedPhone = normalizeWhatsAppNumber(body.whatsapp_number);
    const items = body.items;
    const parsedTableNo =
      body.table_no !== undefined && body.table_no !== null && String(body.table_no).trim() !== ''
        ? Number.parseInt(String(body.table_no), 10)
        : null;
    const validTableNo =
      Number.isInteger(parsedTableNo) && parsedTableNo > 0 && parsedTableNo <= 200
        ? parsedTableNo
        : null;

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

    const cleanMethod = ['online', 'cash', 'split'].includes(String(body.payment_method || ''))
      ? String(body.payment_method)
      : 'online';

    const [eta, settings] = await Promise.all([
      predictQueueEta(env, lineItems),
      env.DB.prepare('SELECT cafe_name, upi_id FROM cafe_settings WHERE id = 1').first(),
    ]);
    const cafeName = settings?.cafe_name || 'Garix Brew & Bite';
    const upiId = settings?.upi_id || 'garixcafe@upi';
    const orderDate = getCafeDateString(env);

    let cashDueAmount = 0;
    let onlineChargeAmount = totalAmount;
    if (cleanMethod === 'cash') {
      cashDueAmount = totalAmount;
      onlineChargeAmount = 0;
    } else if (cleanMethod === 'split') {
      const parsedOnline = Number(body.online_amount);
      if (!Number.isFinite(parsedOnline) || parsedOnline <= 0 || parsedOnline >= totalAmount) {
        return jsonResponse(
          { error: `Enter an online amount between ₹1 and ₹${Math.max(1, totalAmount - 1)} for split payment.` },
          400
        );
      }
      onlineChargeAmount = Math.round(parsedOnline * 100) / 100;
      cashDueAmount = Math.round((totalAmount - onlineChargeAmount) * 100) / 100;
    }

    if (cleanMethod === 'cash') {
      let createdCashOrder = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const maxRow = await env.DB.prepare(
          'SELECT COALESCE(MAX(token_no), 100) + 1 AS next_token FROM orders WHERE order_date = ? AND token_no IS NOT NULL'
        )
          .bind(orderDate)
          .first();
        const nextToken = Number(maxRow?.next_token || 101) + attempt;
        try {
          createdCashOrder = await env.DB.prepare(
            `INSERT INTO orders
               (token_no, order_date, table_no, customer_name, whatsapp_number, notes, total_amount, estimated_minutes,
                payment_status, payment_method, online_paid_amount, cash_due_amount, cash_paid_amount, payment_provider, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'cash_pending', 'cash', 0, ?, 0, 'cash', 'queued') RETURNING *`
          )
            .bind(
              nextToken,
              orderDate,
              validTableNo,
              cleanName,
              normalizedPhone,
              String(body.notes || '').trim(),
              totalAmount,
              eta.estimatedMinutes,
              cashDueAmount
            )
            .first();
          break;
        } catch (err) {
          if (!String(err.message).includes('UNIQUE') || attempt === 4) throw err;
        }
      }

      await env.DB.batch(
        lineItems.map((li) =>
          env.DB.prepare(
            `INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, qty)
             VALUES (?, ?, ?, ?, ?)`
          ).bind(createdCashOrder.id, li.menu_item_id, li.name, li.price, li.qty)
        )
      );

      const completeOrder = await getOrderWithDetails(env, createdCashOrder.id);
      await broadcastEvent(env, 'kitchen', 'new-order', completeOrder);
      await broadcastEvent(env, `order:${createdCashOrder.id}`, 'order-updated', completeOrder);

      await recordActivity(env, {
        screen: 'Menu / Checkout',
        action: 'order_cash_placed',
        actor: cleanName,
        orderId: completeOrder.id,
        tokenNo: completeOrder.token_no,
        tableNo: completeOrder.table_no,
        summary: `Cash order #${completeOrder.token_no} placed (${validTableNo ? `Table #${validTableNo}` : 'Counter'}) · ₹${totalAmount} Cash Due`,
      });

      const runCashReceipt = async () => {
        const whatsappLog = await dispatchWhatsApp(env, {
          orderId: completeOrder.id,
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
          .bind(whatsappLog.delivery_status, completeOrder.id)
          .run();
        return whatsappLog;
      };

      if (ctx?.waitUntil) {
        ctx.waitUntil(runCashReceipt().catch((err) => console.error('Async cash receipt error:', err)));
      } else {
        runCashReceipt().catch((err) => console.error('Async cash receipt error:', err));
      }

      return jsonResponse(
        {
          instantCash: true,
          orderId: completeOrder.id,
          tableNo: validTableNo,
          amount: totalAmount,
          order: completeOrder,
        },
        201
      );
    }

    const createdOrder = await env.DB.prepare(
      `INSERT INTO orders
         (order_date, table_no, customer_name, whatsapp_number, notes, total_amount, estimated_minutes,
          payment_status, payment_method, online_paid_amount, cash_due_amount, cash_paid_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?, 0, 'awaiting_payment') RETURNING *`
    )
      .bind(
        orderDate,
        validTableNo,
        cleanName,
        normalizedPhone,
        String(body.notes || '').trim(),
        totalAmount,
        eta.estimatedMinutes,
        cleanMethod,
        cashDueAmount
      )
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
    const amountPaise = Math.round(onlineChargeAmount * 100);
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

    await recordActivity(env, {
      screen: 'Menu / Checkout',
      action: cleanMethod === 'split' ? 'checkout_split_started' : 'checkout_online_started',
      actor: cleanName,
      orderId: createdOrder.id,
      tableNo: validTableNo,
      summary:
        cleanMethod === 'split'
          ? `Split checkout started: ₹${onlineChargeAmount} online + ₹${cashDueAmount} cash`
          : `Online checkout started for ₹${totalAmount}`,
    });

    return jsonResponse(
      {
        orderId: createdOrder.id,
        tableNo: validTableNo,
        amount: totalAmount,
        onlineAmount: onlineChargeAmount,
        cashDueAmount,
        paymentMethod: cleanMethod,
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

    if (existing.payment_status === 'paid' || existing.payment_status === 'partial_paid') {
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

    const isSplit = existing.payment_method === 'split' && Number(existing.cash_due_amount || 0) > 0;
    const nextPaymentStatus = isSplit ? 'partial_paid' : 'paid';
    const onlinePaidAmount = isSplit
      ? Math.max(0, Math.round((Number(existing.total_amount) - Number(existing.cash_due_amount || 0)) * 100) / 100)
      : Number(existing.total_amount);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const maxRow = await env.DB.prepare(
        'SELECT COALESCE(MAX(token_no), 100) + 1 AS next_token FROM orders WHERE order_date = ? AND token_no IS NOT NULL'
      )
        .bind(existing.order_date)
        .first();
      const nextToken = Number(maxRow?.next_token || 101) + attempt;
      try {
        await env.DB.prepare(
          `UPDATE orders
           SET token_no = ?, payment_status = ?, online_paid_amount = ?, payment_id = ?,
               status = 'queued', estimated_minutes = ?, paid_at = ?
           WHERE id = ? AND payment_status NOT IN ('paid', 'partial_paid', 'cash_pending')`
        )
          .bind(nextToken, nextPaymentStatus, onlinePaidAmount, paymentId, freshEta.estimatedMinutes, paidAt, orderId)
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

    await recordActivity(env, {
      screen: 'Menu / Checkout',
      action: isSplit ? 'payment_split_online_verified' : 'payment_online_verified',
      actor: completeOrder.customer_name,
      orderId: completeOrder.id,
      tokenNo: completeOrder.token_no,
      tableNo: completeOrder.table_no,
      summary: isSplit
        ? `Order #${completeOrder.token_no} online portion ₹${onlinePaidAmount} verified (₹${completeOrder.cash_due_amount} cash due)`
        : `Order #${completeOrder.token_no} online payment ₹${onlinePaidAmount} verified`,
    });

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

  const collectCashMatch = pathname.match(/^\/api\/orders\/(\d+)\/collect-cash$/);
  if (collectCashMatch && method === 'POST') {
    const orderId = Number(collectCashMatch[1]);
    const existing = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
    if (!existing) return jsonResponse({ error: 'Order not found' }, 404);

    const cashDue = Number(existing.cash_due_amount || 0);
    if (cashDue <= 0 && existing.payment_status === 'paid') {
      return jsonResponse({ order: await getOrderWithDetails(env, orderId), alreadyPaid: true });
    }

    const collectedAmount = cashDue > 0 ? cashDue : Number(existing.total_amount || 0);
    const totalCashPaid = Number(existing.cash_paid_amount || 0) + collectedAmount;
    const paidAt = existing.paid_at || new Date().toISOString();

    await env.DB.prepare(
      `UPDATE orders
       SET payment_status = 'paid', cash_paid_amount = ?, cash_due_amount = 0, paid_at = ?
       WHERE id = ?`
    )
      .bind(totalCashPaid, paidAt, orderId)
      .run();

    const updated = await getOrderWithDetails(env, orderId);
    await broadcastEvent(env, 'kitchen', 'order-updated', updated);
    await broadcastEvent(env, `order:${orderId}`, 'order-updated', updated);

    await recordActivity(env, {
      screen: 'Kitchen',
      action: 'cash_payment_completed',
      actor: 'Kitchen Staff',
      orderId: updated.id,
      tokenNo: updated.token_no,
      tableNo: updated.table_no,
      summary: `Kitchen marked cash payment complete for #${updated.token_no} (₹${collectedAmount} collected)`,
    });

    return jsonResponse({ order: updated, collectedAmount });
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
    if (!['paid', 'cash_pending', 'partial_paid'].includes(existing.payment_status)) {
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
    await recordActivity(env, {
      screen: 'Kitchen',
      action: `order_${status}`,
      actor: 'Kitchen Staff',
      orderId: updated.id,
      tokenNo: updated.token_no,
      tableNo: updated.table_no,
      summary: `Order #${updated.token_no} moved to ${status.toUpperCase()}`,
    });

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

  const csvCell = (val) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const tableCompleteMatch = pathname.match(/^\/api\/orders\/table\/(\d+)\/complete$/);
  if (tableCompleteMatch && method === 'PUT') {
    const tableNo = Number(tableCompleteMatch[1]);
    if (!Number.isInteger(tableNo) || tableNo <= 0) {
      return jsonResponse({ error: 'Valid table number is required' }, 400);
    }
    const completedAt = new Date().toISOString();
    const { results: updatedRows } = await env.DB.prepare(
      `UPDATE orders
       SET status = 'completed', completed_at = COALESCE(completed_at, ?)
       WHERE table_no = ?
         AND payment_status IN ('paid', 'cash_pending', 'partial_paid')
         AND status IN ('queued', 'preparing', 'ready')
       RETURNING id`
    )
      .bind(completedAt, tableNo)
      .all();

    await broadcastEvent(env, 'kitchen', 'table-completed', {
      table_no: tableNo,
      completedCount: (updatedRows || []).length,
    });
    for (const row of updatedRows || []) {
      const full = await getOrderWithDetails(env, row.id);
      if (full) await broadcastEvent(env, `order:${row.id}`, 'order-updated', full);
    }
    await recordActivity(env, {
      screen: 'Kitchen',
      action: 'table_bill_settled',
      actor: 'Kitchen Staff',
      tableNo,
      summary: `Table #${tableNo} settled (${(updatedRows || []).length} order(s) completed)`,
    });
    return jsonResponse({ table_no: tableNo, completedCount: (updatedRows || []).length });
  }

  if (pathname === '/api/orders/export' && method === 'GET') {
    const format = (url.searchParams.get('format') || 'json').toLowerCase();
    const type = (url.searchParams.get('type') || 'orders').toLowerCase();
    const today = getCafeDateString(env);
    const from = url.searchParams.get('from') || today;
    const to = url.searchParams.get('to') || today;

    const { results: orders } = await env.DB.prepare(
      `SELECT id, token_no, table_no, order_date, customer_name, whatsapp_number, notes,
              total_amount, payment_status, payment_provider, payment_id, status,
              paid_at, ready_at, completed_at, created_at
       FROM orders
       WHERE payment_status = 'paid' AND order_date >= ? AND order_date <= ?
       ORDER BY id DESC`
    )
      .bind(from, to)
      .all();

    const { results: lineItemsRows } = await env.DB.prepare(
      `SELECT oi.order_id, oi.menu_item_id, oi.item_name, oi.unit_price, oi.qty,
              COALESCE(m.category, 'Counter') AS category
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN menu_items m ON m.id = oi.menu_item_id
       WHERE o.payment_status = 'paid' AND o.order_date >= ? AND o.order_date <= ?
       ORDER BY oi.order_id DESC, oi.id ASC`
    )
      .bind(from, to)
      .all();
    const lineItems = lineItemsRows || [];

    if (type === 'inventory') {
      const { results: allMenu } = await env.DB.prepare(
        'SELECT id, name, category, price, active FROM menu_items ORDER BY id ASC'
      ).all();
      const soldMap = new Map();
      for (const li of lineItems) {
        const key = li.menu_item_id || li.item_name;
        const prev = soldMap.get(key) || { units_sold: 0, gross_sales: 0 };
        soldMap.set(key, {
          units_sold: prev.units_sold + Number(li.qty || 0),
          gross_sales: prev.gross_sales + Number(li.unit_price || 0) * Number(li.qty || 0),
        });
      }
      const inventoryRows = (allMenu || []).map((m) => {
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
        return new Response([header, ...lines].join('\n'), {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="garix-inventory-${from}-to-${to}.csv"`,
            ...CORS_HEADERS,
          },
        });
      }
      return jsonResponse({ from, to, count: inventoryRows.length, inventory: inventoryRows });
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

    const enriched = (orders || []).map((o) => ({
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
              ord.id, ord.token_no || ord.id, targetLabel, ord.order_date, ord.paid_at || ord.created_at,
              ord.customer_name, ord.whatsapp_number, '', '', '', 0, 0, 0,
              ord.total_amount, ord.payment_provider || '', ord.payment_id || '', ord.status, ord.notes || '',
            ].map(csvCell).join(',')
          );
        } else {
          for (const li of ord.items) {
            lines.push(
              [
                ord.id, ord.token_no || ord.id, targetLabel, ord.order_date, ord.paid_at || ord.created_at,
                ord.customer_name, ord.whatsapp_number, li.sku_code, li.item_name, li.category,
                li.qty, li.unit_price, li.line_total, ord.total_amount,
                ord.payment_provider || '', ord.payment_id || '', ord.status, ord.notes || '',
              ].map(csvCell).join(',')
            );
          }
        }
      }
      return new Response([header, ...lines].join('\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="garix-orders-${from}-to-${to}.csv"`,
          ...CORS_HEADERS,
        },
      });
    }

    return jsonResponse({ from, to, count: enriched.length, orders: enriched });
  }

  const notesMatch = pathname.match(/^\/api\/orders\/(\d+)\/notes$/);
  if (notesMatch && method === 'PUT') {
    const orderId = Number(notesMatch[1]);
    const body = await request.json().catch(() => ({}));
    const notes = String(body?.notes ?? '').trim();
    const existing = await env.DB.prepare('SELECT id FROM orders WHERE id = ?').bind(orderId).first();
    if (!existing) return jsonResponse({ error: 'Order not found' }, 404);
    await env.DB.prepare('UPDATE orders SET notes = ? WHERE id = ?').bind(notes, orderId).run();
    const updated = await getOrderWithDetails(env, orderId);
    await broadcastEvent(env, 'kitchen', 'order-updated', updated);
    await broadcastEvent(env, `order:${orderId}`, 'order-updated', updated);
    await recordActivity(env, {
      screen: 'Kitchen',
      action: 'prep_note_updated',
      actor: 'Kitchen Staff',
      orderId: updated.id,
      tokenNo: updated.token_no,
      tableNo: updated.table_no,
      summary: `Prep note updated for #${updated.token_no}: "${notes || 'cleared'}"`,
    });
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
    const aiInfo = getWorkerAiInfo(env);
    return jsonResponse({
      geminiConfigured: aiInfo.configured,
      provider: aiInfo.provider,
      model: aiInfo.model,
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
    await refreshWorkerUpsellTargets(env);
    const { results: menuItems } = await env.DB.prepare(
      'SELECT id, upsell_targets FROM menu_items WHERE active = 1 ORDER BY id ASC'
    ).all();
    const aiInfo = getWorkerAiInfo(env);
    return jsonResponse({
      engine: aiInfo.model,
      updatedCount: menuItems?.length || 0,
      pairings: (menuItems || []).map((m) => ({ source_item_id: m.id, targets: safeParseJson(m.upsell_targets, []) })),
    });
  }

  if (pathname === '/api/ai/daily-digest' && method === 'GET') {
    const dateStr = url.searchParams.get('date') || getCafeDateString(env);
    const [metrics, settings] = await Promise.all([
      computeDailyMetrics(env, dateStr),
      env.DB.prepare('SELECT cafe_name FROM cafe_settings WHERE id = 1').first(),
    ]);
    const cafeName = settings?.cafe_name || 'Garix Brew & Bite';

    let narrative = buildFallbackDigestNarrative(cafeName, metrics);
    try {
      const res = await callStructuredWorkerAI(env, {
        userPrompt: `You are the commercial growth advisor for "${cafeName}". Using ONLY these exact metrics, write a daily owner digest:\n${JSON.stringify(metrics)}`,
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

  if (pathname === '/api/ai/recommend' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const query = String(body?.query || '').trim();
    const cartItemIds = Array.isArray(body?.cartItemIds) ? body.cartItemIds : [];
    const history = Array.isArray(body?.history)
      ? body.history
          .slice(-8)
          .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && String(h.text || '').trim())
          .map((h) => ({ role: h.role, text: String(h.text).trim() }))
      : [];

    if (!query) {
      return jsonResponse({ error: 'Tell us what you are in the mood for.' }, 400);
    }

    const { results: menuItems } = await env.DB.prepare(
      'SELECT id, name, category, description, price, prep_minutes, is_veg, active FROM menu_items WHERE active = 1 ORDER BY id ASC'
    ).all();

    const activeItems = (menuItems || []).map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      description: m.description || '',
      price: Number(m.price),
      prep_minutes: m.prep_minutes,
      is_veg: Boolean(m.is_veg),
    }));

    const latestLower = query.toLowerCase();
    const priorUserTurns = history.filter((h) => h.role === 'user').length;
    const isRejection =
      /^(no+|nah|nope|not really|never mind|nvm|neither|none)\b/i.test(latestLower) ||
      /\b(not that|don't want|dont want|something else|other options)\b/i.test(latestLower);

    const buildScoredFallback = () => {
      const mergedQ = isRejection
        ? latestLower
        : [
            ...history.filter((h) => h.role === 'user').slice(-3).map((h) => h.text),
            query,
          ]
            .join(' ')
            .toLowerCase();
      const priceMatch = mergedQ.match(/(?:under|below|less than|<=?)\s*(?:rs\.?|₹)?\s*(\d+)/i);
      const maxPrice = priceMatch ? Number(priceMatch[1]) : null;
      const vegOnly = /\b(veg|vegetarian|eggless)\b/i.test(mergedQ);
      const qWithoutNegSweet = mergedQ.replace(/\b(less|low|no|not|without)\s+(sweet|sugar)\b/gi, '');
      const wantsWarm = /\b(warm|hot|sad|low|cozy|comfort|rain|tired|hug|soothing|chill|sick)\b/i.test(mergedQ);
      const wantsCold = /\b(cold|iced|ice|refresh|summer|cool|frappe|chilled)\b/i.test(mergedQ);
      const wantsSweet = /\b(sweet|chocolate|chocolatey|cocoa|cake|dessert|brownie|treat|sugar|indulgent)\b/i.test(qWithoutNegSweet);
      const wantsSavory = /\b(hungry|meal|lunch|dinner|snack|savory|spicy|sandwich|panini|savoury|bread)\b/i.test(mergedQ);
      const wantsCaffeine = /\b(coffee|espresso|caffeine|awake|focus|work|study|strong|boost)\b/i.test(mergedQ);

      let candidates = activeItems.filter((item) => {
        if (maxPrice !== null && item.price > maxPrice) return false;
        if (vegOnly && !item.is_veg) return false;
        return true;
      });
      if (candidates.length === 0) candidates = activeItems;

      const scored = candidates.map((item) => {
        const text = `${item.name} ${item.category} ${item.description}`.toLowerCase();
        let score = 0;
        const isIced = /\b(iced|cold|frappuccino|lemonade)\b/.test(text);
        const isHotDrink = /\b(hot|latte|cappuccino|macchiato|mocha|chai|espresso|chocolate)\b/.test(text) && !isIced;
        const isDessert = /\b(cake|brownie|cheesecake|dessert|truffle|chocolate|muffin)\b/.test(text);
        const isSavory = /\b(panini|ciabatta|sandwich|toast|dosa|idli|savory)\b/.test(text);

        if (wantsWarm) {
          if (isHotDrink) score += 5;
          if (/\b(hot chocolate|cappuccino|caramel macchiato|brownie|croissant|panini)\b/.test(text)) score += 3;
          if (isIced) score -= 4;
        }
        if (wantsCold) {
          if (isIced) score += 6;
          if (isHotDrink) score -= 3;
        }
        if (wantsSweet && (isDessert || /\b(hot chocolate|caramel|chocolate|croissant|muffin)\b/.test(text))) score += 5;
        if (wantsSavory && isSavory) score += 6;
        if (wantsCaffeine && /\b(espresso|cold brew|latte|cappuccino|macchiato|frappuccino)\b/.test(text)) score += 5;
        for (const token of mergedQ.split(/[^a-z0-9]+/).filter((t) => t.length >= 3)) {
          if (text.includes(token)) score += 2;
        }
        return { item, score };
      });

      scored.sort((a, b) => b.score - a.score || a.item.price - b.item.price);
      const picks = scored.slice(0, 3).map(({ item }) => {
        const text = `${item.name} ${item.category}`.toLowerCase();
        const isBeverage = /\b(coffee|espresso|macchiato|cappuccino|latte|frappuccino|brew|chai|tea|chocolate)\b/.test(text);
        const isLemonade = /\blemonade\b/.test(text);
        const isSavory = /\b(panini|ciabatta|sandwich|toast)\b/.test(text);
        let primary;
        let secondary;
        if (/\b(dairy[- ]?free|vegan|lactose|oat)\b/i.test(mergedQ) && isBeverage && !isLemonade) primary = 'Oat Milk';
        else if (/\balmond\b/i.test(mergedQ) && isBeverage && !isLemonade) primary = 'Almond Milk';
        if (/\b(less sweet|no sugar|low sugar|unsweetened|sugar[- ]?free)\b/i.test(mergedQ)) {
          secondary = isLemonade ? 'Less Sweet' : isBeverage ? 'Less Sugar' : undefined;
        } else if (/\b(strong|extra shot|double|caffeine kick)\b/i.test(mergedQ) && isBeverage && !isLemonade) {
          secondary = 'Extra Espresso Shot';
        } else if (/\b(light ice|no ice)\b/i.test(mergedQ) && (isLemonade || /\b(iced|cold)\b/.test(text))) {
          secondary = /\bno ice\b/i.test(mergedQ) ? 'No Ice' : 'Light Ice';
        } else if (/\b(crisp|crispy|extra crisp)\b/i.test(mergedQ) && isSavory) {
          primary = 'Extra Crisp';
        }
        const suggested_custom =
          primary || secondary ? { ...(primary ? { primary } : {}), ...(secondary ? { secondary } : {}) } : undefined;
        return {
          item_id: item.id,
          reason: wantsWarm
            ? `Warm, comforting ${item.category.toLowerCase()} favorite`
            : wantsCold
            ? `Chilled pick-me-up ready in ~${item.prep_minutes || 3} mins`
            : wantsSweet
            ? 'Rich treat to lift your mood'
            : wantsSavory
            ? 'Freshly toasted & satisfying counter bite'
            : `${item.category} pick · ready in ~${item.prep_minutes || 4} mins`,
          ...(suggested_custom ? { suggested_custom } : {}),
        };
      });

      const reply =
        wantsWarm && /\b(sad|low|tired|hug|sick)\b/i.test(mergedQ)
          ? 'Sending warmth your way — tap any pick below to customize and add it right to your bag.'
          : wantsWarm
          ? 'Warm, comforting pours ready right away — tap to customize if needed!'
          : wantsCold
          ? 'Cool, refreshing counter picks ready right up.'
          : wantsSweet
          ? 'Rich, comforting favorites — tap any to pick milk or toppings.'
          : wantsSavory
          ? 'Warm, hearty bites straight off the counter press.'
          : 'Here are top matching picks from our counter for you.';

      return { mergedQ, wantsWarm, wantsCold, wantsSweet, wantsSavory, wantsCaffeine, maxPrice, picks, reply };
    };

    if (activeItems.length > 0) {
      try {
        const validIds = new Set(activeItems.map((m) => m.id));
        const res = await callStructuredWorkerAI(env, {
          systemPrompt: [
            'You are Garix AI, a warm, crisp AI Menu Concierge for Garix.',
            'Goal: Understand the customer quickly and get them to clickable menu recommendations within 2-4 total replies MAX.',
            'Menu catalog (ONLY reference items & exact prices from this list; NEVER invent items):',
            JSON.stringify(activeItems),
            cartItemIds.length > 0 ? `Customer currently has in bag (item IDs): ${JSON.stringify(cartItemIds)}` : '',
            `Current customer message turn: #${priorUserTurns + 1}.`,
            'Strict Rules:',
            '- NEVER ask questions about drink/food customizations (milk type, sweetness/sugar, whipped cream, toppings, drizzle, ice level, extra espresso shot, crispness, or packing) — customers customize all of those cleanly on the item popup when clicked!',
            '- On Turn 1: If the request already hints at a concrete type/taste/dish (e.g. "iced coffee", "chocolate dessert", "paneer panini"), return 1-3 recommendations immediately! Ask ONLY 1 quick high-level clarifying question (recommendations: []) ONLY if Turn 1 is genuinely vague ("hi", "im sick", "what should i order", "recommend something").',
            '- On Turn 2+: Now that the user has answered, DO NOT stretch the conversation with extra follow-up questions about textures or toppings — IMMEDIATELY return 1-3 concrete menu recommendations (only return [] if they explicitly rejected suggestions with "no"/"something else" without naming a direction). Keep reply concise (1 short friendly sentence).',
            '- Keep follow_up_chips short (max 3 chips, high-level vibe/category swaps like "Iced instead" or "Add a pastry", NEVER micro-customizations like "Less sweet" or "Extra whipped cream").',
            '- Only populate suggested_custom if the customer explicitly specified a dietary/prep constraint in their own text (e.g., "oat milk", "less sweet").',
          ]
            .filter(Boolean)
            .join('\n'),
          messages: history,
          userPrompt: query,
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string' },
              follow_up_chips: {
                type: 'array',
                items: { type: 'string' },
              },
              recommendations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    item_id: { type: 'integer' },
                    reason: { type: 'string' },
                    suggested_custom: {
                      type: 'object',
                      properties: {
                        primary: { type: 'string' },
                        secondary: { type: 'string' },
                      },
                    },
                  },
                  required: ['item_id', 'reason'],
                },
              },
            },
            required: ['reply', 'recommendations'],
          },
        });
        if (res?.parsed?.reply) {
          let filtered = (res.parsed.recommendations || []).filter((r) => validIds.has(r.item_id)).slice(0, 3);
          let chips = Array.isArray(res.parsed.follow_up_chips)
            ? res.parsed.follow_up_chips.map((c) => String(c).trim()).filter(Boolean).slice(0, 3)
            : [];
          let replyText = res.parsed.reply;

          // Hard cap: never drag conversation past Turn 2 without showing actionable order cards
          if (priorUserTurns >= 1 && !isRejection && filtered.length === 0) {
            const fb = buildScoredFallback();
            filtered = fb.picks.slice(0, 2);
            chips = fb.wantsCold ? ['Hot drink instead', 'Pair a savory bite'] : ['Something iced', 'Pair a bakery snack'];
          }

          return jsonResponse({
            engine: res.model,
            reply: replyText,
            follow_up_chips: chips,
            recommendations: filtered,
          });
        }
      } catch (err) {
        console.error('Worker AI /api/ai/recommend error:', err?.message || err);
        // Fall through to context-aware mood matcher
      }
    }

    const fb = buildScoredFallback();
    const mentionsSpecificItem = activeItems.some((m) =>
      m.name
        .toLowerCase()
        .split(/\s+/)
        .some((w) => w.length >= 4 && latestLower.includes(w))
    );

    if (isRejection) {
      return jsonResponse({
        engine: 'smart-concierge',
        reply: 'No worries — want something chilled & refreshing, or a savory grilled bite instead?',
        follow_up_chips: ['Iced & refreshing', 'Warm savory bite', 'Sweet dessert'],
        recommendations: [],
      });
    }

    if (
      priorUserTurns === 0 &&
      !fb.wantsWarm &&
      !fb.wantsCold &&
      !fb.wantsSweet &&
      !fb.wantsSavory &&
      fb.maxPrice === null &&
      !mentionsSpecificItem
    ) {
      return jsonResponse({
        engine: 'smart-concierge',
        reply: fb.wantsCaffeine
          ? 'Coffee sounds great — hot or iced?'
          : 'Are you feeling a warm drink, something iced, or a bite to eat?',
        follow_up_chips: fb.wantsCaffeine
          ? ['Hot coffee', 'Iced coffee']
          : ['Warm drink', 'Iced drink', 'Savory bite'],
        recommendations: [],
      });
    }

    return jsonResponse({
      engine: 'smart-concierge',
      reply: fb.reply,
      follow_up_chips: fb.wantsCold ? ['Hot drink instead', 'Pair a snack'] : ['Something iced', 'Pair a snack'],
      recommendations: fb.picks,
    });
  }

  if (pathname === '/api/ai/auto-write-item' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const cleanName = String(body?.name || '').trim();
    const cleanCat = String(body?.category || 'Signature').trim();
    const price = body?.price;
    if (!cleanName) return jsonResponse({ error: 'Enter an item name first.' }, 400);

    const lower = `${cleanName} ${cleanCat}`.toLowerCase();
    const fallback = {
      engine: 'smart-writer',
      description: `Freshly crafted ${cleanName.toLowerCase()} prepared to order at our counter.`,
      prep_minutes: /\b(cold|iced|lemonade|croissant|muffin|cake|brownie|cheesecake)\b/.test(lower)
        ? 3
        : /\b(panini|ciabatta|sandwich|dosa)\b/.test(lower)
        ? 6
        : 4,
      is_veg: !/\b(chicken|egg|bacon|ham|turkey|tuna|fish|meat|mutton|pepperoni)\b/.test(lower),
    };
    if (/\b(espresso|latte|macchiato|cappuccino|mocha)\b/.test(lower)) {
      fallback.description = `Velvety double-shot ${cleanName.toLowerCase()} balanced with steamed milk & warm aroma.`;
    } else if (/\b(cold brew|frappuccino|iced)\b/.test(lower)) {
      fallback.description = `Chilled slow-steeped ${cleanName.toLowerCase()} poured over crystal ice for a crisp finish.`;
    } else if (/\b(croissant|pastry|muffin)\b/.test(lower)) {
      fallback.description = `Flaky, golden-baked ${cleanName.toLowerCase()} served warm from our morning batch.`;
    } else if (/\b(cake|brownie|cheesecake)\b/.test(lower)) {
      fallback.description = `Rich, decadent ${cleanName.toLowerCase()} crafted for sweet counter indulgence.`;
    } else if (/\b(panini|ciabatta|sandwich|toast)\b/.test(lower)) {
      fallback.description = `Artisan pressed ${cleanName.toLowerCase()} layered with herbs, melted cheese & signature sauce.`;
    }

    try {
      const res = await callStructuredWorkerAI(env, {
        userPrompt: `Write an editorial, appetizing 1-sentence cafe menu description (10-16 words), realistic prep_minutes (2-10), and is_veg boolean for: "${cleanName}" in category "${cleanCat}"${price ? ` priced at ₹${price}` : ''}.`,
        schema: {
          type: 'object',
          properties: {
            description: { type: 'string' },
            prep_minutes: { type: 'integer' },
            is_veg: { type: 'boolean' },
          },
          required: ['description', 'prep_minutes', 'is_veg'],
        },
      });
      if (res?.parsed?.description) {
        return jsonResponse({ engine: res.model, ...res.parsed });
      }
    } catch {
      // Fallback already populated
    }
    return jsonResponse(fallback);
  }

  if (pathname === '/api/ai/combo-suggestions' && method === 'GET') {
    const [{ results: menuRows }, { results: salesRows }] = await Promise.all([
      env.DB.prepare('SELECT id, name, category, price, active FROM menu_items WHERE active = 1 ORDER BY id ASC').all(),
      env.DB.prepare(
        `SELECT oi.menu_item_id, COALESCE(SUM(oi.qty), 0) AS units_sold
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.payment_status = 'paid'
         GROUP BY oi.menu_item_id`
      ).all(),
    ]);

    const active = menuRows || [];
    const salesCountById = {};
    for (const r of salesRows || []) {
      if (r.menu_item_id) salesCountById[r.menu_item_id] = Number(r.units_sold || 0);
    }
    if (active.length < 2) {
      return jsonResponse({ engine: 'smart-heuristic', combos: [], salesCountById });
    }

    const sortedBySales = [...active].sort((a, b) => (salesCountById[b.id] || 0) - (salesCountById[a.id] || 0));
    const topAnchors = sortedBySales.slice(0, Math.min(4, active.length));
    const slowMovers = [...sortedBySales].reverse().slice(0, Math.min(5, active.length));

    const buildFallback = () => {
      const combos = [];
      for (let i = 0; i < Math.min(3, slowMovers.length); i++) {
        const slow = slowMovers[i];
        const anchor =
          topAnchors.find((a) => a.id !== slow.id && a.category !== slow.category) ||
          topAnchors.find((a) => a.id !== slow.id);
        if (!anchor) continue;
        const bundlePrice = Math.max(99, Math.round(((Number(anchor.price) + Number(slow.price)) * 0.9) / 5) * 5);
        combos.push({
          combo_name: `${anchor.name.split(' ').slice(0, 2).join(' ')} + ${slow.name.split(' ').slice(0, 2).join(' ')} Pair`,
          anchor_item_id: anchor.id,
          slow_item_id: slow.id,
          suggested_price: bundlePrice,
          pitch: `Pair bestseller ${anchor.name} with slow-mover ${slow.name} to lift attachment.`,
        });
      }
      return { engine: 'smart-heuristic', combos };
    };

    try {
      const compact = active.map((m) => ({
        id: m.id,
        name: m.name,
        category: m.category,
        price: Number(m.price),
        units_sold_7d: salesCountById[m.id] || 0,
      }));
      const validIds = new Set(active.map((m) => m.id));
      const res = await callStructuredWorkerAI(env, {
        userPrompt: `You are optimizing cafe profit margins. Given recent unit sales, propose 2-3 high-margin combos pairing a high-volume bestseller (anchor_item_id) with a low-selling item (slow_item_id) at ~10% bundle discount:\n${JSON.stringify(compact)}`,
        schema: {
          type: 'object',
          properties: {
            combos: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  combo_name: { type: 'string' },
                  anchor_item_id: { type: 'integer' },
                  slow_item_id: { type: 'integer' },
                  suggested_price: { type: 'number' },
                  pitch: { type: 'string' },
                },
                required: ['combo_name', 'anchor_item_id', 'slow_item_id', 'suggested_price', 'pitch'],
              },
            },
          },
          required: ['combos'],
        },
      });
      const filtered = (res?.parsed?.combos || []).filter(
        (c) => validIds.has(c.anchor_item_id) && validIds.has(c.slow_item_id) && c.anchor_item_id !== c.slow_item_id
      );
      if (filtered.length > 0) {
        return jsonResponse({ engine: res.model, combos: filtered, salesCountById });
      }
    } catch {
      // Fallback already populated
    }

    return jsonResponse({ ...buildFallback(), salesCountById });
  }

  // SETTINGS ROUTES
  if (pathname === '/api/settings' && method === 'GET') {
    const settings = await env.DB.prepare(
      'SELECT cafe_name, tagline, upi_id, ai_upsells_enabled, service_mode, table_count, updated_at FROM cafe_settings WHERE id = 1'
    ).first();
    const origin = url.origin;
    return jsonResponse({
      ...(settings
        ? {
            ...settings,
            ai_upsells_enabled: Boolean(settings.ai_upsells_enabled),
            service_mode: settings.service_mode || 'hybrid',
            table_count: Number(settings.table_count || 8),
          }
        : {
            cafe_name: 'Garix Brew & Bite',
            tagline: 'Scan · Pay · Pick Up at Counter',
            upi_id: 'garixcafe@upi',
            ai_upsells_enabled: true,
            service_mode: 'hybrid',
            table_count: 8,
          }),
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
    const validMode = ['counter', 'table', 'hybrid'].includes(String(body.service_mode || '').toLowerCase())
      ? String(body.service_mode).toLowerCase()
      : null;
    const parsedCount =
      body.table_count !== undefined && body.table_count !== null
        ? Math.max(1, Math.min(100, Number.parseInt(String(body.table_count), 10) || 8))
        : null;
    const updated = await env.DB.prepare(
      `UPDATE cafe_settings
       SET cafe_name = COALESCE(?, cafe_name),
           tagline = COALESCE(?, tagline),
           upi_id = COALESCE(?, upi_id),
           ai_upsells_enabled = COALESCE(?, ai_upsells_enabled),
           service_mode = COALESCE(?, service_mode),
           table_count = COALESCE(?, table_count),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1
       RETURNING cafe_name, tagline, upi_id, ai_upsells_enabled, service_mode, table_count, updated_at`
    )
      .bind(
        body.cafe_name !== undefined ? String(body.cafe_name).trim() : null,
        body.tagline !== undefined ? String(body.tagline).trim() : null,
        body.upi_id !== undefined ? String(body.upi_id).trim() : null,
        body.ai_upsells_enabled !== undefined ? (body.ai_upsells_enabled ? 1 : 0) : null,
        validMode,
        parsedCount
      )
      .first();
    return jsonResponse({
      ...updated,
      ai_upsells_enabled: Boolean(updated.ai_upsells_enabled),
      service_mode: updated.service_mode || 'hybrid',
      table_count: Number(updated.table_count || 8),
    });
  }

  if (pathname === '/api/settings/qr' && method === 'GET') {
    const targetUrl = String(url.searchParams.get('url') || `${env.APP_PUBLIC_URL || url.origin}/menu`);
    return jsonResponse({ url: targetUrl, mode: 'client-canvas' });
  }

  if (pathname === '/api/settings/whatsapp-web' && method === 'GET') {
    const mode = getWhatsAppMode(env);
    if (mode === 'meta') {
      return jsonResponse({
        connected: true,
        state: 'connected',
        mode: 'meta',
        user: 'Meta WhatsApp Cloud API',
      });
    }
    if (env.N8N_WHATSAPP_WEBHOOK_URL && env.N8N_WHATSAPP_WEBHOOK_URL.includes('/whatsapp-web/send')) {
      try {
        const bridgeUrl = env.N8N_WHATSAPP_WEBHOOK_URL.replace(/\/send$/, '');
        const r = await fetch(bridgeUrl);
        if (r.ok) return jsonResponse(await r.json());
      } catch {
        // Bridge unreachable
      }
    }
    return jsonResponse({ connected: false, state: 'idle', mode });
  }

  if (
    (pathname === '/api/settings/whatsapp-web/connect' ||
      pathname === '/api/settings/whatsapp-web/disconnect') &&
    method === 'POST'
  ) {
    const mode = getWhatsAppMode(env);
    if (env.N8N_WHATSAPP_WEBHOOK_URL && env.N8N_WHATSAPP_WEBHOOK_URL.includes('/whatsapp-web/send')) {
      try {
        const suffix = pathname.endsWith('/connect') ? '/connect' : '/disconnect';
        const bridgeUrl = env.N8N_WHATSAPP_WEBHOOK_URL.replace(/\/send$/, suffix);
        const bodyText = await request.text();
        const r = await fetch(bridgeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: bodyText || '{}',
        });
        const data = await r.json().catch(() => ({}));
        return jsonResponse(data, r.status);
      } catch (err) {
        return jsonResponse({
          connected: false,
          state: 'error',
          mode,
          lastError: `WhatsApp bridge unreachable: ${err.message}`,
        }, 502);
      }
    }
    return jsonResponse({
      connected: mode === 'meta',
      state: mode === 'meta' ? 'connected' : 'unsupported',
      mode,
      lastError: mode === 'meta' ? null : 'WhatsApp Web bridge is not active on this Worker.',
    });
  }

  return jsonResponse({ error: 'API route not found' }, 404);
}

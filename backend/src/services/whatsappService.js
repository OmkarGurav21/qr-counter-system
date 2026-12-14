const db = require('../config/db');
const { getBridgeStatus, sendViaWebBridge } = require('./whatsappWebBridge');
const { recordActivity } = require('./activityLogService');

function normalizeWhatsAppNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  // Default Indian 10-digit mobile numbers to +91
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

function formatDisplayPhone(normalized) {
  const digits = normalizeWhatsAppNumber(normalized);
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

function getWhatsAppMode() {
  const configured = (process.env.WHATSAPP_MODE || 'auto').toLowerCase();
  const hasMeta = Boolean(
    process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN
  );
  const hasN8n = Boolean(process.env.N8N_WHATSAPP_WEBHOOK_URL);
  const hasWeb = getBridgeStatus().connected;

  if (configured === 'sandbox') return 'sandbox';
  if (configured === 'web') return hasWeb ? 'web' : 'sandbox';
  if (configured === 'n8n') return hasN8n ? 'n8n' : 'sandbox';
  if (configured === 'meta') {
    return hasMeta ? 'meta' : 'sandbox';
  }
  if (hasMeta) return 'meta';
  if (hasN8n) return 'n8n';
  if (hasWeb) return 'web';
  return 'sandbox';
}

function buildReceiptMessage({ cafeName, order }) {
  const itemLines = (order.items || [])
    .map((item) => `• ${item.qty}x ${item.item_name || item.name} — ₹${Number(item.unit_price || item.price) * item.qty}`)
    .join('\n');

  const noteLine = order.notes ? `\n📝 Note: ${order.notes}` : '';
  const whereBadge = order.table_no ? ` · Table #${order.table_no}` : '';
  const prepLine = order.table_no ? `⏱ Serving to *Table #${order.table_no}* in *~${order.estimated_minutes} mins*` : `⏱ Est. Pickup: *~${order.estimated_minutes} mins*`;
  const readyLine = order.table_no
    ? `We'll message you right here as soon as your order leaves for *Table #${order.table_no}*!`
    : `We'll message you right here as soon as *Token #${order.token_no}* is ready at the counter!`;

  return [
    `✅ *Order Confirmed — Token #${order.token_no}${whereBadge}*`,
    `Hi ${order.customer_name}, thanks for ordering at *${cafeName}*!`,
    '',
    `🧾 *Order Details:*`,
    itemLines,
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

function buildReadyMessage({ cafeName, order }) {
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

async function sendMetaCloudText({ toDigits, body, templateName, templateParams = [] }) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const version = process.env.WHATSAPP_API_VERSION || 'v21.0';

  const endpoint = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;

  const payload = templateName
    ? {
        messaging_product: 'whatsapp',
        to: toDigits,
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'en' },
          components: templateParams.length
            ? [
                {
                  type: 'body',
                  parameters: templateParams.map((text) => ({ type: 'text', text: String(text) })),
                },
              ]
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

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error?.message || `Meta API HTTP ${response.status}`);
  }

  return data?.messages?.[0]?.id || null;
}

async function sendViaN8nWebhook({ orderId, toDigits, messageType, body, templateName, templateParams }) {
  const webhookUrl = process.env.N8N_WHATSAPP_WEBHOOK_URL;
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: 'qr-counter-system',
      orderId,
      recipient: toDigits,
      messageType,
      body,
      templateName: templateName || null,
      templateParams,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message || `n8n webhook HTTP ${response.status}`);
  }

  return data?.messages?.[0]?.id || data?.executionId || `n8n_${Date.now()}`;
}

async function dispatchWhatsApp({
  orderId = null,
  recipient,
  messageType,
  body,
  templateName = '',
  templateParams = [],
  io = null,
}) {
  const toDigits = normalizeWhatsAppNumber(recipient);
  const mode = getWhatsAppMode();
  let deliveryStatus = 'simulated';
  let provider = 'sandbox';
  let providerMessageId = `sim_wamid_${Date.now()}`;
  let errorDetail = null;

  if (mode === 'meta' && toDigits) {
    provider = 'meta_cloud';
    try {
      const msgId = await sendMetaCloudText({
        toDigits,
        body,
        templateName: templateName || undefined,
        templateParams,
      });
      deliveryStatus = 'sent';
      providerMessageId = msgId;
    } catch (err) {
      deliveryStatus = 'failed';
      errorDetail = err.message;
      console.error(`WhatsApp Meta delivery error (${messageType}):`, err.message);
    }
  } else if (mode === 'n8n' && toDigits) {
    provider = 'n8n';
    try {
      const msgId = await sendViaN8nWebhook({
        orderId,
        toDigits,
        messageType,
        body,
        templateName,
        templateParams,
      });
      deliveryStatus = 'sent';
      providerMessageId = msgId;
    } catch (err) {
      deliveryStatus = 'failed';
      errorDetail = err.message;
      console.error(`WhatsApp n8n webhook error (${messageType}):`, err.message);
    }
  } else if (mode === 'web' && toDigits) {
    provider = 'whatsapp_web';
    try {
      const msgId = await sendViaWebBridge({ toDigits, body });
      deliveryStatus = 'sent';
      providerMessageId = msgId;
    } catch (err) {
      deliveryStatus = 'failed';
      errorDetail = err.message;
      console.error(`WhatsApp Web bridge error (${messageType}):`, err.message);
    }
  }

  const { rows } = await db.query(
    `INSERT INTO whatsapp_logs
       (order_id, recipient, message_type, body, provider, delivery_status, provider_message_id, error_detail)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [orderId, toDigits, messageType, body, provider, deliveryStatus, providerMessageId, errorDetail]
  );

  const logEntry = rows[0];
  await recordActivity(
    {
      screen: 'WhatsApp',
      action: `whatsapp_${messageType}`,
      actor: 'System',
      orderId,
      summary: `WhatsApp ${messageType} (${deliveryStatus}) sent to ${toDigits} via ${provider}`,
    },
    io
  );
  if (io) {
    if (orderId) {
      io.to(`order:${orderId}`).emit('whatsapp-dispatched', logEntry);
    }
    io.to('admin').emit('whatsapp-dispatched', logEntry);
  }

  return logEntry;
}

async function sendOrderReceipt({ cafeName, order, io }) {
  const body = buildReceiptMessage({ cafeName, order });
  const log = await dispatchWhatsApp({
    orderId: order.id,
    recipient: order.whatsapp_number,
    messageType: 'receipt',
    body,
    templateName: process.env.WHATSAPP_TEMPLATE_RECEIPT || '',
    templateParams: [
      order.customer_name,
      `#${order.token_no}`,
      cafeName,
      `₹${Number(order.total_amount).toFixed(0)}`,
      `${order.estimated_minutes} mins`,
    ],
    io,
  });

  await db.query('UPDATE orders SET whatsapp_receipt_status = $1 WHERE id = $2', [
    log.delivery_status,
    order.id,
  ]);

  return log;
}

async function sendOrderReadyAlert({ cafeName, order, io }) {
  const body = buildReadyMessage({ cafeName, order });
  const log = await dispatchWhatsApp({
    orderId: order.id,
    recipient: order.whatsapp_number,
    messageType: 'ready_alert',
    body,
    templateName: process.env.WHATSAPP_TEMPLATE_READY || '',
    templateParams: [order.customer_name, `#${order.token_no}`, cafeName],
    io,
  });

  await db.query('UPDATE orders SET whatsapp_ready_status = $1 WHERE id = $2', [
    log.delivery_status,
    order.id,
  ]);

  return log;
}

module.exports = {
  normalizeWhatsAppNumber,
  formatDisplayPhone,
  getWhatsAppMode,
  buildReceiptMessage,
  buildReadyMessage,
  dispatchWhatsApp,
  sendOrderReceipt,
  sendOrderReadyAlert,
};

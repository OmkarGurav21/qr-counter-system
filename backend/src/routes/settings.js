const express = require('express');
const QRCode = require('qrcode');
const router = express.Router();
const db = require('../config/db');
const { recordActivity } = require('../services/activityLogService');
const { getPaymentMode } = require('../services/paymentService');
const { getWhatsAppMode } = require('../services/whatsappService');
const {
  getBridgeStatus,
  startWhatsAppBridge,
  disconnectWhatsAppBridge,
  sendViaWebBridge,
} = require('../services/whatsappWebBridge');

function resolvePublicMenuUrl(req) {
  if (process.env.APP_PUBLIC_URL) {
    return `${process.env.APP_PUBLIC_URL.replace(/\/$/, '')}/menu`;
  }
  const host = req.get('host');
  if (host) {
    return `${req.protocol}://${host}/menu`;
  }
  return 'http://localhost:5173/menu';
}

// GET /api/settings - Cafe config & integration status
router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT cafe_name, tagline, upi_id, ai_upsells_enabled, service_mode, table_count, updated_at FROM cafe_settings WHERE id = 1'
    );
    const settings = rows[0] || {
      cafe_name: 'Garix Brew & Bite',
      tagline: 'Scan · Pay · Pick Up at Counter',
      upi_id: 'garixcafe@upi',
      ai_upsells_enabled: true,
      service_mode: 'hybrid',
      table_count: 8,
    };

    const orderUrl = resolvePublicMenuUrl(req);
    const dialect = await db.getDialect();

    res.json({
      ...settings,
      service_mode: settings.service_mode || 'hybrid',
      table_count: Number(settings.table_count || 8),
      orderUrl,
      capabilities: {
        database: dialect,
        paymentMode: getPaymentMode(),
        whatsappMode: getWhatsAppMode(),
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
      },
    });
  } catch (err) {
    console.error('Error reading settings:', err);
    res.status(500).json({ error: 'Failed to read settings' });
  }
});

// PUT /api/settings - Update cafe branding & settings
router.put('/', async (req, res) => {
  const { cafe_name, tagline, upi_id, ai_upsells_enabled, service_mode, table_count } = req.body || {};
  const validMode = ['counter', 'table', 'hybrid'].includes(String(service_mode || '').toLowerCase())
    ? String(service_mode).toLowerCase()
    : null;
  const parsedCount =
    table_count !== undefined && table_count !== null
      ? Math.max(1, Math.min(100, Number.parseInt(String(table_count), 10) || 8))
      : null;

  try {
    const { rows } = await db.query(
      `UPDATE cafe_settings
       SET cafe_name = COALESCE($1, cafe_name),
           tagline = COALESCE($2, tagline),
           upi_id = COALESCE($3, upi_id),
           ai_upsells_enabled = COALESCE($4, ai_upsells_enabled),
           service_mode = COALESCE($5, service_mode),
           table_count = COALESCE($6, table_count),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1
       RETURNING cafe_name, tagline, upi_id, ai_upsells_enabled, service_mode, table_count, updated_at`,
      [
        cafe_name !== undefined ? String(cafe_name).trim() : null,
        tagline !== undefined ? String(tagline).trim() : null,
        upi_id !== undefined ? String(upi_id).trim() : null,
        ai_upsells_enabled !== undefined ? Boolean(ai_upsells_enabled) : null,
        validMode,
        parsedCount,
      ]
    );
    await recordActivity(
      {
        screen: 'Admin',
        action: 'settings_updated',
        actor: 'Admin',
        summary: `Updated cafe settings (Mode: ${rows[0].service_mode}, Tables: ${rows[0].table_count})`,
      },
      req.app.get('io')
    );
    res.json(rows[0]);
  } catch (err) {
    console.error('Error updating settings:', err);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// GET /api/settings/qr - Generate single Master Counter QR PNG/SVG
router.get('/qr', async (req, res) => {
  const targetUrl = String(req.query.url || resolvePublicMenuUrl(req));
  const format = (req.query.format || 'svg').toLowerCase();

  try {
    if (format === 'png') {
      const buffer = await QRCode.toBuffer(targetUrl, {
        width: 720,
        margin: 2,
        color: { dark: '#141519', light: '#FFFFFF' },
      });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Disposition', 'attachment; filename="counter-qr.png"');
      return res.send(buffer);
    }

    const dataUrl = await QRCode.toDataURL(targetUrl, {
      width: 512,
      margin: 2,
      color: { dark: '#141519', light: '#FFFFFF' },
    });
    res.json({ url: targetUrl, dataUrl });
  } catch (err) {
    console.error('Error generating QR code:', err);
    res.status(500).json({ error: 'Failed to generate QR code' });
  }
});

// GET /api/settings/whatsapp-web - Embedded WhatsApp Web bridge status & QR
router.get('/whatsapp-web', (req, res) => {
  res.json(getBridgeStatus());
});

// POST /api/settings/whatsapp-web/connect - Start/restart embedded WhatsApp Web QR or Pairing session
router.post('/whatsapp-web/connect', async (req, res) => {
  try {
    const forceNew = Boolean(req.body?.forceNew);
    const phoneNumber = req.body?.phoneNumber ? String(req.body.phoneNumber) : '';
    await startWhatsAppBridge({ forceNew, phoneNumber });
    res.json(getBridgeStatus());
  } catch (err) {
    console.error('WhatsApp Web connect error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/settings/whatsapp-web/disconnect - Logout embedded WhatsApp Web session
router.post('/whatsapp-web/disconnect', async (req, res) => {
  try {
    await disconnectWhatsAppBridge();
    res.json(getBridgeStatus());
  } catch (err) {
    console.error('WhatsApp Web disconnect error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/settings/whatsapp-web/send - Webhook endpoint for Cloudflare Worker
router.post('/whatsapp-web/send', async (req, res) => {
  try {
    const { recipient, body } = req.body || {};
    const digits = String(recipient || '').replace(/\D/g, '');
    if (!digits || !body) {
      return res.status(400).json({ error: 'recipient and body are required' });
    }
    const id = await sendViaWebBridge({ toDigits: digits, body });
    res.json({ ok: true, id });
  } catch (err) {
    console.error('WhatsApp Web send error:', err);
    res.status(502).json({ error: err.message });
  }
});

module.exports = router;

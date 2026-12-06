const express = require('express');
const router = express.Router();
const db = require('../config/db');
const {
  getModelName,
  getActiveAiInfo,
  extractMenuFromMediaOrText,
  generateMenuUpsellPairings,
  generateDailyDigestNarrative,
  recommendMenuByMood,
  autoWriteMenuItem,
  generateSlowMoverCombos,
} = require('../services/aiService');
const { computeDailyMetrics, getRecentCoOccurrencePairs } = require('../services/analyticsService');
const { getCafeDateString } = require('../services/etaService');
const { getPaymentMode } = require('../services/paymentService');
const { getWhatsAppMode, dispatchWhatsApp } = require('../services/whatsappService');

// GET /api/ai/status - Capability & configuration summary (no secrets exposed)
router.get('/status', (req, res) => {
  const aiInfo = getActiveAiInfo();
  res.json({
    geminiConfigured: aiInfo.configured,
    provider: aiInfo.provider,
    model: aiInfo.model,
    paymentMode: getPaymentMode(),
    whatsappMode: getWhatsAppMode(),
    ownerWhatsAppConfigured: Boolean(process.env.OWNER_WHATSAPP_NUMBER),
  });
});

// POST /api/ai/menu-import - Photo-to-Menu & text menu digitization via Gemini multimodal
router.post('/menu-import', async (req, res) => {
  const { imageBase64, mimeType, rawText } = req.body || {};

  if (!imageBase64 && !String(rawText || '').trim()) {
    return res.status(400).json({ error: 'Upload a menu image or paste menu text to scan' });
  }

  try {
    // Strip data URI prefix if sent directly from FileReader
    const cleanBase64 = imageBase64
      ? String(imageBase64).replace(/^data:[^;]+;base64,/, '')
      : null;

    const result = await extractMenuFromMediaOrText({
      imageBase64: cleanBase64,
      mimeType: mimeType || 'image/jpeg',
      rawText: rawText ? String(rawText).trim() : '',
    });

    res.json(result);
  } catch (err) {
    console.error('AI menu import failed:', err);
    res.status(500).json({ error: err.message || 'Failed to parse menu with AI' });
  }
});

// POST /api/ai/generate-upsells - Pre-compute AI cart pairings across active menu
router.post('/generate-upsells', async (req, res) => {
  try {
    const [{ rows: menuItems }, coOccurrence] = await Promise.all([
      db.query('SELECT id, name, category, price, active FROM menu_items ORDER BY id ASC'),
      getRecentCoOccurrencePairs(),
    ]);

    const { engine, pairings } = await generateMenuUpsellPairings(menuItems, coOccurrence);

    await db.transaction(async (tx) => {
      for (const pairing of pairings) {
        await tx.query('UPDATE menu_items SET upsell_targets = $1 WHERE id = $2', [
          JSON.stringify(pairing.targets),
          pairing.source_item_id,
        ]);
      }
    });

    res.json({
      engine,
      updatedCount: pairings.length,
      pairings,
    });
  } catch (err) {
    console.error('AI upsell generation failed:', err);
    res.status(500).json({ error: err.message || 'Failed to generate AI upsell pairings' });
  }
});

// GET /api/ai/daily-digest - Compute grounded sales + repeat-customer metrics + AI summary
router.get('/daily-digest', async (req, res) => {
  const dateStr = req.query.date || getCafeDateString();

  try {
    const [metrics, settingsRes] = await Promise.all([
      computeDailyMetrics(dateStr),
      db.query('SELECT cafe_name FROM cafe_settings WHERE id = 1'),
    ]);
    const cafeName = settingsRes.rows[0]?.cafe_name || 'Garix Brew & Bite';

    const narrative = await generateDailyDigestNarrative({ cafeName, metrics });

    await db.query(
      `INSERT INTO daily_digests (digest_date, summary_json, whatsapp_text)
       VALUES ($1, $2, $3)`,
      [dateStr, JSON.stringify({ metrics, narrative }), narrative.whatsapp_summary]
    );

    res.json({
      cafeName,
      metrics,
      narrative,
    });
  } catch (err) {
    console.error('Daily digest error:', err);
    res.status(500).json({ error: 'Failed to generate daily digest' });
  }
});

// POST /api/ai/daily-digest/send-whatsapp - Dispatch owner digest to WhatsApp
router.post('/daily-digest/send-whatsapp', async (req, res) => {
  const dateStr = req.body?.date || getCafeDateString();
  const recipient = req.body?.recipient || process.env.OWNER_WHATSAPP_NUMBER || '919999999999';

  try {
    const [metrics, settingsRes] = await Promise.all([
      computeDailyMetrics(dateStr),
      db.query('SELECT cafe_name FROM cafe_settings WHERE id = 1'),
    ]);
    const cafeName = settingsRes.rows[0]?.cafe_name || 'Garix Brew & Bite';
    const narrative = await generateDailyDigestNarrative({ cafeName, metrics });

    const log = await dispatchWhatsApp({
      orderId: null,
      recipient,
      messageType: 'owner_digest',
      body: narrative.whatsapp_summary,
      io: req.app.get('io'),
    });

    res.json({
      dispatched: true,
      log,
      narrative,
      metrics,
    });
  } catch (err) {
    console.error('Failed to send owner digest to WhatsApp:', err);
    res.status(500).json({ error: 'Failed to send digest to WhatsApp' });
  }
});

// POST /api/ai/recommend - Multi-turn conversational Garix AI concierge
router.post('/recommend', async (req, res) => {
  const query = String(req.body?.query || '').trim();
  const cartItemIds = Array.isArray(req.body?.cartItemIds) ? req.body.cartItemIds : [];
  const history = Array.isArray(req.body?.history) ? req.body.history : [];

  if (!query) {
    return res.status(400).json({ error: 'Tell us what you are in the mood for.' });
  }

  try {
    const { rows: menuItems } = await db.query(
      'SELECT id, name, category, description, price, prep_minutes, is_veg, active FROM menu_items WHERE active = true ORDER BY id ASC'
    );
    const result = await recommendMenuByMood({ query, menuItems, cartItemIds, history });
    res.json(result);
  } catch (err) {
    console.error('AI recommend failed:', err);
    res.status(500).json({ error: 'Could not get suggestions right now.' });
  }
});

// POST /api/ai/auto-write-item - Generate 1-line description, prep time & dietary tag
router.post('/auto-write-item', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const category = String(req.body?.category || 'Signature').trim();
  const price = req.body?.price;
  if (!name) {
    return res.status(400).json({ error: 'Enter an item name first.' });
  }
  try {
    const result = await autoWriteMenuItem({ name, category, price });
    res.json(result);
  } catch (err) {
    console.error('AI auto-write failed:', err);
    res.status(500).json({ error: 'Auto-write failed.' });
  }
});

// GET /api/ai/combo-suggestions - Pair slow-moving items with top sellers
router.get('/combo-suggestions', async (req, res) => {
  try {
    const [{ rows: menuItems }, { rows: salesRows }] = await Promise.all([
      db.query('SELECT id, name, category, price, active FROM menu_items WHERE active = true ORDER BY id ASC'),
      db.query(
        `SELECT oi.menu_item_id, COALESCE(SUM(oi.qty), 0) AS units_sold
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.payment_status = 'paid'
         GROUP BY oi.menu_item_id`
      ),
    ]);
    const salesCountById = {};
    for (const r of salesRows) {
      if (r.menu_item_id) salesCountById[r.menu_item_id] = Number(r.units_sold || 0);
    }
    const result = await generateSlowMoverCombos({ menuItems, salesCountById });
    res.json({ ...result, salesCountById });
  } catch (err) {
    console.error('Combo suggestions failed:', err);
    res.status(500).json({ error: 'Failed to generate combo suggestions' });
  }
});

module.exports = router;

const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { predictQueueEta } = require('../services/etaService');
const { generateMenuUpsellPairings, clearUpsellCache } = require('../services/aiService');
const { recordActivity } = require('../services/activityLogService');

function triggerBackgroundUpsellRefresh() {
  clearUpsellCache();
  setImmediate(async () => {
    try {
      const { rows } = await db.query(
        'SELECT id, name, category, price, active FROM menu_items ORDER BY id ASC'
      );
      const { pairings } = await generateMenuUpsellPairings(rows, []);
      for (const p of pairings) {
        await db.query('UPDATE menu_items SET upsell_targets = $1 WHERE id = $2', [
          JSON.stringify(p.targets),
          p.source_item_id,
        ]);
      }
    } catch (err) {
      console.error('Background upsell refresh skipped:', err.message);
    }
  });
}

function safeParseJson(str, fallback = []) {
  try {
    return JSON.parse(str || '[]');
  } catch {
    return fallback;
  }
}

// GET /api/menu - Active menu items + live queue ETA for customers
router.get('/', async (req, res) => {
  try {
    const [{ rows }, eta, settingsRes] = await Promise.all([
      db.query(
        `SELECT id, name, category, description, price, prep_minutes, is_veg, active, upsell_targets
         FROM menu_items
         WHERE active = true
         ORDER BY category ASC, id ASC`
      ),
      predictQueueEta([]),
      db.query('SELECT cafe_name, tagline, upi_id, ai_upsells_enabled FROM cafe_settings WHERE id = 1'),
    ]);

    const items = rows.map((row) => ({
      ...row,
      price: Number(row.price),
      prep_minutes: Number(row.prep_minutes || 4),
      upsell_targets: safeParseJson(row.upsell_targets, []),
    }));

    res.json({
      items,
      eta,
      cafe: settingsRes.rows[0] || {
        cafe_name: 'Garix Brew & Bite',
        tagline: 'Scan · Pay · Pick Up at Counter',
        ai_upsells_enabled: true,
      },
    });
  } catch (err) {
    console.error('Error fetching menu:', err);
    res.status(500).json({ error: 'Failed to fetch menu' });
  }
});

// GET /api/menu/all - All menu items for admin
router.get('/all', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, name, category, description, price, cost_price, prep_minutes, is_veg, active, upsell_targets, created_at
       FROM menu_items
       ORDER BY id ASC`
    );

    res.json(
      rows.map((row) => ({
        ...row,
        price: Number(row.price),
        cost_price: Number(row.cost_price || 0),
        prep_minutes: Number(row.prep_minutes || 4),
        upsell_targets: safeParseJson(row.upsell_targets, []),
      }))
    );
  } catch (err) {
    console.error('Error fetching admin menu:', err);
    res.status(500).json({ error: 'Failed to fetch menu' });
  }
});

// POST /api/menu - Add new menu item
router.post('/', async (req, res) => {
  const {
    name,
    category = 'Signature',
    description = '',
    price,
    cost_price = 0,
    prep_minutes = 4,
    is_veg = true,
  } = req.body;

  if (!name || price === undefined || Number.isNaN(Number(price))) {
    return res.status(400).json({ error: 'Valid name and price are required' });
  }

  try {
    const { rows } = await db.query(
      `INSERT INTO menu_items (name, category, description, price, cost_price, prep_minutes, is_veg, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)
       RETURNING *`,
      [
        String(name).trim(),
        String(category || 'Signature').trim(),
        String(description || '').trim(),
        Number(price),
        Math.max(0, Number(cost_price) || 0),
        Math.max(1, Math.min(45, Number(prep_minutes) || 4)),
        Boolean(is_veg),
      ]
    );
    const created = rows[0];
    triggerBackgroundUpsellRefresh();
    await recordActivity(
      {
        screen: 'Admin',
        action: 'menu_item_created',
        actor: 'Admin',
        summary: `Added menu item "${created.name}" (₹${Number(created.price)}) in ${created.category}`,
      },
      req.app.get('io')
    );
    res.status(201).json({
      ...created,
      price: Number(created.price),
      cost_price: Number(created.cost_price || 0),
      upsell_targets: safeParseJson(created.upsell_targets, []),
    });
  } catch (err) {
    console.error('Error adding menu item:', err);
    res.status(500).json({ error: 'Failed to add menu item' });
  }
});

// POST /api/menu/bulk - Bulk import extracted items from AI Photo-to-Menu Importer
router.post('/bulk', async (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Items array is required' });
  }

  try {
    const inserted = await db.transaction(async (tx) => {
      const results = [];
      for (const item of items) {
        if (!item?.name || item.price === undefined || Number.isNaN(Number(item.price))) {
          continue;
        }
        const { rows } = await tx.query(
          `INSERT INTO menu_items (name, category, description, price, prep_minutes, is_veg, active)
           VALUES ($1, $2, $3, $4, $5, $6, true)
           RETURNING *`,
          [
            String(item.name).trim(),
            String(item.category || 'Signature').trim(),
            String(item.description || '').trim(),
            Number(item.price),
            Math.max(1, Math.min(45, Number(item.prep_minutes) || 4)),
            item.is_veg !== false,
          ]
        );
        results.push({
          ...rows[0],
          price: Number(rows[0].price),
          upsell_targets: [],
        });
      }
      return results;
    });

    triggerBackgroundUpsellRefresh();
    res.status(201).json({ importedCount: inserted.length, items: inserted });
  } catch (err) {
    console.error('Error bulk importing menu items:', err);
    res.status(500).json({ error: 'Failed to bulk import items' });
  }
});

// PUT /api/menu/:id - Update menu item
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, category, description, price, cost_price, prep_minutes, is_veg, active } = req.body;

  try {
    const { rows } = await db.query(
      `UPDATE menu_items
       SET name = COALESCE($1, name),
           category = COALESCE($2, category),
           description = COALESCE($3, description),
           price = COALESCE($4, price),
           cost_price = COALESCE($5, cost_price),
           prep_minutes = COALESCE($6, prep_minutes),
           is_veg = COALESCE($7, is_veg),
           active = COALESCE($8, active)
       WHERE id = $9
       RETURNING *`,
      [
        name !== undefined ? String(name).trim() : null,
        category !== undefined ? String(category).trim() : null,
        description !== undefined ? String(description).trim() : null,
        price !== undefined ? Number(price) : null,
        cost_price !== undefined ? Math.max(0, Number(cost_price) || 0) : null,
        prep_minutes !== undefined ? Math.max(1, Number(prep_minutes)) : null,
        is_veg !== undefined ? Boolean(is_veg) : null,
        active !== undefined ? Boolean(active) : null,
        Number(id),
      ]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    await recordActivity(
      {
        screen: 'Admin',
        action: 'menu_item_updated',
        actor: 'Admin',
        summary: `Updated menu item "${rows[0].name}" (₹${Number(rows[0].price)} · ${rows[0].active ? 'Active' : 'Paused'})`,
      },
      req.app.get('io')
    );

    res.json({
      ...rows[0],
      price: Number(rows[0].price),
      cost_price: Number(rows[0].cost_price || 0),
      upsell_targets: safeParseJson(rows[0].upsell_targets, []),
    });
  } catch (err) {
    console.error('Error updating menu item:', err);
    res.status(500).json({ error: 'Failed to update menu item' });
  }
});

// DELETE /api/menu/:id - Delete menu item
router.delete('/:id', async (req, res) => {
  try {
    const { rows } = await db.query('DELETE FROM menu_items WHERE id = $1 RETURNING id', [
      Number(req.params.id),
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Menu item not found' });
    }
    await recordActivity(
      {
        screen: 'Admin',
        action: 'menu_item_deleted',
        actor: 'Admin',
        summary: `Deleted menu item #${rows[0].id}`,
      },
      req.app.get('io')
    );
    res.json({ deleted: true, id: rows[0].id });
  } catch (err) {
    console.error('Error deleting menu item:', err);
    res.status(500).json({ error: 'Failed to delete menu item' });
  }
});

module.exports = router;

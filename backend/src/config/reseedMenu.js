const db = require('./db');
const { ensureSchema, SAMPLE_MENU } = require('./initDb');

async function reseedMenu() {
  await ensureSchema({ seed: false });
  await db.query('UPDATE menu_items SET active = 0');
  await db.query(
    'DELETE FROM menu_items WHERE id NOT IN (SELECT DISTINCT menu_item_id FROM order_items WHERE menu_item_id IS NOT NULL)'
  );

  const insertedByName = new Map();
  for (const item of SAMPLE_MENU) {
    const res = await db.query(
      `INSERT INTO menu_items (name, category, description, price, prep_minutes, is_veg, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, name`,
      [item.name, item.category, item.description, item.price, item.prep_minutes, item.is_veg, true]
    );
    insertedByName.set(res.rows[0].name, res.rows[0].id);
  }

  for (const item of SAMPLE_MENU) {
    const selfId = insertedByName.get(item.name);
    const targets = (item.upsell_targets || [])
      .map((t) => {
        const targetId = insertedByName.get(t.itemName);
        return targetId ? { item_id: targetId, pitch: t.pitch } : null;
      })
      .filter(Boolean);
    if (targets.length > 0) {
      await db.query('UPDATE menu_items SET upsell_targets = $1 WHERE id = $2', [
        JSON.stringify(targets),
        selfId,
      ]);
    }
  }

  const activeRes = await db.query(
    'SELECT id, name, category, price FROM menu_items WHERE active = 1 ORDER BY id'
  );
  console.log(`Seeded ${activeRes.rows.length} Starbucks & Coffee Nation menu items:`);
  console.table(activeRes.rows);
  await db.close();
}

reseedMenu().catch(async (err) => {
  console.error('Reseed failed:', err);
  await db.close();
  process.exit(1);
});

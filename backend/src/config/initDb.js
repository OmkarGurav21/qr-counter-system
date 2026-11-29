const db = require('./db');

const SAMPLE_MENU = [
  {
    name: 'Filter Coffee',
    category: 'Coffee & Chai',
    description: 'Slow-brewed South Indian decoction with frothy farm milk.',
    price: 40,
    prep_minutes: 3,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Bun Maska', pitch: 'Warm buttered bun pairs best with filter coffee' },
      { itemName: 'Medu Vada (2 pcs)', pitch: 'Crispy hot vada to dip & crunch' },
    ],
  },
  {
    name: 'Masala Chai',
    category: 'Coffee & Chai',
    description: 'Assam leaf simmered with crushed ginger, cardamom & tulsi.',
    price: 30,
    prep_minutes: 3,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Bun Maska', pitch: 'Classic Irani chai & bun maska pairing' },
      { itemName: 'Cheese Corn Toast', pitch: 'Hot toasted bite alongside cutting chai' },
    ],
  },
  {
    name: 'Iced Vietnamese Cold Brew',
    category: 'Coffee & Chai',
    description: '18-hour single-origin cold brew over condensed milk & ice.',
    price: 130,
    prep_minutes: 2,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Chocolate Brownie', pitch: 'Rich fudge brownie balances bold espresso' },
    ],
  },
  {
    name: 'Crispy Masala Dosa',
    category: 'Hot Plates',
    description: 'Golden ghee roast dosa stuffed with spiced potato & coconut chutney.',
    price: 85,
    prep_minutes: 6,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Filter Coffee', pitch: 'Finish with a hot Filter Coffee for ₹40' },
      { itemName: 'Medu Vada (2 pcs)', pitch: 'Add 2 crispy vadas to share' },
    ],
  },
  {
    name: 'Steamed Idli (2 pcs)',
    category: 'Hot Plates',
    description: 'Pillow-soft rice cakes served with piping hot sambar & 2 chutneys.',
    price: 50,
    prep_minutes: 4,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Filter Coffee', pitch: 'Morning staple: add hot Filter Coffee' },
    ],
  },
  {
    name: 'Medu Vada (2 pcs)',
    category: 'Snacks',
    description: 'Crunchy golden lentil doughnuts with peppercorn & curry leaves.',
    price: 55,
    prep_minutes: 4,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Filter Coffee', pitch: 'Pair with freshly brewed Filter Coffee' },
    ],
  },
  {
    name: 'Bun Maska',
    category: 'Snacks',
    description: 'Pillowy sweet milk bun generously slathered with whipped butter.',
    price: 45,
    prep_minutes: 2,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Masala Chai', pitch: 'Essential pairing: add hot Masala Chai' },
    ],
  },
  {
    name: 'Cheese Corn Toast',
    category: 'Snacks',
    description: 'Char-grilled sourdough topped with spiced sweet corn & mozzarella.',
    price: 95,
    prep_minutes: 5,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Iced Vietnamese Cold Brew', pitch: 'Cool down with an Iced Cold Brew' },
    ],
  },
  {
    name: 'Chocolate Brownie',
    category: 'Desserts',
    description: 'Warm dark cocoa walnut brownie served in a takeaway box.',
    price: 90,
    prep_minutes: 2,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Filter Coffee', pitch: 'Cut the sweetness with hot Filter Coffee' },
    ],
  },
];

async function ensureSchema({ seed = true } = {}) {
  const dialect = await db.getDialect();

  if (dialect === 'postgres') {
    await db.execRaw(`
      CREATE TABLE IF NOT EXISTS cafe_settings (
        id INTEGER PRIMARY KEY DEFAULT 1,
        cafe_name VARCHAR(120) NOT NULL DEFAULT 'Garix Brew & Bite',
        tagline VARCHAR(200) NOT NULL DEFAULT 'Scan · Pay · Pick Up at Counter',
        upi_id VARCHAR(120) DEFAULT 'garixcafe@upi',
        ai_upsells_enabled BOOLEAN DEFAULT true,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS menu_items (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        category VARCHAR(60) NOT NULL DEFAULT 'Signature',
        description TEXT DEFAULT '',
        price NUMERIC(10,2) NOT NULL,
        prep_minutes INTEGER NOT NULL DEFAULT 4,
        is_veg BOOLEAN DEFAULT true,
        active BOOLEAN DEFAULT true,
        upsell_targets TEXT DEFAULT '[]',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        token_no INTEGER,
        order_date VARCHAR(10) NOT NULL,
        customer_name VARCHAR(100) NOT NULL,
        whatsapp_number VARCHAR(20) NOT NULL,
        notes TEXT DEFAULT '',
        total_amount NUMERIC(10,2) NOT NULL,
        estimated_minutes INTEGER NOT NULL DEFAULT 5,
        payment_status VARCHAR(20) NOT NULL DEFAULT 'pending',
        payment_provider VARCHAR(20) NOT NULL DEFAULT 'demo',
        payment_order_id VARCHAR(100),
        payment_id VARCHAR(100),
        status VARCHAR(30) NOT NULL DEFAULT 'awaiting_payment',
        whatsapp_receipt_status VARCHAR(20) DEFAULT 'pending',
        whatsapp_ready_status VARCHAR(20) DEFAULT 'pending',
        paid_at TIMESTAMP,
        ready_at TIMESTAMP,
        completed_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id SERIAL PRIMARY KEY,
        order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
        menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
        item_name VARCHAR(120) NOT NULL,
        unit_price NUMERIC(10,2) NOT NULL,
        qty INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS whatsapp_logs (
        id SERIAL PRIMARY KEY,
        order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
        recipient VARCHAR(30) NOT NULL,
        message_type VARCHAR(30) NOT NULL,
        body TEXT NOT NULL,
        provider VARCHAR(30) NOT NULL,
        delivery_status VARCHAR(20) NOT NULL,
        provider_message_id VARCHAR(120),
        error_detail TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS daily_digests (
        id SERIAL PRIMARY KEY,
        digest_date VARCHAR(10) NOT NULL,
        summary_json TEXT NOT NULL,
        whatsapp_text TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS whatsapp_auth_state (
        key_id VARCHAR(200) PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_date_token ON orders(order_date, token_no);
    `);
  } else {
    await db.execRaw(`
      CREATE TABLE IF NOT EXISTS cafe_settings (
        id INTEGER PRIMARY KEY DEFAULT 1,
        cafe_name TEXT NOT NULL DEFAULT 'Garix Brew & Bite',
        tagline TEXT NOT NULL DEFAULT 'Scan · Pay · Pick Up at Counter',
        upi_id TEXT DEFAULT 'garixcafe@upi',
        ai_upsells_enabled INTEGER DEFAULT 1,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS menu_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Signature',
        description TEXT DEFAULT '',
        price REAL NOT NULL,
        prep_minutes INTEGER NOT NULL DEFAULT 4,
        is_veg INTEGER DEFAULT 1,
        active INTEGER DEFAULT 1,
        upsell_targets TEXT DEFAULT '[]',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token_no INTEGER,
        order_date TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        whatsapp_number TEXT NOT NULL,
        notes TEXT DEFAULT '',
        total_amount REAL NOT NULL,
        estimated_minutes INTEGER NOT NULL DEFAULT 5,
        payment_status TEXT NOT NULL DEFAULT 'pending',
        payment_provider TEXT NOT NULL DEFAULT 'demo',
        payment_order_id TEXT,
        payment_id TEXT,
        status TEXT NOT NULL DEFAULT 'awaiting_payment',
        whatsapp_receipt_status TEXT DEFAULT 'pending',
        whatsapp_ready_status TEXT DEFAULT 'pending',
        paid_at TEXT,
        ready_at TEXT,
        completed_at TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
        menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
        item_name TEXT NOT NULL,
        unit_price REAL NOT NULL,
        qty INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS whatsapp_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
        recipient TEXT NOT NULL,
        message_type TEXT NOT NULL,
        body TEXT NOT NULL,
        provider TEXT NOT NULL,
        delivery_status TEXT NOT NULL,
        provider_message_id TEXT,
        error_detail TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS daily_digests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        digest_date TEXT NOT NULL,
        summary_json TEXT NOT NULL,
        whatsapp_text TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS whatsapp_auth_state (
        key_id TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_date_token ON orders(order_date, token_no);
    `);
  }

  // Ensure default cafe_settings row exists
  const settingsRes = await db.query('SELECT id FROM cafe_settings WHERE id = 1');
  if (settingsRes.rows.length === 0) {
    await db.query(
      `INSERT INTO cafe_settings (id, cafe_name, tagline, upi_id, ai_upsells_enabled)
       VALUES ($1, $2, $3, $4, $5)`,
      [1, 'Garix Brew & Bite', 'Scan · Pay · Pick Up at Counter', 'garixcafe@upi', true]
    );
  }

  if (seed) {
    const countRes = await db.query('SELECT COUNT(*) AS count FROM menu_items');
    if (Number(countRes.rows[0].count) === 0) {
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

      // Wire initial smart upsell targets using actual inserted IDs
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
      console.log('Seeded counter cafe menu & smart upsell pairings');
    }
  }
}

if (require.main === module) {
  ensureSchema({ seed: true })
    .then(async () => {
      const dialect = await db.getDialect();
      console.log(`Database initialized successfully (${dialect})`);
      await db.close();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Database initialization failed:', err);
      await db.close();
      process.exit(1);
    });
}

module.exports = { ensureSchema };

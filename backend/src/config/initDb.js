const db = require('./db');

const SAMPLE_MENU = [
  {
    name: 'Caffe Latte',
    category: 'Hot Coffee & Espresso',
    description: 'Rich, full-bodied espresso steamed with silky micro-foam milk.',
    price: 365,
    prep_minutes: 4,
    is_veg: true,
    upsell_targets: [
      { itemName: 'French Butter Croissant', pitch: 'Flaky French butter croissant pairs best with a Latte' },
      { itemName: 'Pain au Chocolat', pitch: 'Warm chocolate croissant alongside creamy espresso' },
    ],
  },
  {
    name: 'Caramel Macchiato',
    category: 'Hot Coffee & Espresso',
    description: 'Steamed milk & vanilla syrup marked with espresso and golden caramel drizzle.',
    price: 415,
    prep_minutes: 4,
    is_veg: true,
    upsell_targets: [
      { itemName: 'New York Baked Cheesecake', pitch: 'Velvety cheesecake balances caramel espresso notes' },
      { itemName: 'French Butter Croissant', pitch: 'Classic morning bakery pairing' },
    ],
  },
  {
    name: 'Cappuccino',
    category: 'Hot Coffee & Espresso',
    description: 'Dark roasted espresso under a thick, smoothed layer of cocoa-dusted milk foam.',
    price: 295,
    prep_minutes: 4,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Blueberry Streusel Muffin', pitch: 'Spiced crumble muffin pairs warmly with Cappuccino' },
      { itemName: 'Pain au Chocolat', pitch: 'Crisp chocolate pastry for dipping' },
    ],
  },
  {
    name: 'Signature Hot Chocolate',
    category: 'Hot Coffee & Espresso',
    description: 'Steamed milk blended with Belgian dark cocoa & mocha drizzle.',
    price: 375,
    prep_minutes: 4,
    is_veg: true,
    upsell_targets: [
      { itemName: 'French Butter Croissant', pitch: 'Light flaky croissant balances rich cocoa' },
    ],
  },
  {
    name: 'Vanilla Sweet Cream Cold Brew',
    category: 'Cold Brew & Frappuccinos',
    description: '20-hour slow-steeped cold brew topped with house-made vanilla sweet cream.',
    price: 435,
    prep_minutes: 3,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Peri Peri Paneer Panini', pitch: 'Smoky toasted panini alongside chilled cold brew' },
      { itemName: 'Choco Fudge Walnut Brownie', pitch: 'Rich dark cocoa brownie complements smooth cold brew' },
    ],
  },
  {
    name: 'Iced Caramel Macchiato',
    category: 'Cold Brew & Frappuccinos',
    description: 'Espresso combined with vanilla syrup, chilled milk over ice & caramel drizzle.',
    price: 425,
    prep_minutes: 3,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Chilli Cheese Garlic Toastie', pitch: 'Warm melty sourdough toastie with iced coffee' },
    ],
  },
  {
    name: 'Java Chip Frappuccino',
    category: 'Cold Brew & Frappuccinos',
    description: 'Mocha sauce and roasted Java chips blended with coffee, ice & whipped cream.',
    price: 475,
    prep_minutes: 4,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Peri Peri Paneer Panini', pitch: 'Savory crunch to balance blended mocha' },
    ],
  },
  {
    name: 'Cold Brew Lemonade',
    category: 'Cold Brew & Frappuccinos',
    description: 'Sparkling zesty lemonade layered with bold single-origin cold brew coffee.',
    price: 300,
    prep_minutes: 3,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Smoked Chicken Ciabatta', pitch: 'Hearty toasted ciabatta with citrus cold brew' },
    ],
  },
  {
    name: 'Peri Peri Paneer Panini',
    category: 'Sandwiches & Paninis',
    description: 'Grill-marked sourdough panini pressed with smoky peri-peri paneer & melted mozzarella.',
    price: 280,
    prep_minutes: 6,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Cold Brew Lemonade', pitch: 'Refresh with a sparkling Cold Brew Lemonade' },
      { itemName: 'Iced Caramel Macchiato', pitch: 'Cool down with an Iced Caramel Macchiato' },
    ],
  },
  {
    name: 'Smoked Chicken Ciabatta',
    category: 'Sandwiches & Paninis',
    description: 'Artisan toasted ciabatta layered with herb-roasted chicken, caramelized onions & greens.',
    price: 340,
    prep_minutes: 6,
    is_veg: false,
    upsell_targets: [
      { itemName: 'Vanilla Sweet Cream Cold Brew', pitch: 'Pair with velvety Vanilla Sweet Cream Cold Brew' },
    ],
  },
  {
    name: 'Chilli Cheese Garlic Toastie',
    category: 'Sandwiches & Paninis',
    description: 'Char-grilled sourdough topped with roasted sweet corn, herbs & melted mozzarella.',
    price: 260,
    prep_minutes: 5,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Cappuccino', pitch: 'Classic café pairing with hot Cappuccino' },
    ],
  },
  {
    name: 'French Butter Croissant',
    category: 'Croissants & Bakery',
    description: 'Flaky, golden-baked all-butter French pastry with crisp laminated layers.',
    price: 240,
    prep_minutes: 3,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Caffe Latte', pitch: 'Essential café duo: pair with a Caffe Latte' },
    ],
  },
  {
    name: 'Pain au Chocolat',
    category: 'Croissants & Bakery',
    description: 'Crisp laminated pastry folded around two batons of rich dark chocolate.',
    price: 290,
    prep_minutes: 3,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Cappuccino', pitch: 'Warm chocolate pastry pairs best with Cappuccino' },
    ],
  },
  {
    name: 'Blueberry Streusel Muffin',
    category: 'Croissants & Bakery',
    description: 'Tender vanilla muffin packed with wild blueberries and cinnamon oat crumble.',
    price: 250,
    prep_minutes: 2,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Caramel Macchiato', pitch: 'Finish with a warm Caramel Macchiato' },
    ],
  },
  {
    name: 'New York Baked Cheesecake',
    category: 'Cakes & Desserts',
    description: 'Velvety baked cream cheese cake over a buttery golden graham crust.',
    price: 350,
    prep_minutes: 2,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Vanilla Sweet Cream Cold Brew', pitch: 'Cut the richness with smooth Cold Brew' },
    ],
  },
  {
    name: 'Belgian Chocolate Truffle Cake',
    category: 'Cakes & Desserts',
    description: 'Three layers of moist dark cocoa sponge glazed in Belgian chocolate ganache.',
    price: 320,
    prep_minutes: 2,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Cappuccino', pitch: 'Pair decadent chocolate ganache with frothy Cappuccino' },
    ],
  },
  {
    name: 'Choco Fudge Walnut Brownie',
    category: 'Cakes & Desserts',
    description: 'Warm dark cocoa walnut brownie with crisp crinkle top.',
    price: 310,
    prep_minutes: 2,
    is_veg: true,
    upsell_targets: [
      { itemName: 'Caffe Latte', pitch: 'Pair warm fudge brownie with a velvety Latte' },
    ],
  },
];

const SAMPLE_STOCK_ITEMS = [
  { name: 'Espresso Beans (House Roast)', category: 'Coffee & Dairy', unit: 'kg', par_level: '3 kg', status: 'ok', current_qty: '4.5 kg' },
  { name: 'Full-Cream Milk', category: 'Coffee & Dairy', unit: 'L', par_level: '12 L', status: 'low', current_qty: '6 L' },
  { name: 'Oat Milk Barista Edition', category: 'Coffee & Dairy', unit: 'L', par_level: '4 L', status: 'ok', current_qty: '5 L' },
  { name: 'Vanilla & Caramel Syrups', category: 'Coffee & Dairy', unit: 'bottles', par_level: '2 bottles', status: 'ok', current_qty: '3 bottles' },
  { name: 'Frozen French Fries', category: 'Kitchen Prep', unit: 'kg', par_level: '5 kg', status: 'low', current_qty: '2.5 kg' },
  { name: 'Peri-Peri Seasoning & Sauces', category: 'Kitchen Prep', unit: 'packs', par_level: '2 packs', status: 'ok', current_qty: '4 packs' },
  { name: 'Paneer & Mozzarella Block', category: 'Kitchen Prep', unit: 'kg', par_level: '2 kg', status: 'ok', current_qty: '3 kg' },
  { name: 'French Butter Croissants', category: 'Bakery', unit: 'pcs', par_level: '12 pcs', status: 'out', current_qty: '0 pcs' },
  { name: 'Brownie & Cheesecake Trays', category: 'Bakery', unit: 'trays', par_level: '2 trays', status: 'ok', current_qty: '2 trays' },
  { name: 'Takeaway Cups, Lids & Boxes', category: 'Packaging', unit: 'sleeves', par_level: '4 sleeves', status: 'ok', current_qty: '7 sleeves' },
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
        service_mode VARCHAR(20) DEFAULT 'hybrid',
        table_count INTEGER DEFAULT 8,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS menu_items (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        category VARCHAR(60) NOT NULL DEFAULT 'Signature',
        description TEXT DEFAULT '',
        price NUMERIC(10,2) NOT NULL,
        cost_price NUMERIC(10,2) NOT NULL DEFAULT 0,
        prep_minutes INTEGER NOT NULL DEFAULT 4,
        is_veg BOOLEAN DEFAULT true,
        active BOOLEAN DEFAULT true,
        upsell_targets TEXT DEFAULT '[]',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        token_no INTEGER,
        table_no INTEGER,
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

      CREATE UNIQUE INDEX IF NOT EXISTS idx_whatsapp_auth ON whatsapp_auth_state(key_id);
        key_id VARCHAR(200) PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS stock_items (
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
      );

      CREATE TABLE IF NOT EXISTS stock_restocks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stock_item_id INTEGER REFERENCES stock_items(id) ON DELETE SET NULL,
        item_name TEXT NOT NULL,
        qty_label TEXT DEFAULT '',
        total_cost REAL NOT NULL DEFAULT 0,
        supplier TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        restocked_at TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_date_token ON orders(order_date, token_no);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS table_no INTEGER;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'online';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS online_paid_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_due_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_paid_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
      ALTER TABLE cafe_settings ADD COLUMN IF NOT EXISTS service_mode VARCHAR(20) DEFAULT 'hybrid';
      ALTER TABLE cafe_settings ADD COLUMN IF NOT EXISTS table_count INTEGER DEFAULT 8;
      ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS cost_price NUMERIC(10,2) NOT NULL DEFAULT 0;

      CREATE TABLE IF NOT EXISTS stock_items (
        id SERIAL PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        category VARCHAR(60) NOT NULL DEFAULT 'Kitchen Prep',
        unit VARCHAR(30) NOT NULL DEFAULT 'units',
        par_level VARCHAR(40) DEFAULT '',
        status VARCHAR(16) NOT NULL DEFAULT 'ok',
        current_qty VARCHAR(40) DEFAULT '',
        last_checked_by VARCHAR(60) DEFAULT '',
        last_checked_at TIMESTAMP,
        active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS stock_restocks (
        id SERIAL PRIMARY KEY,
        stock_item_id INTEGER REFERENCES stock_items(id) ON DELETE SET NULL,
        item_name VARCHAR(120) NOT NULL,
        qty_label VARCHAR(50) DEFAULT '',
        total_cost NUMERIC(10,2) NOT NULL DEFAULT 0,
        supplier VARCHAR(80) DEFAULT '',
        notes TEXT DEFAULT '',
        restocked_at VARCHAR(10) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS activity_logs (
        id SERIAL PRIMARY KEY,
        screen VARCHAR(40) NOT NULL,
        action VARCHAR(60) NOT NULL,
        actor VARCHAR(60) DEFAULT 'System',
        order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
        token_no INTEGER,
        table_no INTEGER,
        summary TEXT NOT NULL,
        metadata TEXT DEFAULT '{}',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } else {
    await db.execRaw(`
      CREATE TABLE IF NOT EXISTS cafe_settings (
        id INTEGER PRIMARY KEY DEFAULT 1,
        cafe_name TEXT NOT NULL DEFAULT 'Garix Brew & Bite',
        tagline TEXT NOT NULL DEFAULT 'Scan · Pay · Pick Up at Counter',
        upi_id TEXT DEFAULT 'garixcafe@upi',
        ai_upsells_enabled INTEGER DEFAULT 1,
        service_mode TEXT DEFAULT 'hybrid',
        table_count INTEGER DEFAULT 8,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS menu_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Signature',
        description TEXT DEFAULT '',
        price REAL NOT NULL,
        cost_price REAL NOT NULL DEFAULT 0,
        prep_minutes INTEGER NOT NULL DEFAULT 4,
        is_veg INTEGER DEFAULT 1,
        active INTEGER DEFAULT 1,
        upsell_targets TEXT DEFAULT '[]',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token_no INTEGER,
        table_no INTEGER,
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

      CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        screen TEXT NOT NULL,
        action TEXT NOT NULL,
        actor TEXT DEFAULT 'System',
        order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
        token_no INTEGER,
        table_no INTEGER,
        summary TEXT NOT NULL,
        metadata TEXT DEFAULT '{}',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS stock_items (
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
      );

      CREATE TABLE IF NOT EXISTS stock_restocks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        stock_item_id INTEGER REFERENCES stock_items(id) ON DELETE SET NULL,
        item_name TEXT NOT NULL,
        qty_label TEXT DEFAULT '',
        total_cost REAL NOT NULL DEFAULT 0,
        supplier TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        restocked_at TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_date_token ON orders(order_date, token_no);
    `);
    for (const stmt of [
      'ALTER TABLE orders ADD COLUMN table_no INTEGER',
      "ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'online'",
      'ALTER TABLE orders ADD COLUMN online_paid_amount REAL NOT NULL DEFAULT 0',
      'ALTER TABLE orders ADD COLUMN cash_due_amount REAL NOT NULL DEFAULT 0',
      'ALTER TABLE orders ADD COLUMN cash_paid_amount REAL NOT NULL DEFAULT 0',
      "ALTER TABLE cafe_settings ADD COLUMN service_mode TEXT DEFAULT 'hybrid'",
      'ALTER TABLE cafe_settings ADD COLUMN table_count INTEGER DEFAULT 8',
      'ALTER TABLE menu_items ADD COLUMN cost_price REAL NOT NULL DEFAULT 0',
    ]) {
      try {
        await db.execRaw(stmt);
      } catch {
        // Column already exists
      }
    }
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

    const stockCountRes = await db.query('SELECT COUNT(*) AS count FROM stock_items');
    if (Number(stockCountRes.rows[0].count) === 0) {
      for (const s of SAMPLE_STOCK_ITEMS) {
        await db.query(
          `INSERT INTO stock_items (name, category, unit, par_level, status, current_qty, active)
           VALUES ($1, $2, $3, $4, $5, $6, true)`,
          [s.name, s.category, s.unit, s.par_level, s.status, s.current_qty]
        );
      }
      console.log('Seeded starter cafe stock checklist items');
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

module.exports = { ensureSchema, SAMPLE_MENU };

const { z } = require('zod');

let cachedClient = null;
let cachedKey = null;

async function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) return null;

  if (cachedClient && cachedKey === apiKey) {
    return cachedClient;
  }

  const { GoogleGenAI } = await import('@google/genai');
  cachedClient = new GoogleGenAI({ apiKey });
  cachedKey = apiKey;
  return cachedClient;
}

function getModelName() {
  return process.env.GEMINI_MODEL || 'gemini-3.8-flash';
}

const ExtractedMenuSchema = z.object({
  cafe_style_note: z.string().optional().default(''),
  items: z.array(
    z.object({
      name: z.string().min(1),
      category: z.string().default('Signature'),
      description: z.string().default(''),
      price: z.number().nonnegative(),
      prep_minutes: z.number().int().min(1).max(45).default(4),
      is_veg: z.boolean().default(true),
    })
  ),
});

const EXTRACTED_MENU_JSON_SCHEMA = {
  type: 'object',
  properties: {
    cafe_style_note: {
      type: 'string',
      description: 'One short summary of the menu style detected.',
    },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Dish or beverage name' },
          category: {
            type: 'string',
            description: 'Category like Coffee & Chai, Hot Plates, Snacks, Desserts, Beverages',
          },
          description: {
            type: 'string',
            description: 'Concise appetizing 6-12 word description',
          },
          price: { type: 'number', description: 'Numeric price in INR' },
          prep_minutes: {
            type: 'integer',
            description: 'Estimated counter preparation minutes (1-20)',
          },
          is_veg: { type: 'boolean', description: 'True if vegetarian' },
        },
        required: ['name', 'category', 'price', 'prep_minutes', 'is_veg'],
      },
    },
  },
  required: ['items'],
};

function parseMenuTextFallback(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items = [];
  let currentCategory = 'Signature';

  for (const line of lines) {
    // Detect category headings (no digits, short line)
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
        const isBeverage = /(coffee|chai|tea|latte|espresso|shake|juice|cooler|mojito|soda)/.test(lower);
        const isNonVeg = /(chicken|egg|mutton|fish|prawn|bacon|ham|keema)/.test(lower);
        items.push({
          name,
          category: isBeverage ? 'Coffee & Chai' : currentCategory,
          description: '',
          price,
          prep_minutes: isBeverage ? 3 : 5,
          is_veg: !isNonVeg,
        });
      }
    }
  }

  return items;
}

async function extractMenuFromMediaOrText({ imageBase64, mimeType, rawText }) {
  const ai = await getGeminiClient();

  if (!ai) {
    if (imageBase64) {
      return {
        engine: 'unconfigured',
        requiresApiKey: true,
        message:
          'Add GEMINI_API_KEY to backend/.env to scan menu photos with Gemini AI, or paste raw menu text to parse locally.',
        items: [],
      };
    }
    const parsed = parseMenuTextFallback(rawText);
    return {
      engine: 'deterministic-parser',
      requiresApiKey: false,
      cafe_style_note: 'Parsed from text without Gemini API key.',
      items: parsed,
    };
  }

  const prompt = [
    'You are digitizing a walk-up counter cafe menu for a fast mobile QR ordering app.',
    'Extract all sellable food and beverage items accurately.',
    'Keep item names clean, infer sensible concise categories (e.g., Coffee & Chai, Hot Plates, Snacks, Desserts, Beverages), write a short appetizing 6-12 word description if missing, estimate realistic prep_minutes (2-10), and convert price to a clean number.',
    rawText ? `\nAdditional menu text:\n${rawText}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const input = imageBase64
    ? [
        { type: 'text', text: prompt },
        { type: 'image', data: imageBase64, mime_type: mimeType || 'image/jpeg' },
      ]
    : prompt;

  const interaction = await ai.interactions.create({
    model: getModelName(),
    input,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: EXTRACTED_MENU_JSON_SCHEMA,
    },
  });

  const parsed = ExtractedMenuSchema.parse(JSON.parse(interaction.output_text));
  return {
    engine: getModelName(),
    requiresApiKey: false,
    cafe_style_note: parsed.cafe_style_note,
    items: parsed.items,
  };
}

const PairingsResponseSchema = z.object({
  pairings: z.array(
    z.object({
      source_item_id: z.number().int(),
      targets: z.array(
        z.object({
          item_id: z.number().int(),
          pitch: z.string().min(2).max(90),
        })
      ),
    })
  ),
});

const PAIRINGS_JSON_SCHEMA = {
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
              properties: {
                item_id: { type: 'integer' },
                pitch: {
                  type: 'string',
                  description: 'Short 5-9 word high-converting upsell line.',
                },
              },
              required: ['item_id', 'pitch'],
            },
          },
        },
        required: ['source_item_id', 'targets'],
      },
    },
  },
  required: ['pairings'],
};

function buildFallbackPairings(menuItems) {
  const active = menuItems.filter((m) => m.active);
  const drinks = active.filter((m) => /coffee|chai|tea|drink|beverage|brew/i.test(`${m.category} ${m.name}`));
  const bites = active.filter((m) => !/coffee|chai|tea|drink|beverage|brew/i.test(`${m.category} ${m.name}`));

  const pairings = [];
  for (const item of active) {
    const isDrink = /coffee|chai|tea|drink|beverage|brew/i.test(`${item.category} ${item.name}`);
    const pool = isDrink ? bites : drinks;
    const candidates = (pool.length ? pool : active.filter((x) => x.id !== item.id))
      .filter((x) => x.id !== item.id)
      .sort((a, b) => Number(a.price) - Number(b.price))
      .slice(0, 2);

    pairings.push({
      source_item_id: item.id,
      targets: candidates.map((c) => ({
        item_id: c.id,
        pitch: isDrink
          ? `Add ${c.name} for just ₹${Number(c.price).toFixed(0)}`
          : `Pair with ${c.name} (₹${Number(c.price).toFixed(0)})`,
      })),
    });
  }
  return pairings;
}

async function generateMenuUpsellPairings(menuItems, coOccurrenceSummary = []) {
  const active = menuItems.filter((m) => m.active);
  const validIds = new Set(active.map((m) => m.id));
  const ai = await getGeminiClient();

  if (!ai || active.length < 2) {
    return {
      engine: 'smart-heuristic',
      pairings: buildFallbackPairings(active),
    };
  }

  const compactMenu = active.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    price: Number(m.price),
  }));

  const prompt = [
    'You are optimizing cart upsells for a fast counter-pickup Indian cafe.',
    'For each menu item, recommend 1 to 2 complementary add-on items from the SAME menu list (never recommend the same item to itself, and only use valid item IDs from the list).',
    'Prioritize pairings that boost average order value naturally (drink + snack, main + coffee/dessert). Keep each pitch punchy (5-9 words).',
    `Menu items:\n${JSON.stringify(compactMenu)}`,
    coOccurrenceSummary.length
      ? `Observed popular co-orders:\n${JSON.stringify(coOccurrenceSummary)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const interaction = await ai.interactions.create({
    model: getModelName(),
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: PAIRINGS_JSON_SCHEMA,
    },
  });

  const parsed = PairingsResponseSchema.parse(JSON.parse(interaction.output_text));
  const sanitized = parsed.pairings
    .filter((p) => validIds.has(p.source_item_id))
    .map((p) => ({
      source_item_id: p.source_item_id,
      targets: p.targets
        .filter((t) => validIds.has(t.item_id) && t.item_id !== p.source_item_id)
        .slice(0, 2),
    }));

  return {
    engine: getModelName(),
    pairings: sanitized,
  };
}

const DigestNarrativeSchema = z.object({
  headline: z.string(),
  insights: z.array(z.string()).min(1).max(4),
  promo_idea: z.string(),
  whatsapp_summary: z.string(),
});

const DIGEST_JSON_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string', description: 'Short 6-10 word summary of the day' },
    insights: {
      type: 'array',
      items: { type: 'string' },
      description: '3 crisp actionable bullets grounded strictly in the provided metrics.',
    },
    promo_idea: {
      type: 'string',
      description: '1 specific combo or pricing action for tomorrow.',
    },
    whatsapp_summary: {
      type: 'string',
      description: 'Clean WhatsApp-formatted summary with bold *headers* and bullet points.',
    },
  },
  required: ['headline', 'insights', 'promo_idea', 'whatsapp_summary'],
};

function buildFallbackDigestNarrative({ cafeName, metrics }) {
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

async function generateDailyDigestNarrative({ cafeName, metrics }) {
  const ai = await getGeminiClient();
  if (!ai) {
    return buildFallbackDigestNarrative({ cafeName, metrics });
  }

  const prompt = [
    `You are the commercial growth advisor for "${cafeName}", a fast counter-pickup café.`,
    'Using ONLY the exact verified database metrics below (never invent numbers), generate a sharp daily owner digest and WhatsApp summary.',
    JSON.stringify(metrics, null, 2),
  ].join('\n\n');

  try {
    const interaction = await ai.interactions.create({
      model: getModelName(),
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: DIGEST_JSON_SCHEMA,
      },
    });
    const parsed = DigestNarrativeSchema.parse(JSON.parse(interaction.output_text));
    return {
      engine: getModelName(),
      ...parsed,
    };
  } catch (err) {
    console.error('Gemini digest error, using deterministic fallback:', err.message);
    return buildFallbackDigestNarrative({ cafeName, metrics });
  }
}

module.exports = {
  getGeminiClient,
  getModelName,
  extractMenuFromMediaOrText,
  generateMenuUpsellPairings,
  generateDailyDigestNarrative,
};

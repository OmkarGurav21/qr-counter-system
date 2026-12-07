const { z } = require('zod');

let cachedClient = null;
let cachedKey = null;

function cleanEnvKey(val) {
  const s = String(val || '').trim();
  if (!s || /^your[_-]/i.test(s) || /_here$/i.test(s) || /^xxx/i.test(s)) {
    return '';
  }
  return s;
}

function getOpenAICompatConfig() {
  const groqKey = cleanEnvKey(process.env.GROQ_API_KEY);
  if (groqKey) {
    return {
      provider: 'groq',
      baseUrl: (process.env.LLM_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
      apiKey: groqKey,
      model: process.env.LLM_MODEL || 'llama-3.3-70b-versatile',
    };
  }
  const openrouterKey = cleanEnvKey(process.env.OPENROUTER_API_KEY);
  if (openrouterKey) {
    return {
      provider: 'openrouter',
      baseUrl: (process.env.LLM_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, ''),
      apiKey: openrouterKey,
      model: process.env.LLM_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
    };
  }
  const customKey = cleanEnvKey(process.env.LLM_API_KEY);
  const ollamaUrl = cleanEnvKey(process.env.OLLAMA_BASE_URL);
  if (customKey || ollamaUrl) {
    return {
      provider: ollamaUrl ? 'ollama' : 'openai-compat',
      baseUrl: (process.env.LLM_BASE_URL || ollamaUrl || 'http://localhost:11434/v1').replace(/\/$/, ''),
      apiKey: customKey || 'ollama',
      model: process.env.LLM_MODEL || 'llama3.2',
    };
  }
  return null;
}

function getModelName() {
  const compat = getOpenAICompatConfig();
  if (compat) return compat.model;
  return process.env.GEMINI_MODEL || 'gemini-3.8-flash';
}

function getActiveAiInfo() {
  const compat = getOpenAICompatConfig();
  if (compat) {
    return { configured: true, provider: compat.provider, model: compat.model };
  }
  if (cleanEnvKey(process.env.GEMINI_API_KEY) || cleanEnvKey(process.env.GOOGLE_API_KEY)) {
    return {
      configured: true,
      provider: 'gemini',
      model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    };
  }
  return { configured: false, provider: 'fallback', model: 'smart-heuristic' };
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

async function callStructuredLLM({ systemPrompt = '', userPrompt = '', messages = [], schema, zodSchema }) {
  const compat = getOpenAICompatConfig();
  if (compat) {
    const chatMessages = [];
    if (systemPrompt) {
      chatMessages.push({
        role: 'system',
        content: `${systemPrompt}\nRespond ONLY with valid raw JSON matching this schema:\n${JSON.stringify(schema)}`,
      });
    }
    for (const m of messages) {
      chatMessages.push({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.text || m.content || ''),
      });
    }
    if (userPrompt) {
      chatMessages.push({ role: 'user', content: userPrompt });
    }

    const resp = await fetch(`${compat.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${compat.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: compat.model,
        messages: chatMessages,
        temperature: 0.45,
        response_format: { type: 'json_object' },
      }),
    });
    if (!resp.ok) {
      throw new Error(`${compat.provider} HTTP ${resp.status}: ${await resp.text()}`);
    }
    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content || '{}';
    const rawJson = extractJsonObject(content);
    const parsed = zodSchema ? zodSchema.parse(rawJson) : rawJson;
    return { engine: compat.model, provider: compat.provider, parsed };
  }

  const ai = await getGeminiClient();
  if (!ai) return null;

  const historyLines = messages.map((m) => `${m.role === 'assistant' ? 'Garix' : 'Customer'}: ${m.text || m.content}`);
  const combinedInput = [systemPrompt, ...historyLines, userPrompt].filter(Boolean).join('\n\n');

  const interaction = await ai.interactions.create({
    model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    input: combinedInput,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
  });
  const rawJson = JSON.parse(interaction.output_text);
  const parsed = zodSchema ? zodSchema.parse(rawJson) : rawJson;
  return { engine: process.env.GEMINI_MODEL || 'gemini-3.8-flash', provider: 'gemini', parsed };
}

async function getGeminiClient() {
  const apiKey = cleanEnvKey(process.env.GEMINI_API_KEY) || cleanEnvKey(process.env.GOOGLE_API_KEY);
  if (!apiKey) return null;

  if (cachedClient && cachedKey === apiKey) {
    return cachedClient;
  }

  const { GoogleGenAI } = await import('@google/genai');
  cachedClient = new GoogleGenAI({ apiKey });
  cachedKey = apiKey;
  return cachedClient;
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

  if (active.length < 2) {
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

  try {
    const llmRes = await callStructuredLLM({
      userPrompt: prompt,
      schema: PAIRINGS_JSON_SCHEMA,
      zodSchema: PairingsResponseSchema,
    });
    if (llmRes?.parsed) {
      const sanitized = llmRes.parsed.pairings
        .filter((p) => validIds.has(p.source_item_id))
        .map((p) => ({
          source_item_id: p.source_item_id,
          targets: p.targets
            .filter((t) => validIds.has(t.item_id) && t.item_id !== p.source_item_id)
            .slice(0, 2),
        }));
      return { engine: llmRes.engine, pairings: sanitized };
    }
  } catch (err) {
    console.error('LLM upsell pairing error, using fallback:', err.message);
  }

  return {
    engine: 'smart-heuristic',
    pairings: buildFallbackPairings(active),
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
  const prompt = [
    `You are the commercial growth advisor for "${cafeName}", a fast counter-pickup café.`,
    'Using ONLY the exact verified database metrics below (never invent numbers), generate a sharp daily owner digest and WhatsApp summary.',
    JSON.stringify(metrics, null, 2),
  ].join('\n\n');

  try {
    const llmRes = await callStructuredLLM({
      userPrompt: prompt,
      schema: DIGEST_JSON_SCHEMA,
      zodSchema: DigestNarrativeSchema,
    });
    if (llmRes?.parsed) {
      return {
        engine: llmRes.engine,
        ...llmRes.parsed,
      };
    }
  } catch (err) {
    console.error('LLM digest error, using deterministic fallback:', err.message);
  }
  return buildFallbackDigestNarrative({ cafeName, metrics });
}

const RecommendSchema = z.object({
  reply: z.string().min(1),
  follow_up_chips: z.array(z.string().min(1).max(60)).max(4).optional().default([]),
  recommendations: z
    .array(
      z.object({
        item_id: z.number().int(),
        reason: z.string().min(1),
        suggested_custom: z
          .object({
            primary: z.string().optional(),
            secondary: z.string().optional(),
          })
          .optional(),
      })
    )
    .max(4)
    .default([]),
});

const RECOMMEND_JSON_SCHEMA = {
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
};

function inferCustomPref(query, item) {
  const q = String(query || '').toLowerCase();
  const text = `${item?.name || ''} ${item?.category || ''}`.toLowerCase();
  const isBeverage = /\b(coffee|espresso|macchiato|cappuccino|latte|frappuccino|brew|chai|tea|chocolate)\b/.test(text);
  const isLemonade = /\blemonade\b/.test(text);
  const isSavory = /\b(panini|ciabatta|sandwich|toast)\b/.test(text);

  let primary;
  let secondary;

  if (/\b(dairy[- ]?free|vegan|lactose|oat)\b/i.test(q) && isBeverage && !isLemonade) {
    primary = 'Oat Milk';
  } else if (/\balmond\b/i.test(q) && isBeverage && !isLemonade) {
    primary = 'Almond Milk';
  }
  if (/\b(less sweet|no sugar|low sugar|unsweetened|sugar[- ]?free)\b/i.test(q)) {
    secondary = isLemonade ? 'Less Sweet' : isBeverage ? 'Less Sugar' : undefined;
  } else if (/\b(strong|extra shot|double|caffeine kick)\b/i.test(q) && isBeverage) {
    secondary = isBeverage && !isLemonade ? 'Extra Espresso Shot' : undefined;
  } else if (/\b(light ice|no ice|warm)\b/i.test(q)) {
    if (isLemonade || /\b(iced|cold)\b/.test(text)) secondary = /\bno ice\b/i.test(q) ? 'No Ice' : 'Light Ice';
  } else if (/\b(crisp|crispy|extra crisp|toasted)\b/i.test(q) && isSavory) {
    primary = 'Extra Crisp';
  }

  if (!primary && !secondary) return undefined;
  return { ...(primary ? { primary } : {}), ...(secondary ? { secondary } : {}) };
}

function buildFallbackMoodRecommendations(latestQuery, menuItems, mergedQuery = '', priorUserTurns = 0) {
  const latestLower = String(latestQuery || '').trim().toLowerCase();
  const isRejection = /^(no+|nah|nope|not really|never mind|nvm|neither|none)\b/i.test(latestLower)
    || /\b(not that|don't want|dont want|something else|other options)\b/i.test(latestLower);
  const q = String(mergedQuery || latestQuery || '').toLowerCase();
  const active = (menuItems || []).filter((m) => m.active !== false);
  const priceMatch = q.match(/(?:under|below|less than|<=?)\s*(?:rs\.?|₹)?\s*(\d+)/i);
  const maxPrice = priceMatch ? Number(priceMatch[1]) : null;
  const vegOnly = /\b(veg|vegetarian|eggless)\b/i.test(q);

  const qWithoutNegSweet = q.replace(/\b(less|low|no|not|without)\s+(sweet|sugar)\b/gi, '');
  const wantsWarm = /\b(warm|hot|sad|low|cozy|comfort|rain|tired|hug|soothing|chill|sick)\b/i.test(q);
  const wantsCold = /\b(cold|iced|ice|refresh|summer|cool|frappe|chilled)\b/i.test(q);
  const wantsSweet = /\b(sweet|chocolate|chocolatey|cocoa|cake|dessert|brownie|treat|sugar|indulgent)\b/i.test(qWithoutNegSweet);
  const wantsSavory = /\b(hungry|meal|lunch|dinner|snack|savory|spicy|sandwich|panini|savoury|bread)\b/i.test(q);
  const wantsCaffeine = /\b(coffee|espresso|caffeine|awake|focus|work|study|strong|boost)\b/i.test(q);
  const wantsQuick = /\b(quick|fast|hurry|rush|minutes)\b/i.test(q);
  const mentionsSpecificItem = active.some((m) =>
    m.name
      .toLowerCase()
      .split(/\s+/)
      .some((w) => w.length >= 4 && latestLower.includes(w))
  );

  // Clarify once at Turn 1 or on explicit rejection — never loop beyond Turn 2
  if (isRejection) {
    return {
      engine: 'smart-concierge',
      reply: 'No worries — want something chilled & refreshing, or a savory grilled bite instead?',
      follow_up_chips: ['Iced & refreshing', 'Warm savory bite', 'Sweet dessert'],
      recommendations: [],
    };
  }

  const hasClearTaste = wantsWarm || wantsCold || wantsSweet || wantsSavory || maxPrice !== null || mentionsSpecificItem;
  if (priorUserTurns === 0 && !hasClearTaste) {
    if (wantsCaffeine) {
      return {
        engine: 'smart-concierge',
        reply: 'Coffee sounds great — hot or iced?',
        follow_up_chips: ['Hot coffee', 'Iced coffee'],
        recommendations: [],
      };
    }
    return {
      engine: 'smart-concierge',
      reply: 'Are you feeling a warm drink, something iced, or a bite to eat?',
      follow_up_chips: ['Warm drink', 'Iced drink', 'Savory bite'],
      recommendations: [],
    };
  }

  let candidates = active.filter((item) => {
    if (maxPrice !== null && Number(item.price) > maxPrice) return false;
    if (vegOnly && !item.is_veg) return false;
    return true;
  });
  if (candidates.length === 0) candidates = active;

  const scored = candidates.map((item) => {
    const text = `${item.name} ${item.category} ${item.description || ''}`.toLowerCase();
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
    if (wantsSweet) {
      if (isDessert || /\b(caramel|chocolate|croissant|muffin)\b/.test(text)) score += 5;
    }
    if (wantsSavory) {
      if (isSavory) score += 6;
    }
    if (wantsCaffeine) {
      if (/\b(espresso|cold brew|latte|cappuccino|macchiato|frappuccino)\b/.test(text)) score += 5;
    }
    if (wantsQuick) {
      score += Math.max(0, 6 - Number(item.prep_minutes || 4));
    }

    for (const token of q.split(/[^a-z0-9]+/).filter((t) => t.length >= 3)) {
      if (text.includes(token)) score += 2;
    }

    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score || Number(a.item.price) - Number(b.item.price));
  const picks = scored.slice(0, 3).map(({ item }) => {
    let reason = `${item.category} pick · ready in ~${item.prep_minutes || 4} mins`;
    if (wantsWarm) reason = `Warm, comforting ${item.category.toLowerCase()} favorite`;
    else if (wantsCold) reason = `Chilled pick-me-up ready in ~${item.prep_minutes || 3} mins`;
    else if (wantsSweet) reason = `Rich treat to lift your mood`;
    else if (wantsSavory) reason = `Freshly toasted & satisfying counter bite`;
    const suggested_custom = inferCustomPref(mergedQuery || latestQuery, item);
    return { item_id: item.id, reason, ...(suggested_custom ? { suggested_custom } : {}) };
  });

  let reply = 'Here are a few picks tailored to what you asked for — let me know if you want to tweak milk, sweetness, or swap vibes.';
  if (wantsWarm && /\b(sad|low|tired|hug)\b/i.test(q)) {
    reply = 'Sending warmth your way — these cozy comfort picks from the counter should help.';
  } else if (wantsWarm) {
    reply = 'Warm, comforting pours and fresh bakes coming right up.';
  } else if (wantsCold) {
    reply = 'Cool, refreshing picks to recharge your day.';
  } else if (wantsSweet) {
    reply = 'Something sweet and indulgent to brighten your mood.';
  } else if (wantsSavory) {
    reply = 'Warm, hearty bites straight off the counter press.';
  }

  return {
    engine: 'smart-concierge',
    reply,
    follow_up_chips: ['Something lighter', 'Pair with a snack'],
    recommendations: picks,
  };
}

async function recommendMenuByMood({ query, menuItems, cartItemIds = [], history = [] }) {
  const activeItems = (menuItems || []).filter((m) => m.active !== false);
  if (activeItems.length === 0) {
    return { engine: 'smart-concierge', reply: 'Menu is loading.', recommendations: [] };
  }

  const compactMenu = activeItems.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    description: m.description || '',
    price: Number(m.price),
    prep_minutes: m.prep_minutes,
    is_veg: Boolean(m.is_veg),
  }));

  const cleanHistory = Array.isArray(history)
    ? history
        .slice(-8)
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && String(h.text || '').trim())
        .map((h) => ({ role: h.role, text: String(h.text).trim() }))
    : [];

  const priorUserTurns = cleanHistory.filter((h) => h.role === 'user').length;
  const latestTrimmed = String(query || '').trim();
  const isRejection = /^(no+|nah|nope|not really|never mind|nvm|neither|none)\b/i.test(latestTrimmed)
    || /\b(not that|don't want|dont want|something else|other options)\b/i.test(latestTrimmed);

  const systemPrompt = [
    'You are Garix, a warm, crisp AI Barista & Cafe Concierge for Garix Brew & Bite.',
    'Goal: Understand the customer quickly and get them to clickable menu recommendations within 2-4 total replies MAX.',
    'Menu catalog (ONLY reference items & exact prices from this list; NEVER invent items):',
    JSON.stringify(compactMenu),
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
    .join('\n');

  const mergedUserQuery = isRejection
    ? latestTrimmed
    : [
        ...cleanHistory.filter((h) => h.role === 'user').slice(-3).map((h) => h.text),
        latestTrimmed,
      ]
        .filter(Boolean)
        .join(' ');

  try {
    const llmRes = await callStructuredLLM({
      systemPrompt,
      messages: cleanHistory,
      userPrompt: latestTrimmed,
      schema: RECOMMEND_JSON_SCHEMA,
      zodSchema: RecommendSchema,
    });
    if (llmRes?.parsed) {
      const validIds = new Set(activeItems.map((m) => m.id));
      let filtered = (llmRes.parsed.recommendations || [])
        .filter((r) => validIds.has(r.item_id))
        .slice(0, 3);
      let chips = Array.isArray(llmRes.parsed.follow_up_chips)
        ? llmRes.parsed.follow_up_chips.map((c) => String(c).trim()).filter(Boolean).slice(0, 3)
        : [];
      if (priorUserTurns >= 1 && !isRejection && filtered.length === 0) {
        const fb = buildFallbackMoodRecommendations(latestTrimmed, activeItems, mergedUserQuery, priorUserTurns);
        filtered = (fb.recommendations || []).slice(0, 2);
        chips = (fb.follow_up_chips || []).slice(0, 2);
      }
      return {
        engine: llmRes.engine,
        provider: llmRes.provider,
        reply: llmRes.parsed.reply,
        follow_up_chips: chips,
        recommendations: filtered,
      };
    }
  } catch (err) {
    console.error('LLM chat error, using context-aware fallback:', err.message);
  }

  return buildFallbackMoodRecommendations(latestTrimmed, activeItems, mergedUserQuery, priorUserTurns);
}

const AutoWriteSchema = z.object({
  description: z.string().min(1),
  prep_minutes: z.number().int().min(1).max(45),
  is_veg: z.boolean(),
});

const AUTO_WRITE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    description: { type: 'string' },
    prep_minutes: { type: 'integer' },
    is_veg: { type: 'boolean' },
  },
  required: ['description', 'prep_minutes', 'is_veg'],
};

async function autoWriteMenuItem({ name, category = 'Signature', price }) {
  const cleanName = String(name || '').trim();
  const cleanCat = String(category || 'Signature').trim();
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
    const llmRes = await callStructuredLLM({
      userPrompt: `Write an editorial, appetizing 1-sentence cafe menu description (10-16 words), realistic prep_minutes (2-10), and is_veg boolean for: "${cleanName}" in category "${cleanCat}"${price ? ` priced at ₹${price}` : ''}. Keep tone warm and modern.`,
      schema: AUTO_WRITE_JSON_SCHEMA,
      zodSchema: AutoWriteSchema,
    });
    if (llmRes?.parsed) return { engine: llmRes.engine, ...llmRes.parsed };
  } catch (err) {
    console.error('LLM auto-write error, using fallback:', err.message);
  }
  return fallback;
}

const ComboSchema = z.object({
  combos: z
    .array(
      z.object({
        combo_name: z.string().min(1),
        anchor_item_id: z.number().int(),
        slow_item_id: z.number().int(),
        suggested_price: z.number().positive(),
        pitch: z.string().min(1),
      })
    )
    .min(1)
    .max(3),
});

const COMBO_JSON_SCHEMA = {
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
};

async function generateSlowMoverCombos({ menuItems, salesCountById = {} }) {
  const active = (menuItems || []).filter((m) => m.active !== false);
  if (active.length < 2) return { engine: 'smart-heuristic', combos: [] };

  const sortedBySales = [...active].sort(
    (a, b) => (salesCountById[b.id] || 0) - (salesCountById[a.id] || 0)
  );
  const topAnchors = sortedBySales.slice(0, Math.min(4, active.length));
  const slowMovers = [...sortedBySales].reverse().slice(0, Math.min(5, active.length));

  const buildFallbackCombos = () => {
    const combos = [];
    for (let i = 0; i < Math.min(3, slowMovers.length); i++) {
      const slow = slowMovers[i];
      const anchor =
        topAnchors.find((a) => a.id !== slow.id && a.category !== slow.category) ||
        topAnchors.find((a) => a.id !== slow.id);
      if (!anchor) continue;
      const sum = Number(anchor.price) + Number(slow.price);
      const bundlePrice = Math.max(99, Math.round((sum * 0.9) / 5) * 5);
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

  const compact = active.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    price: Number(m.price),
    units_sold_7d: salesCountById[m.id] || 0,
  }));

  try {
    const llmRes = await callStructuredLLM({
      userPrompt: `You are optimizing cafe profit margins. Given recent 7-day unit sales, propose 2-3 high-margin combos pairing a high-volume bestseller (anchor_item_id) with a low-selling item (slow_item_id) at ~10% bundle discount:\n${JSON.stringify(compact)}`,
      schema: COMBO_JSON_SCHEMA,
      zodSchema: ComboSchema,
    });
    if (llmRes?.parsed) {
      const validIds = new Set(active.map((m) => m.id));
      const filtered = llmRes.parsed.combos.filter(
        (c) => validIds.has(c.anchor_item_id) && validIds.has(c.slow_item_id) && c.anchor_item_id !== c.slow_item_id
      );
      if (filtered.length > 0) return { engine: llmRes.engine, combos: filtered };
    }
  } catch (err) {
    console.error('LLM combo suggester error, using fallback:', err.message);
  }
  return buildFallbackCombos();
}

const upsellBagCache = new Map();
const UPSELL_CACHE_TTL_MS = 5 * 60 * 1000;

function clearUpsellCache() {
  upsellBagCache.clear();
}

const DynamicUpsellSchema = z.object({
  suggestions: z
    .array(
      z.object({
        item_id: z.number().int(),
        pitch: z.string().min(1),
      })
    )
    .max(2),
});

const DYNAMIC_UPSELL_JSON_SCHEMA = {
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
};

async function generateDynamicCartUpsells({ cartItems = [], activeMenu = [] }) {
  if (!cartItems.length || !activeMenu.length) return { engine: 'none', suggestions: [] };

  const inCart = new Set(cartItems.map((c) => c.id));
  const available = activeMenu.filter((m) => m.active !== false && !inCart.has(m.id));
  if (available.length === 0) return { engine: 'none', suggestions: [] };

  const cacheKey = [...inCart].sort((a, b) => a - b).join(',');
  const cached = upsellBagCache.get(cacheKey);
  if (cached && Date.now() - cached.at < UPSELL_CACHE_TTL_MS) {
    return cached.payload;
  }

  const byId = new Map(activeMenu.map((m) => [m.id, m]));

  // Live AI bag-aware pairing when an AI provider key is configured
  try {
    const compactBag = cartItems.map((c) => ({ id: c.id, name: c.name, category: c.category, price: Number(c.price) }));
    const compactCandidates = available.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      price: Number(m.price),
    }));

    const llmRes = await callStructuredLLM({
      systemPrompt:
        'You are Garix AI increasing cafe counter average order value organically. Look at what is ALREADY in the customer bag and suggest exactly 2 complementary items NOT in the bag (e.g., if they have drinks, suggest flaky pastry/savory/dessert; if they have food, suggest signature coffee/iced drink). Write a specific 5-10 word pitch referencing their bag.',
      userPrompt: `Current bag:\n${JSON.stringify(compactBag)}\n\nAvailable menu options:\n${JSON.stringify(compactCandidates)}`,
      schema: DYNAMIC_UPSELL_JSON_SCHEMA,
      zodSchema: DynamicUpsellSchema,
    });

    if (llmRes?.parsed?.suggestions?.length) {
      const picks = llmRes.parsed.suggestions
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
        const payload = { engine: llmRes.engine, suggestions: picks };
        upsellBagCache.set(cacheKey, { at: Date.now(), payload });
        return payload;
      }
    }
  } catch (err) {
    console.error('Dynamic bag upsell AI error, falling back:', err.message);
  }

  // Fallback: stored upsell_targets or cross-category balancing
  const fallbackMap = new Map();
  for (const source of cartItems) {
    const targets = Array.isArray(source.upsell_targets)
      ? source.upsell_targets
      : (() => {
          try {
            return JSON.parse(source.upsell_targets || '[]');
          } catch {
            return [];
          }
        })();
    for (const t of targets) {
      if (inCart.has(t.item_id) || fallbackMap.has(t.item_id)) continue;
      const target = byId.get(t.item_id);
      if (!target) continue;
      fallbackMap.set(target.id, {
        id: target.id,
        name: target.name,
        category: target.category,
        price: Number(target.price),
        prep_minutes: Number(target.prep_minutes || 3),
        is_veg: Boolean(target.is_veg),
        pitch: t.pitch || `Pairs naturally with ${source.name}`,
      });
    }
  }
  if (fallbackMap.size < 2) {
    const bagCategories = new Set(cartItems.map((c) => c.category));
    const crossCat = available.filter((m) => !bagCategories.has(m.category));
    for (const m of [...crossCat, ...available]) {
      if (fallbackMap.size >= 2) break;
      if (fallbackMap.has(m.id)) continue;
      fallbackMap.set(m.id, {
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
  const payload = { engine: 'smart-pairing', suggestions: Array.from(fallbackMap.values()).slice(0, 2) };
  upsellBagCache.set(cacheKey, { at: Date.now(), payload });
  return payload;
}

module.exports = {
  getGeminiClient,
  getModelName,
  getActiveAiInfo,
  extractMenuFromMediaOrText,
  generateMenuUpsellPairings,
  generateDailyDigestNarrative,
  recommendMenuByMood,
  autoWriteMenuItem,
  generateSlowMoverCombos,
  generateDynamicCartUpsells,
  clearUpsellCache,
};

import type { CategoryGroup, MenuItem } from '../types/menu';

const CATEGORY_METADATA: Array<{
  match: RegExp;
  order: number;
  tagline: string;
  accentTint: string;
}> = [
  {
    match: /hot coffee|espresso|signature/i,
    order: 1,
    tagline: 'Signature espresso shots poured over velvety steamed milk & caramel drizzle.',
    accentTint: '#F4E9DC',
  },
  {
    match: /cold brew|frappuccino|cold|iced/i,
    order: 2,
    tagline: '20-hour slow-steeped cold brews, iced macchiatos & blended frappuccinos.',
    accentTint: '#F4E9DC',
  },
  {
    match: /sandwich|panini|ciabatta|toast/i,
    order: 3,
    tagline: 'Pressed sourdough paninis, toasted ciabattas & warm artisan café melts.',
    accentTint: '#EFECE3',
  },
  {
    match: /croissant|bakery|muffin|pastry/i,
    order: 4,
    tagline: 'Flaky French laminated pastries, chocolate croissants & warm morning bakes.',
    accentTint: '#F5E6D8',
  },
  {
    match: /cake|dessert|brownie|cheesecake/i,
    order: 5,
    tagline: 'Baked New York cheesecake, Belgian truffle cake & warm dark fudge bakes.',
    accentTint: '#F4E9DC',
  },
  {
    match: /coffee|chai|tea/i,
    order: 6,
    tagline: 'Slow-brewed South Indian filter decoctions & spiced masala infusions.',
    accentTint: '#F4E9DC',
  },
  {
    match: /plate|dosa|idli|vada/i,
    order: 7,
    tagline: 'Crisp griddled classics & steamed savories served piping hot at the counter.',
    accentTint: '#EFECE3',
  },
];

export function slugifyCategory(name: string): string {
  return String(name || 'signature')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'signature';
}

function getCategoryMeta(categoryName: string) {
  const matched = CATEGORY_METADATA.find((entry) => entry.match.test(categoryName));
  return (
    matched || {
      order: 50,
      tagline: 'Prepared fresh to order right behind the counter bar.',
      accentTint: '#F4E9DC',
    }
  );
}

/**
 * Dynamically organizes any number of menu categories (3, 8, 15+)
 * from backend data without hardcoding category JSX blocks.
 */
export function buildCategoryGroups(items: MenuItem[]): CategoryGroup[] {
  const map = new Map<string, MenuItem[]>();

  for (const item of items) {
    const cat = (item.category || 'Signature').trim();
    const list = map.get(cat) || [];
    list.push(item);
    map.set(cat, list);
  }

  const entries = Array.from(map.entries()).sort(([catA], [catB]) => {
    const metaA = getCategoryMeta(catA);
    const metaB = getCategoryMeta(catB);
    if (metaA.order !== metaB.order) return metaA.order - metaB.order;
    return catA.localeCompare(catB);
  });

  return entries.map(([name, groupItems], idx) => {
    const meta = getCategoryMeta(name);
    const spotlightItem =
      groupItems.find((i) =>
        /caramel macchiato|java chip|peri peri|butter croissant|cheesecake|truffle/i.test(i.name)
      ) || groupItems[0];

    return {
      id: `cat-${slugifyCategory(name)}`,
      slug: slugifyCategory(name),
      indexLabel: String(idx + 1).padStart(2, '0'),
      name,
      tagline: meta.tagline,
      accentTint: meta.accentTint,
      spotlightItem,
      items: groupItems,
    };
  });
}

export function isSignatureItem(item: MenuItem): boolean {
  return /caramel macchiato|java chip|cold brew lemonade|peri peri paneer|butter croissant|baked cheesecake|truffle cake/i.test(
    item.name
  );
}

/**
 * Returns up to `maxCount` featured items for the main /menu preview:
 * keeps lists with <= maxCount items as-is, and for larger categories (e.g. 10-15 items)
 * prioritizes signature and higher-priced items.
 */
export function getFeaturedCategoryItems(items: MenuItem[], maxCount = 4): MenuItem[] {
  if (items.length <= maxCount) return items;
  return [...items]
    .sort((a, b) => {
      const sigDiff = Number(isSignatureItem(b)) - Number(isSignatureItem(a));
      if (sigDiff !== 0) return sigDiff;
      return Number(b.price) - Number(a.price);
    })
    .slice(0, maxCount);
}

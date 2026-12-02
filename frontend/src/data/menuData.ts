import type { CategoryGroup, MenuItem } from '../types/menu';

const CATEGORY_METADATA: Array<{
  match: RegExp;
  order: number;
  tagline: string;
  accentTint: string;
}> = [
  {
    match: /signature|espresso|specialty/i,
    order: 1,
    tagline: 'House-roasted single-estate pours with velvety crema and crisp aromatics.',
    accentTint: '#EFE2D5',
  },
  {
    match: /coffee|chai|tea|hot/i,
    order: 2,
    tagline: 'Slow-brewed South Indian filter decoctions & spiced masala infusions.',
    accentTint: '#F4E6D8',
  },
  {
    match: /cold|iced|brew|cooler|juice/i,
    order: 3,
    tagline: '18-hour cold extractions and chilled craft refreshers over clear ice.',
    accentTint: '#E9DFD4',
  },
  {
    match: /plate|dosa|idli|vada|hot/i,
    order: 4,
    tagline: 'Crisp griddled classics & steamed savories served piping hot at the counter.',
    accentTint: '#F2E5D5',
  },
  {
    match: /snack|sandwich|toast|bun|bakery/i,
    order: 5,
    tagline: 'Warm oven-toasted bites, Irani bun maska & flaky cafe pairings.',
    accentTint: '#EFE3D7',
  },
  {
    match: /dessert|sweet|cake|brownie|pastry/i,
    order: 6,
    tagline: 'Rich dark-cocoa bakes & small-batch sweets crafted daily.',
    accentTint: '#EAE0D6',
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
      accentTint: '#EFE2D5',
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
      groupItems.find((i) => /filter|vietnamese|dosa|masala|brownie|bun/i.test(i.name)) ||
      groupItems[0];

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
  return /vietnamese|filter coffee|masala dosa|bun maska|walnut brownie/i.test(item.name);
}

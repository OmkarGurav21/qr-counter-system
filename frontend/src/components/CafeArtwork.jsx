import {
  Coffee,
  CupSoda,
  Utensils,
  Croissant,
  CakeSlice,
  LayoutGrid,
} from 'lucide-react';

/**
 * Returns crisp, uniform-stroke Lucide icon component matching menu categories.
 */
export function getCategoryIcon(category = '') {
  const c = category.toLowerCase();
  if (c === 'all') return LayoutGrid;
  if (c.includes('cold') || c.includes('iced') || c.includes('shake') || c.includes('juice')) {
    return CupSoda;
  }
  if (c.includes('coffee') || c.includes('chai') || c.includes('tea') || c.includes('brew')) {
    return Coffee;
  }
  if (c.includes('dessert') || c.includes('cake') || c.includes('sweet') || c.includes('brownie')) {
    return CakeSlice;
  }
  if (c.includes('snack') || c.includes('bakery') || c.includes('bun') || c.includes('toast')) {
    return Croissant;
  }
  return Utensils;
}

/**
 * Maps each café item to its high-resolution editorial stock photograph.
 * Checks specific dish names first (using word boundaries for tea/chai) before category fallback.
 */
export function getItemPhotoUrl(item) {
  if (item?.image_url) return item.image_url;
  const name = (item?.name || '').toLowerCase();
  const cat = (item?.category || '').toLowerCase();

  // Food & pastry items checked before beverage fallbacks so substrings like "s-tea-med" never collide
  if (name.includes('dosa')) return '/images/masala-dosa.jpg';
  if (name.includes('idli')) return '/images/steamed-idli.jpg';
  if (name.includes('vada')) return '/images/medu-vada.jpg';
  if (name.includes('bun') || name.includes('maska')) return '/images/bun-maska.jpg';
  if (name.includes('toast') || name.includes('cheese') || name.includes('corn')) {
    return '/images/cheese-toast.jpg';
  }
  if (name.includes('brownie') || name.includes('chocolate') || name.includes('cake')) {
    return '/images/brownie.jpg';
  }

  // Specific beverages checked by item name before generic category checks
  if (name.includes('vietnamese') || name.includes('cold brew') || name.includes('iced')) {
    return '/images/cold-brew.jpg';
  }
  if (name.includes('filter') || name.includes('espresso')) {
    return '/images/filter-coffee.jpg';
  }
  if (/\bchai\b|\btea\b/.test(name)) {
    return '/images/masala-chai.jpg';
  }
  if (name.includes('latte') || name.includes('cappuccino') || name.includes('coffee')) {
    return '/images/hero-latte.jpg';
  }

  // Fallback by category if custom item added
  if (cat.includes('dessert')) return '/images/brownie.jpg';
  if (cat.includes('snack')) return '/images/bun-maska.jpg';
  if (cat.includes('plate')) return '/images/masala-dosa.jpg';
  return '/images/hero-latte.jpg';
}

/**
 * Renders crisp stock dish photography with eager decoding and clean fallback.
 */
export function CafeItemPhoto({ item, className = '' }) {
  const src = getItemPhotoUrl(item);
  return (
    <img
      src={src}
      alt={item?.name || 'Counter item'}
      className={`object-cover w-full h-full ${className}`}
      decoding="async"
      onError={(e) => {
        if (e.currentTarget.src !== `${window.location.origin}/images/hero-latte.jpg`) {
          e.currentTarget.src = '/images/hero-latte.jpg';
        }
      }}
    />
  );
}

/**
 * Detects logical customization presets for an item based on its name/category.
 */
export function getItemCustomOptions(item) {
  const n = `${item?.name || ''} ${item?.category || ''}`.toLowerCase();
  if (
    n.includes('coffee') ||
    n.includes('chai') ||
    n.includes('espresso') ||
    n.includes('brew') ||
    n.includes('latte') ||
    /\btea\b/.test(n)
  ) {
    return {
      primaryLabel: 'Sweetness',
      primaryChoices: ['Regular', 'Less Sugar', 'Sugar-Free'],
      secondaryLabel: 'Brew & Milk',
      secondaryChoices: n.includes('iced') || n.includes('cold')
        ? ['Classic Brew', 'Light Ice', 'Extra Bold']
        : ['Classic Milk', 'Strong Decoction', 'Black / No Milk'],
    };
  }
  if (n.includes('dosa') || n.includes('idli') || n.includes('vada') || n.includes('toast')) {
    return {
      primaryLabel: 'Spice & Seasoning',
      primaryChoices: ['Medium Spice', 'Mild', 'Extra Spicy'],
      secondaryLabel: 'Sides & Prep',
      secondaryChoices: ['Standard', 'Extra Crispy', 'Extra Chutney'],
    };
  }
  return {
    primaryLabel: 'Preparation',
    primaryChoices: ['Standard', 'Served Warm', 'Less Sweet'],
    secondaryLabel: 'Packing',
    secondaryChoices: ['Counter Tray', 'Takeaway Box'],
  };
}

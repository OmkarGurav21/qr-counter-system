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
 * Prefers a custom `item.image_url` when set in Admin.
 */
export function getItemPhotoUrl(item) {
  if (item?.image_url) return item.image_url;
  const key = `${item?.name || ''} ${item?.category || ''}`.toLowerCase();

  if (key.includes('vietnamese') || key.includes('cold') || key.includes('iced')) {
    return '/images/cold-brew.jpg';
  }
  if (key.includes('filter') || key.includes('espresso')) {
    return '/images/filter-coffee.jpg';
  }
  if (key.includes('latte') || key.includes('cappuccino') || key.includes('coffee')) {
    return '/images/hero-latte.jpg';
  }
  if (key.includes('chai') || key.includes('tea')) {
    return '/images/masala-chai.jpg';
  }
  if (key.includes('dosa')) {
    return '/images/masala-dosa.jpg';
  }
  if (key.includes('idli')) {
    return '/images/steamed-idli.jpg';
  }
  if (key.includes('vada')) {
    return '/images/medu-vada.jpg';
  }
  if (key.includes('bun') || key.includes('maska')) {
    return '/images/bun-maska.jpg';
  }
  if (key.includes('toast') || key.includes('cheese') || key.includes('corn')) {
    return '/images/cheese-toast.jpg';
  }
  if (key.includes('brownie') || key.includes('chocolate') || key.includes('dessert')) {
    return '/images/brownie.jpg';
  }
  return '/images/hero-latte.jpg';
}

/**
 * Renders crisp stock dish photography with smooth fallback.
 */
export function CafeItemPhoto({ item, className = '' }) {
  const src = getItemPhotoUrl(item);
  return (
    <img
      src={src}
      alt={item?.name || 'Counter item'}
      className={`object-cover w-full h-full ${className}`}
      loading="lazy"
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
    n.includes('tea')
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

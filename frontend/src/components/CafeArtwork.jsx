import { useId } from 'react';
import {
  Coffee,
  CupSoda,
  Utensils,
  Croissant,
  CakeSlice,
  LayoutGrid,
  Sparkles,
} from 'lucide-react';

/**
 * Returns crisp, uniform-stroke Lucide icon component matching menu categories.
 */
export function getCategoryIcon(category = '') {
  const c = category.toLowerCase();
  if (c === 'all') return LayoutGrid;
  if (c.includes('cold') || c.includes('iced') || c.includes('frappuccino') || c.includes('shake') || c.includes('juice')) {
    return CupSoda;
  }
  if (c.includes('coffee') || c.includes('espresso') || c.includes('chai') || c.includes('tea') || c.includes('brew')) {
    return Coffee;
  }
  if (c.includes('dessert') || c.includes('cake') || c.includes('sweet') || c.includes('brownie') || c.includes('cheesecake')) {
    return CakeSlice;
  }
  if (c.includes('croissant') || c.includes('bakery') || c.includes('muffin') || c.includes('pastry') || c.includes('snack')) {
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

  // Bakery, Savory & Dessert items checked specifically first
  if (name.includes('cheesecake')) return '/images/ny-cheesecake.jpg';
  if (name.includes('truffle cake') || name.includes('chocolate cake')) {
    return '/images/chocolate-truffle-cake.jpg';
  }
  if (name.includes('brownie') || name.includes('fudge')) return '/images/brownie.jpg';
  if (name.includes('pain au chocolat') || name.includes('chocolate croissant')) {
    return '/images/pain-au-chocolat.jpg';
  }
  if (name.includes('croissant')) return '/images/butter-croissant.jpg';
  if (name.includes('muffin')) return '/images/blueberry-muffin.jpg';
  if (name.includes('panini') || name.includes('paneer')) return '/images/peri-peri-panini.jpg';
  if (name.includes('ciabatta') || name.includes('chicken')) return '/images/chicken-ciabatta.jpg';
  if (name.includes('toast') || name.includes('garlic') || name.includes('cheese') || name.includes('corn')) {
    return '/images/cheese-toast.jpg';
  }
  if (name.includes('dosa')) return '/images/masala-dosa.jpg';
  if (name.includes('idli')) return '/images/steamed-idli.jpg';
  if (name.includes('vada')) return '/images/medu-vada.jpg';
  if (name.includes('bun') || name.includes('maska')) return '/images/bun-maska.jpg';

  // Specific Beverages checked accurately
  if (name.includes('java chip') || name.includes('frappuccino')) {
    return '/images/java-chip-frappuccino.jpg';
  }
  if (name.includes('lemonade')) return '/images/cold-brew-lemonade.jpg';
  if (name.includes('iced') && name.includes('macchiato')) {
    return '/images/iced-caramel-macchiato.jpg';
  }
  if (name.includes('macchiato')) return '/images/caramel-macchiato.jpg';
  if (name.includes('hot chocolate') || name.includes('mocha')) {
    return '/images/hot-chocolate.jpg';
  }
  if (name.includes('cappuccino')) return '/images/cappuccino.jpg';
  if (name.includes('cold brew') || name.includes('iced')) return '/images/cold-brew.jpg';
  if (name.includes('filter')) return '/images/filter-coffee.jpg';
  if (/\bchai\b|\btea\b/.test(name)) return '/images/masala-chai.jpg';
  if (name.includes('latte') || name.includes('espresso') || name.includes('coffee')) {
    return '/images/hero-latte.jpg';
  }

  // Fallback by category
  if (cat.includes('dessert') || cat.includes('cake')) return '/images/chocolate-truffle-cake.jpg';
  if (cat.includes('croissant') || cat.includes('bakery')) return '/images/butter-croissant.jpg';
  if (cat.includes('sandwich') || cat.includes('panini') || cat.includes('snack')) {
    return '/images/peri-peri-panini.jpg';
  }
  if (cat.includes('cold') || cat.includes('frappuccino')) return '/images/iced-caramel-macchiato.jpg';
  return '/images/hero-latte.jpg';
}

/**
 * Renders crisp stock dish photography with eager decoding and clean fallback.
 */
export function CafeItemPhoto({ item, className = '', priority = false }) {
  const src = getItemPhotoUrl(item);
  return (
    <img
      src={src}
      alt={item?.name || 'Counter item'}
      className={`object-cover w-full h-full ${className}`}
      loading={priority ? 'eager' : 'lazy'}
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
  if (n.includes('lemonade')) {
    return {
      primaryLabel: 'Sweetness',
      primaryChoices: ['Regular', 'Less Sweet', 'Extra Citrus'],
      secondaryLabel: 'Ice Level',
      secondaryChoices: ['Regular Ice', 'Light Ice', 'No Ice'],
    };
  }
  if (
    n.includes('coffee') ||
    n.includes('espresso') ||
    n.includes('macchiato') ||
    n.includes('cappuccino') ||
    n.includes('latte') ||
    n.includes('frappuccino') ||
    n.includes('brew') ||
    n.includes('chocolate') && n.includes('hot') ||
    n.includes('chai') ||
    /\btea\b/.test(n)
  ) {
    return {
      primaryLabel: 'Milk Choice',
      primaryChoices: ['Whole Milk', 'Oat Milk', 'Almond Milk'],
      secondaryLabel: 'Brew & Sweetness',
      secondaryChoices: n.includes('iced') || n.includes('cold') || n.includes('frappuccino')
        ? ['Classic Blend', 'Light Ice', 'Extra Espresso Shot']
        : ['Regular Roast', 'Extra Shot', 'Less Sugar'],
    };
  }
  if (n.includes('panini') || n.includes('ciabatta') || n.includes('sandwich') || n.includes('toast')) {
    return {
      primaryLabel: 'Toasting & Heat',
      primaryChoices: ['Golden Pressed', 'Extra Crisp', 'Mild'],
      secondaryLabel: 'Dip & Sides',
      secondaryChoices: ['Standard', 'Extra Chipotle', 'Cut in Half'],
    };
  }
  return {
    primaryLabel: 'Serving Style',
    primaryChoices: ['Warmed Fresh', 'Room Temp', 'Extra Drizzle'],
    secondaryLabel: 'Packing',
    secondaryChoices: ['Ceramic Plate', 'Takeaway Box'],
  };
}

/**
 * Photorealistic depth-shaded 3D roasted Arabica coffee bean accent
 * modeled after Nomad Bread & Coffee's floating depth hero.
 */
export function FloatingBean3D({ className = '', rotation = -24, blur = false }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 64 80"
      className={`select-none pointer-events-none ${blur ? 'blur-[0.7px] opacity-80' : 'opacity-95'} ${className}`}
      style={{
        transform: `rotate(${rotation}deg)`,
        filter: blur
          ? 'blur(0.7px) drop-shadow(0 8px 10px rgba(44,26,17,0.22))'
          : 'drop-shadow(0 12px 16px rgba(44,26,17,0.32))',
      }}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`fb_${uid}`} cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#AD6A3B" />
          <stop offset="48%" stopColor="#653618" />
          <stop offset="88%" stopColor="#351908" />
          <stop offset="100%" stopColor="#230F04" />
        </radialGradient>
      </defs>
      <ellipse cx="32" cy="40" rx="23" ry="33" fill={`url(#fb_${uid})`} />
      {/* Natural center crease */}
      <path
        d="M30 9 C38 26 24 52 33 71"
        stroke="#1C0B03"
        strokeWidth="4.2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M31.5 10 C39.5 26 25.5 52 34.5 70"
        stroke="#8C532B"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.5"
      />
      {/* Specular warm morning rim */}
      <ellipse
        cx="21"
        cy="26"
        rx="4.5"
        ry="12"
        transform="rotate(-14 21 26)"
        fill="rgba(255,236,214,0.22)"
      />
    </svg>
  );
}

/**
 * Hand-drawn warm caramel underline brushstroke (Nomad style editorial underline).
 */
export function CaramelBrushUnderline({ className = '' }) {
  return (
    <svg
      viewBox="0 0 180 14"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M3 10.5 C48 4.2 122 3.8 177 8.5"
        stroke="#C57B4B"
        strokeWidth="4.2"
        strokeLinecap="round"
        opacity="0.88"
      />
    </svg>
  );
}

/**
 * Minimal monoline cat-drinking-coffee emblem.
 */
export function CatCoffeeLogo({ className = 'w-10 h-10', strokeWidth = 3.6 }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Cat silhouette: left body, pointed ears, right cheek */}
      <path
        d="M24 80 L27.5 23.5 C27.8 21.8 29.6 21.2 30.8 22.4 L37.5 28.5 C43.5 27.2 49.5 27.1 55 28 L61.8 19.8 C63 18.4 65.2 19 65.6 20.8 L67.8 34.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Happy closed eyes */}
      <path
        d="M35.5 41.5 Q39.5 37.5 43.5 41.2"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M54.5 39.8 Q58.5 35.8 62.5 39.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      {/* Nose */}
      <path
        d="M47 44.2 L52 44.2 L49.5 47.4 Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={Math.max(1.5, strokeWidth * 0.45)}
        strokeLinejoin="round"
      />
      {/* Left & right whiskers */}
      <path
        d="M31 47.2 L18.5 50.2 M31 52.5 L19.5 56.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M64.5 44.2 L74.5 44.8 M64.5 49 L75.5 50.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      {/* Cheek smile & straw */}
      <path
        d="M44.5 47.5 Q50.5 53 45.5 60.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M48 54 L69.5 54 L66.2 68.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Cat paw holding the cup */}
      <path
        d="M35 61.5 C46 63.5 56.5 65.5 56.5 70 C56.5 74.5 46 74.5 35.5 73.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Iced coffee cup */}
      <ellipse
        cx="68.5"
        cy="66.5"
        rx="11"
        ry="4.2"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M57.6 67.5 L57 79.5 C56.8 84.8 61.5 88.2 67.2 88.2 C72.5 88.2 76.2 84.5 77.2 79.2 L79.4 67.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Ice / pearls inside cup */}
      <circle
        cx="62.5"
        cy="75.5"
        r="2.6"
        stroke="currentColor"
        strokeWidth={Math.max(2, strokeWidth * 0.72)}
      />
      <circle cx="71.2" cy="74.8" r="2.5" fill="currentColor" />
      <circle
        cx="68"
        cy="82"
        r="2.4"
        stroke="currentColor"
        strokeWidth={Math.max(2, strokeWidth * 0.72)}
      />
    </svg>
  );
}

/**
 * Branded Garix AI icon: cat-drinking-coffee emblem with a crisp copper sparkle accent.
 */
export function GarixAiMark({
  className = 'w-6 h-6',
  sparkleClassName = 'w-2.5 h-2.5',
  strokeWidth = 4,
}) {
  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      <CatCoffeeLogo className="w-full h-full" strokeWidth={strokeWidth} />
      <Sparkles
        className={`absolute -top-0.5 -right-1 text-[#9E532E] fill-[#9E532E] ${sparkleClassName}`}
        aria-hidden="true"
      />
    </span>
  );
}

/**
 * Minimal architectural rotating counter seal stamp (Nomad footer motif).
 */
export function CounterSealStamp({ className = '', iconClassName = 'w-8 h-8' }) {
  const uid = useId().replace(/:/g, '');
  const cleanLabel = 'GARIX BREW · COUNTER ORDER · FRESH DAILY · ';
  return (
    <div className={`relative flex items-center justify-center ${className || 'w-20 h-20'}`}>
      <svg viewBox="0 0 100 100" className="w-full h-full spin-slow" aria-hidden="true">
        <defs>
          <path
            id={`seal_${uid}`}
            d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
          />
        </defs>
        <circle cx="50" cy="50" r="46" fill="#EED7C5" opacity="0.55" />
        <text
          fill="#56321F"
          fontSize="6.9"
          fontWeight="700"
          letterSpacing="1.1"
          fontFamily="'JetBrains Mono', monospace"
        >
          <textPath href={`#seal_${uid}`}>{cleanLabel}</textPath>
        </text>
      </svg>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <CatCoffeeLogo className={`text-[#56321F] ${iconClassName}`} strokeWidth={3.6} />
      </div>
    </div>
  );
}

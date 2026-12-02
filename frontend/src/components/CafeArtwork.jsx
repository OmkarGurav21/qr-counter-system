import { useId } from 'react';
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
 * Minimal architectural rotating counter seal stamp (Nomad footer motif).
 */
export function CounterSealStamp({ className = '' }) {
  const uid = useId().replace(/:/g, '');
  const cleanLabel = 'GARIX BREW · COUNTER ORDER · FRESH DAILY · ';
  return (
    <div className={`relative w-20 h-20 flex items-center justify-center ${className}`}>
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
        <Coffee className="w-5 h-5 text-[#56321F]" />
      </div>
    </div>
  );
}

/**
 * Returns theme colors, particle motif, and lead photograph for any menu category
 * (driving Video-2 style Match & Move category transitions).
 */
export function getCategoryVisuals(category = '', items = []) {
  const c = String(category || '').toLowerCase();
  const leadItem = items[0] || { category };
  const heroPhoto = getItemPhotoUrl(leadItem);

  if (c.includes('cold') || c.includes('iced') || c.includes('shake') || c.includes('juice') || c.includes('cooler')) {
    return {
      tint: '#E1ECE8',
      borderTint: '#C4DBD3',
      accent: '#275E50',
      particle: 'ice',
      heroPhoto,
    };
  }
  if (c.includes('dessert') || c.includes('sweet') || c.includes('cake') || c.includes('brownie') || c.includes('pastry')) {
    return {
      tint: '#EAD9CE',
      borderTint: '#D8BFB0',
      accent: '#56321F',
      particle: 'cocoa',
      heroPhoto,
    };
  }
  if (c.includes('plate') || c.includes('dosa') || c.includes('idli') || c.includes('meal') || c.includes('breakfast') || c.includes('south')) {
    return {
      tint: '#F3E5CE',
      borderTint: '#E4CEAB',
      accent: '#9E532E',
      particle: 'leaf',
      heroPhoto,
    };
  }
  if (c.includes('snack') || c.includes('bakery') || c.includes('toast') || c.includes('bun') || c.includes('bite')) {
    return {
      tint: '#F4E6D8',
      borderTint: '#E5CEB9',
      accent: '#8D4925',
      particle: 'crumb',
      heroPhoto,
    };
  }
  return {
    tint: '#EFE2D5',
    borderTint: '#DECAB5',
    accent: '#9E532E',
    particle: 'bean',
    heroPhoto,
  };
}

function CategoryParticle({ type, className = '' }) {
  if (type === 'ice') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect
          x="6"
          y="6"
          width="28"
          height="28"
          rx="7"
          fill="rgba(255,255,255,0.78)"
          stroke="#98C3B8"
          strokeWidth="1.8"
        />
        <path d="M12 14 L23 10" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'cocoa') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="6" y="9" width="28" height="22" rx="4" fill="#4A2511" />
        <path d="M20 9 V31 M6 20 H34" stroke="#281105" strokeWidth="1.6" />
        <rect x="9" y="12" width="8" height="5" rx="1.5" fill="rgba(255,230,210,0.16)" />
      </svg>
    );
  }
  if (type === 'leaf') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <path d="M8 31 C10 13 24 7 34 8 C32 22 24 32 8 31 Z" fill="#4B7B35" />
        <path d="M9 30 L31 10" stroke="#2D4E1D" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'crumb') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <circle cx="20" cy="20" r="11" fill="#C98A4B" />
        <circle cx="16" cy="16" r="3.2" fill="#E8BA80" />
        <circle cx="25" cy="23" r="2.2" fill="#9E5E24" />
      </svg>
    );
  }
  return <FloatingBean3D className={className} rotation={-18} />;
}

/**
 * Animated Match & Move Category Banner inspired by the reference motion video.
 */
export function CategoryStageCard({ category, items = [], inView = true, isActive = false }) {
  const { tint, borderTint, accent, particle, heroPhoto } = getCategoryVisuals(category, items);
  return (
    <div
      className={`cat-stage relative rounded-[26px] p-4 sm:p-5 overflow-hidden border transition-shadow duration-500 ${
        inView ? 'in-view' : ''
      } ${isActive ? 'shadow-[0_18px_36px_-16px_rgba(44,26,17,0.24)]' : 'shadow-sm'}`}
      style={{ backgroundColor: tint, borderColor: borderTint }}
    >
      {/* Floating depth ingredients gliding into frame */}
      <div className="cat-particle pointer-events-none absolute top-2 right-24 sm:right-28 z-0">
        <CategoryParticle type={particle} className="w-6 h-6 sm:w-7 sm:h-7 bean-drift-a opacity-85" />
      </div>
      <div className="cat-particle pointer-events-none absolute -bottom-1 right-2 z-20" style={{ transitionDelay: '90ms' }}>
        <CategoryParticle type={particle} className="w-6 h-6 bean-drift-b opacity-90" />
      </div>
      <div className="cat-particle pointer-events-none absolute -bottom-2 left-28 z-0" style={{ transitionDelay: '150ms' }}>
        <CategoryParticle type={particle} className="w-5 h-5 bean-drift-c blur-[0.5px] opacity-65" />
      </div>

      <div className="flex items-center justify-between gap-3 relative z-10">
        <div className="min-w-0">
          <span
            className="font-mono text-[10px] font-bold uppercase tracking-[0.16em]"
            style={{ color: accent }}
          >
            {items.length} {items.length === 1 ? 'selection' : 'selections'}
          </span>
          <h2 className="font-display font-bold text-xl sm:text-2xl text-[#2C1A11] leading-tight mt-0.5 truncate">
            {category}
          </h2>
        </div>

        <div className="cat-tilt-photo w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-[3px] border-white shadow-[0_16px_28px_-10px_rgba(44,26,17,0.36)] bg-[#FAF3EC] shrink-0">
          <img
            src={heroPhoto}
            alt={category}
            className="w-full h-full object-cover"
            decoding="async"
          />
        </div>
      </div>
    </div>
  );
}

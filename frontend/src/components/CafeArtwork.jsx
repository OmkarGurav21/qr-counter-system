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
 * Detects logical customization presets for an item based on its name/category.
 * Keeps Crevio's tactile customization chips relevant to any cafe/kitchen item.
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

/**
 * Studio-crafted SVG food & beverage illustrations with warm Crevio depth & lighting.
 * Falls back cleanly to a real item image if `item.image_url` exists.
 */
export function CafeItemArtwork({ item, size = 'card', className = '' }) {
  const uid = useId().replace(/:/g, '');
  const key = `${item?.name || ''} ${item?.category || ''}`.toLowerCase();

  if (item?.image_url) {
    return (
      <img
        src={item.image_url}
        alt={item.name}
        className={`object-cover w-full h-full ${className}`}
        loading="lazy"
      />
    );
  }

  const dim = size === 'hero' ? 'w-32 h-32' : size === 'drawer' ? 'w-28 h-28' : 'w-20 h-20';

  // Iced / Cold Brew layered tall cup (faithful to Crevio studio iced latte aesthetic)
  if (key.includes('iced') || key.includes('cold') || key.includes('vietnamese')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`cb_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B2112" />
            <stop offset="48%" stopColor="#7C4B28" />
            <stop offset="100%" stopColor="#F1DEC8" />
          </linearGradient>
          <linearGradient id={`cf_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFDF9" />
            <stop offset="100%" stopColor="#E9C9A5" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="107" rx="30" ry="6" fill="rgba(23,23,26,0.12)" />
        <path d="M70 11 L57 74" stroke="#242429" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M34 31 L86 31 L77 103 C76.5 106 43.5 106 43 103 Z"
          fill={`url(#cb_${uid})`}
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="2"
        />
        <rect
          x="44"
          y="42"
          width="14"
          height="13"
          rx="3.5"
          transform="rotate(-11 51 48)"
          fill="rgba(255,255,255,0.28)"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth="1"
        />
        <rect
          x="61"
          y="46"
          width="13"
          height="12"
          rx="3.5"
          transform="rotate(14 67 52)"
          fill="rgba(255,255,255,0.22)"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1"
        />
        <path
          d="M39 76 Q52 67 64 78 T81 73 L77 102 C76 105 44 105 43 102 Z"
          fill="#F7E8D6"
          opacity="0.92"
        />
        <path
          d="M32 31 C32 22 46 19 60 20 C74 19 88 22 88 31 C88 36 32 36 32 31 Z"
          fill={`url(#cf_${uid})`}
        />
        <circle cx="50" cy="25" r="1.5" fill="#6F4423" opacity="0.65" />
        <circle cx="68" cy="26" r="1.8" fill="#6F4423" opacity="0.65" />
      </svg>
    );
  }

  // Filter Coffee brass davara & tumbler
  if (key.includes('filter') || key.includes('espresso')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`br_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F5D783" />
            <stop offset="52%" stopColor="#C89132" />
            <stop offset="100%" stopColor="#855812" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="105" rx="33" ry="6" fill="rgba(23,23,26,0.12)" />
        <path d="M44 25 C40 18 49 14 45 8" stroke="#B78353" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d="M60 23 C56 15 65 11 61 5" stroke="#B78353" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d="M76 25 C72 18 81 14 77 8" stroke="#B78353" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d="M27 77 L93 77 L83 96 C79 101 41 101 37 96 Z" fill={`url(#br_${uid})`} />
        <ellipse cx="60" cy="77" rx="34" ry="7" fill="#E9C265" />
        <path d="M38 35 L82 35 L77 78 C77 81 43 81 43 78 Z" fill={`url(#br_${uid})`} />
        <ellipse cx="60" cy="35" rx="22" ry="6" fill="#FBE5AB" />
        <ellipse cx="60" cy="35" rx="17" ry="4.2" fill="#46240F" />
        <ellipse cx="55" cy="34.5" rx="7" ry="2.2" fill="#E8CFB0" opacity="0.85" />
      </svg>
    );
  }

  // Masala Chai clay kulhad / glass
  if (key.includes('chai') || key.includes('tea')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`kl_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D78E5D" />
            <stop offset="60%" stopColor="#B86B3B" />
            <stop offset="100%" stopColor="#854520" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="104" rx="28" ry="6" fill="rgba(23,23,26,0.12)" />
        <path d="M48 24 C45 17 53 14 50 8" stroke="#B78353" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d="M64 22 C61 15 69 12 66 6" stroke="#B78353" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d="M34 36 L86 36 L77 95 C75 100 45 100 43 95 Z" fill={`url(#kl_${uid})`} />
        <ellipse cx="60" cy="36" rx="26" ry="7" fill="#E7A578" />
        <ellipse cx="60" cy="36" rx="21" ry="5" fill="#C98A4B" />
        <ellipse cx="55" cy="35.5" rx="9" ry="2.5" fill="#E2B27D" opacity="0.85" />
        <circle cx="67" cy="35" r="2" fill="#5D3A1A" />
        <ellipse cx="60" cy="64" rx="22" ry="3.5" fill="#9E5629" opacity="0.4" />
      </svg>
    );
  }

  // Crispy Masala Dosa
  if (key.includes('dosa')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`ds_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E8A44C" />
            <stop offset="60%" stopColor="#C87528" />
            <stop offset="100%" stopColor="#8B4812" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="86" rx="46" ry="15" fill="#EFECE3" stroke="#DED6C6" strokeWidth="2" />
        <ellipse cx="60" cy="84" rx="38" ry="11" fill="#F8F6F0" />
        <path
          d="M20 79 L95 45 C103 52 103 70 92 78 L25 87 C15 87 15 81 20 79 Z"
          fill={`url(#ds_${uid})`}
          stroke="#7C3F0D"
          strokeWidth="1.5"
        />
        <ellipse cx="95" cy="61" rx="8" ry="15" transform="rotate(-12 95 61)" fill="#4D2608" opacity="0.5" />
        <circle cx="34" cy="66" r="10" fill="#FFFDF8" stroke="#D8CFBE" strokeWidth="1.5" />
        <circle cx="34" cy="66" r="6" fill="#F4EFE4" />
        <circle cx="52" cy="59" r="9.5" fill="#DC4D2B" stroke="#A63014" strokeWidth="1.5" />
        <circle cx="52" cy="59" r="6.5" fill="#E86545" />
      </svg>
    );
  }

  // Steamed Idli
  if (key.includes('idli')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <ellipse cx="60" cy="84" rx="44" ry="15" fill="#EFECE3" stroke="#DED6C6" strokeWidth="2" />
        <ellipse cx="45" cy="73" rx="18" ry="11" fill="#FFFDF8" stroke="#E5DEC9" strokeWidth="1.5" />
        <ellipse cx="75" cy="70" rx="18" ry="11" fill="#FFFFFF" stroke="#E5DEC9" strokeWidth="1.5" />
        <circle cx="60" cy="54" r="11" fill="#D96B27" stroke="#A84A12" strokeWidth="1.5" />
        <circle cx="60" cy="54" r="7.5" fill="#EA843B" />
      </svg>
    );
  }

  // Medu Vada
  if (key.includes('vada')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <ellipse cx="60" cy="84" rx="42" ry="14" fill="#EFECE3" stroke="#DED6C6" strokeWidth="2" />
        <circle cx="46" cy="70" r="17" fill="#C97C33" stroke="#8C4B14" strokeWidth="2" />
        <circle cx="46" cy="70" r="5" fill="#EFECE3" />
        <circle cx="74" cy="64" r="17" fill="#D88A3D" stroke="#8C4B14" strokeWidth="2" />
        <circle cx="74" cy="64" r="5" fill="#EFECE3" />
      </svg>
    );
  }

  // Bun Maska
  if (key.includes('bun') || key.includes('maska')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={`bn_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E39D52" />
            <stop offset="100%" stopColor="#B86B27" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="92" rx="38" ry="8" fill="rgba(23,23,26,0.10)" />
        <path d="M24 72 C24 44 40 34 60 34 C80 34 96 44 96 72 C96 84 82 88 60 88 C38 88 24 84 24 72 Z" fill={`url(#bn_${uid})`} />
        <path d="M28 69 Q60 76 92 69" stroke="#FFF6CF" strokeWidth="6" strokeLinecap="round" fill="none" />
        <ellipse cx="48" cy="48" rx="9" ry="4" transform="rotate(-18 48 48)" fill="#F3C082" opacity="0.6" />
      </svg>
    );
  }

  // Toast / Sandwich / Cheese Corn Toast
  if (key.includes('toast') || key.includes('cheese') || key.includes('bread')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <ellipse cx="60" cy="94" rx="40" ry="9" fill="#EFECE3" />
        <rect x="25" y="42" width="70" height="44" rx="10" fill="#D4954D" stroke="#8E5822" strokeWidth="2" />
        <rect x="31" y="48" width="58" height="32" rx="6" fill="#FBE580" />
        <line x1="36" y1="54" x2="84" y2="74" stroke="#9C5E1F" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
        <circle cx="48" cy="60" r="3" fill="#F59E0B" />
        <circle cx="65" cy="66" r="3.2" fill="#F59E0B" />
        <circle cx="74" cy="56" r="2.8" fill="#16A34A" opacity="0.7" />
      </svg>
    );
  }

  // Chocolate Brownie / Dessert
  if (key.includes('brownie') || key.includes('chocolate') || key.includes('dessert')) {
    return (
      <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
        <ellipse cx="60" cy="94" rx="38" ry="8" fill="rgba(23,23,26,0.12)" />
        <path d="M26 62 L62 42 L94 58 L58 82 Z" fill="#5A301B" />
        <path d="M26 62 L58 82 L58 92 L26 74 Z" fill="#3B1D0E" />
        <path d="M58 82 L94 58 L94 70 L58 92 Z" fill="#492513" />
        <path d="M36 60 Q60 52 82 60" stroke="#2D1307" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <circle cx="62" cy="56" r="3.5" fill="#C49A6C" />
        <circle cx="52" cy="66" r="2.5" fill="#C49A6C" />
      </svg>
    );
  }

  // Fallback stylish coffee cup
  return (
    <svg viewBox="0 0 120 120" className={`${dim} ${className}`} aria-hidden="true">
      <ellipse cx="60" cy="96" rx="34" ry="7" fill="rgba(23,23,26,0.12)" />
      <path d="M34 40 H82 V74 C82 86 72 93 60 93 H56 C44 93 34 86 34 74 V40 Z" fill="#FFFFFF" stroke="#17171A" strokeWidth="2.5" />
      <path d="M82 48 H89 C94 48 97 52 97 57 C97 62 94 66 89 66 H82" fill="none" stroke="#17171A" strokeWidth="2.5" />
      <ellipse cx="58" cy="40" rx="24" ry="6" fill="#C48A5A" />
    </svg>
  );
}

/**
 * Oversized Phicafe-inspired pop-out centerpiece illustration:
 * layered iced brew tumbler flanked by glossy 3D-shaded roasted coffee beans.
 */
export function HeroCoffeeShowcaseArtwork({ className = '' }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 240 185"
      className={`w-52 h-40 sm:w-56 sm:h-44 drop-shadow-[0_18px_22px_rgba(0,0,0,0.34)] ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`hb_cup_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#422413" />
          <stop offset="50%" stopColor="#8B532C" />
          <stop offset="100%" stopColor="#F5E3CE" />
        </linearGradient>
        <linearGradient id={`hb_crema_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFDF9" />
          <stop offset="100%" stopColor="#E6C39B" />
        </linearGradient>
        <radialGradient id={`hb_bean1_${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#B87643" />
          <stop offset="58%" stopColor="#75411D" />
          <stop offset="100%" stopColor="#3B1D0B" />
        </radialGradient>
        <radialGradient id={`hb_bean2_${uid}`} cx="32%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#C88753" />
          <stop offset="55%" stopColor="#804923" />
          <stop offset="100%" stopColor="#42210C" />
        </radialGradient>
      </defs>

      {/* Soft ambient contact shadow */}
      <ellipse cx="122" cy="166" rx="74" ry="11" fill="rgba(0,0,0,0.28)" />

      {/* Left oversized roasted Arabica bean */}
      <g transform="translate(56 120) rotate(-26)">
        <ellipse cx="0" cy="0" rx="26" ry="34" fill={`url(#hb_bean1_${uid})`} stroke="#2B1406" strokeWidth="2" />
        <path
          d="M-3 -29 C8 -10 -7 9 3 29"
          stroke="#251004"
          strokeWidth="4.2"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="-10" cy="-12" rx="5" ry="11" transform="rotate(-12 -10 -12)" fill="rgba(255,235,212,0.16)" />
      </g>

      {/* Center hero layered Iced Cold Brew */}
      <path d="M138 14 L120 105" stroke="#F7DEC4" strokeWidth="5.5" strokeLinecap="round" />
      <path
        d="M84 44 L158 44 L145 152 C144 157 98 157 97 152 Z"
        fill={`url(#hb_cup_${uid})`}
        stroke="rgba(255,255,255,0.85)"
        strokeWidth="2.4"
      />
      {/* Ice cubes inside brew */}
      <rect
        x="98"
        y="60"
        width="19"
        height="17"
        rx="4"
        transform="rotate(-12 107 68)"
        fill="rgba(255,255,255,0.28)"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.2"
      />
      <rect
        x="123"
        y="66"
        width="18"
        height="16"
        rx="4"
        transform="rotate(15 132 74)"
        fill="rgba(255,255,255,0.24)"
        stroke="rgba(255,255,255,0.48)"
        strokeWidth="1.2"
      />
      {/* Rich milk swirl */}
      <path
        d="M91 112 Q109 98 126 114 T150 107 L145 151 C144 156 98 156 97 151 Z"
        fill="#F8EADF"
        opacity="0.94"
      />
      {/* Whipped espresso foam dome */}
      <path
        d="M81 44 C81 30 101 25 121 26 C141 25 161 30 161 44 C161 51 81 51 81 44 Z"
        fill={`url(#hb_crema_${uid})`}
      />
      <circle cx="107" cy="35" r="2.2" fill="#6F4423" opacity="0.65" />
      <circle cx="134" cy="37" r="2.5" fill="#6F4423" opacity="0.6" />

      {/* Right tilted hero Arabica bean in foreground */}
      <g transform="translate(174 128) rotate(32)">
        <ellipse cx="0" cy="0" rx="22" ry="29" fill={`url(#hb_bean2_${uid})`} stroke="#2B1406" strokeWidth="2" />
        <path
          d="M2 -25 C-8 -8 7 8 -2 25"
          stroke="#251004"
          strokeWidth="3.8"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="-8" cy="-9" rx="4" ry="9" transform="rotate(-10 -8 -9)" fill="rgba(255,235,212,0.18)" />
      </g>

      {/* Small accent foreground roasted bean */}
      <g transform="translate(154 156) rotate(-42)">
        <ellipse cx="0" cy="0" rx="12" ry="16" fill={`url(#hb_bean1_${uid})`} stroke="#2B1406" strokeWidth="1.5" />
        <path d="M0 -13 C4 -4 -4 4 0 13" stroke="#251004" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}

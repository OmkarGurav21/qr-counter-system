import { Plus, Minus } from 'lucide-react';
import { CafeItemPhoto } from '../CafeArtwork';
import { ProductBadge } from './ProductBadge';
import { isSignatureItem } from '../../data/menuData';
import type { ItemCustomization, MenuItem } from '../../types/menu';

interface ProductCardProps {
  item: MenuItem;
  qty: number;
  isHighlighted?: boolean;
  customization?: ItemCustomization;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
}

/**
 * Compact editorial vertical list item (no heavy card boxes or cluttered borders).
 */
export function ProductCard({
  item,
  qty,
  isHighlighted = false,
  customization,
  onOpenDetail,
  onAdd,
  onRemove,
}: ProductCardProps) {
  const showSignature = isSignatureItem(item);

  return (
    <article
      id={`product-${item.id}`}
      data-product-row
      className={`product-row-virtual scroll-mt-24 py-3.5 px-2 -mx-2 rounded-2xl flex items-center gap-3.5 transition-all duration-300 ${
        isHighlighted
          ? 'bg-[#EED7C5]/80 ring-2 ring-[#9E532E] shadow-sm'
          : 'hover:bg-white/55'
      }`}
    >
      {/* Compact Thumbnail */}
      <button
        type="button"
        onClick={() => onOpenDetail(item)}
        data-product-thumb
        className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-2xl overflow-hidden bg-[#EFE2D5] relative shrink-0 shadow-sm group focus:outline-none"
      >
        <CafeItemPhoto
          item={item}
          className="transition-transform duration-300 group-hover:scale-105"
        />
        <span
          className="absolute top-1.5 left-1.5 w-4 h-4 rounded bg-white/95 flex items-center justify-center shadow-sm"
          title={item.is_veg ? 'Veg' : 'Non-Veg'}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              item.is_veg ? 'bg-emerald-600' : 'bg-red-600'
            }`}
          />
        </span>
      </button>

      {/* Title, Short Description & Prep Indicator */}
      <div
        onClick={() => onOpenDetail(item)}
        data-product-info
        className="flex-1 min-w-0 cursor-pointer space-y-0.5"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-display font-bold text-[15px] sm:text-base text-[#2C1A11] leading-snug truncate">
            {item.name}
          </h3>
          {showSignature && <ProductBadge label="Signature" />}
        </div>

        <p className="text-xs text-[#7D6657] line-clamp-1">
          {customization
            ? `${customization.primary} · ${customization.secondary}`
            : item.description || `${item.category} · ~${item.prep_minutes}m`}
        </p>

        <p className="font-mono text-[10px] text-[#9E8A7B]">
          ~{item.prep_minutes}m prep
        </p>
      </div>

      {/* Price + 1-Tap Add / Stepper */}
      <div
        data-product-action
        className="shrink-0 flex flex-col items-end gap-1.5"
      >
        <span className="font-mono font-bold text-sm sm:text-[15px] text-[#2C1A11] font-tabular">
          ₹{Number(item.price).toFixed(0)}
        </span>

        {qty === 0 ? (
          <button
            type="button"
            onClick={() => onAdd(item)}
            className="h-8 px-3 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm transition active:scale-90"
            aria-label={`Add ${item.name}`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        ) : (
          <div className="h-8 flex items-center bg-[#2C1A11] text-white rounded-full px-1 shadow-sm">
            <button
              type="button"
              onClick={() => onRemove(item)}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/15 transition active:scale-75"
              aria-label={`Remove ${item.name}`}
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="w-5 text-center font-mono font-bold text-xs font-tabular">
              {qty}
            </span>
            <button
              type="button"
              onClick={() => onAdd(item)}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/15 transition active:scale-75"
              aria-label={`Add more ${item.name}`}
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

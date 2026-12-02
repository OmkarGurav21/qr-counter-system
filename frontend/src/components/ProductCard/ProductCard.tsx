import { motion } from 'framer-motion';
import { Plus, Minus } from 'lucide-react';
import { CafeItemPhoto } from '../CafeArtwork';
import { ProductBadge } from './ProductBadge';
import { productCardVariants } from '../../animations/motionVariants';
import { isSignatureItem } from '../../data/menuData';
import type { ItemCustomization, MenuItem } from '../../types/menu';

interface ProductCardProps {
  item: MenuItem;
  qty: number;
  customization?: ItemCustomization;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
}

export function ProductCard({
  item,
  qty,
  customization,
  onOpenDetail,
  onAdd,
  onRemove,
}: ProductCardProps) {
  const showSignature = isSignatureItem(item);

  return (
    <motion.article
      variants={productCardVariants}
      className="bg-white rounded-[24px] p-2.5 border border-[#EFE3D7] shadow-card flex flex-col justify-between group transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-14px_rgba(44,26,17,0.18)] hover:border-[#9E532E]/40"
    >
      <div>
        {/* Product Photograph */}
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#EFE2D5] relative block text-left"
        >
          <CafeItemPhoto
            item={item}
            className="transition-transform duration-300 group-hover:scale-105"
          />
          {showSignature && (
            <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/35 to-transparent pointer-events-none" />
          )}

          {/* Veg / Non-Veg Dot */}
          <span
            className="absolute top-2 left-2 w-5 h-5 rounded-md bg-white/95 backdrop-blur flex items-center justify-center shadow-sm"
            title={item.is_veg ? 'Veg' : 'Non-Veg'}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                item.is_veg ? 'bg-emerald-600' : 'bg-red-600'
              }`}
            />
          </span>

          {/* Prep Minutes Pill */}
          <span className="absolute top-2 right-2 rounded-full bg-white/95 backdrop-blur px-2 py-0.5 font-mono text-[10px] font-semibold text-[#2C1A11] shadow-sm">
            {item.prep_minutes}m
          </span>

          {/* Optional Signature Badge */}
          {showSignature && (
            <div className="absolute bottom-2 left-2">
              <ProductBadge label="House Favorite" />
            </div>
          )}
        </button>

        {/* Title & Concise Flavor / Customization Line */}
        <div
          onClick={() => onOpenDetail(item)}
          className="px-1 pt-2.5 cursor-pointer"
        >
          <h3 className="font-display font-bold text-[14px] sm:text-[15px] text-[#2C1A11] leading-snug line-clamp-1">
            {item.name}
          </h3>
          <p className="text-[11px] text-[#7D6657] line-clamp-1 mt-0.5">
            {customization
              ? `${customization.primary} · ${customization.secondary}`
              : item.description || item.category}
          </p>
        </div>
      </div>

      {/* Price + 1-Tap Add or Qty Stepper */}
      <div className="px-1 pt-2.5 pb-0.5 flex items-center justify-between gap-2">
        <span className="font-mono font-bold text-sm text-[#2C1A11] font-tabular">
          ₹{Number(item.price).toFixed(0)}
        </span>

        {qty === 0 ? (
          <button
            type="button"
            onClick={() => onAdd(item)}
            className="w-8 h-8 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white flex items-center justify-center shadow-sm transition active:scale-75 duration-150"
            aria-label={`Add ${item.name}`}
          >
            <Plus className="w-4 h-4" />
          </button>
        ) : (
          <div className="h-8 flex items-center bg-[#2C1A11] text-white rounded-full px-1 shadow-sm">
            <button
              type="button"
              onClick={() => onRemove(item)}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/15 transition active:scale-75 duration-150"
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
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/15 transition active:scale-75 duration-150"
              aria-label={`Add more ${item.name}`}
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </motion.article>
  );
}

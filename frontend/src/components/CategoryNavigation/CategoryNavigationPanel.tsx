import { motion } from 'framer-motion';
import { X, ArrowRight } from 'lucide-react';
import { CafeItemPhoto, getCategoryIcon } from '../CafeArtwork';
import { CAFE_EASE } from '../../animations/motionVariants';
import type { CategoryGroup } from '../../types/menu';

interface CategoryNavigationPanelProps {
  categories: CategoryGroup[];
  activeCategoryId: string;
  onSelect: (category: CategoryGroup) => void;
  onClose: () => void;
}

export function CategoryNavigationPanel({
  categories,
  activeCategoryId,
  onSelect,
  onClose,
}: CategoryNavigationPanelProps) {
  return (
    <motion.nav
      aria-label="Menu categories"
      initial={{ opacity: 0, scale: 0.9, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: 12 }}
      transition={{ duration: 0.24, ease: CAFE_EASE }}
      className="w-[268px] sm:w-[296px] rounded-[28px] bg-[#FAF3EC]/96 backdrop-blur-xl border border-[#DFCEBC] shadow-[0_24px_48px_-14px_rgba(44,26,17,0.36)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#E8D8C8] flex items-center justify-between bg-white/60">
        <div>
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
            Quick Jump
          </span>
          <p className="font-display font-bold text-sm text-[#2C1A11]">
            Menu Categories
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] flex items-center justify-center text-[#56321F] transition"
          aria-label="Close category navigation"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Category List (Supports 3, 8, 15+ categories smoothly) */}
      <div className="p-2 max-h-[54vh] overflow-y-auto hide-scrollbar space-y-1">
        {categories.map((cat) => {
          const active = cat.id === activeCategoryId;
          const CatIcon = getCategoryIcon(cat.name);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelect(cat)}
              className={`w-full rounded-2xl p-2 flex items-center justify-between gap-2.5 text-left transition ${
                active
                  ? 'bg-[#56321F] text-white shadow-sm'
                  : 'hover:bg-[#EFE2D5]/80 text-[#2C1A11]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl overflow-hidden bg-[#EFE2D5] shrink-0 relative border border-white/40">
                  <CafeItemPhoto item={cat.spotlightItem} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate flex items-center gap-1.5">
                    <CatIcon
                      className={`w-3 h-3 shrink-0 ${
                        active ? 'text-[#EED7C5]' : 'text-[#9E532E]'
                      }`}
                    />
                    <span className="truncate">{cat.name}</span>
                  </p>
                  <p
                    className={`font-mono text-[10px] ${
                      active ? 'text-[#EED7C5]' : 'text-[#7D6657]'
                    }`}
                  >
                    {cat.indexLabel} · {cat.items.length}{' '}
                    {cat.items.length === 1 ? 'item' : 'items'}
                  </p>
                </div>
              </div>

              {active ? (
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 mr-1" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5 text-[#9E532E] opacity-70 shrink-0 mr-1" />
              )}
            </button>
          );
        })}
      </div>
    </motion.nav>
  );
}

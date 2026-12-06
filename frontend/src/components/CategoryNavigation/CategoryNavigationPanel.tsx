import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Search, ChevronDown, ChevronRight, ArrowRight } from 'lucide-react';
import { CafeItemPhoto, getCategoryIcon } from '../CafeArtwork';
import { CAFE_EASE } from '../../animations/motionVariants';
import type { CategoryGroup, MenuItem } from '../../types/menu';

interface CategoryNavigationPanelProps {
  categories: CategoryGroup[];
  activeCategoryId: string;
  onSelectCategory: (category: CategoryGroup) => void;
  onSelectProduct: (item: MenuItem) => void;
  onOpenSearch: () => void;
  onClose: () => void;
}

export function CategoryNavigationPanel({
  categories,
  activeCategoryId,
  onSelectCategory,
  onSelectProduct,
  onOpenSearch,
  onClose,
}: CategoryNavigationPanelProps) {
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

  // Default active category to expanded when opening for fast 1-tap product discovery
  useEffect(() => {
    if (activeCategoryId) {
      setExpandedMap((prev) => ({ ...prev, [activeCategoryId]: true }));
    }
  }, [activeCategoryId]);

  const toggleExpand = (catId: string) => {
    setExpandedMap((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  return (
    <motion.nav
      aria-label="Menu categories and items"
      initial={{ opacity: 0, scale: 0.92, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: 12 }}
      transition={{ duration: 0.24, ease: CAFE_EASE }}
      className="w-[292px] sm:w-[324px] rounded-[28px] bg-[#FAF3EC]/95 backdrop-blur-xl border border-[#DFCEBC] shadow-[0_24px_48px_-14px_rgba(44,26,17,0.38)] overflow-hidden"
    >
      {/* Header + Search Trigger */}
      <div className="px-4 py-3 border-b border-[#E8D8C8] bg-white/70 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
              Direct Navigation
            </span>
            <p className="font-display font-bold text-sm text-[#2C1A11]">
              Categories &amp; Items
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

        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full rounded-full bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E2D0BE] px-3.5 py-2 flex items-center gap-2 text-xs text-[#7D6657] transition"
        >
          <Search className="w-3.5 h-3.5 text-[#9E532E]" />
          <span>Ask Garix AI or search…</span>
        </button>
      </div>

      {/* Expandable Categories + Nested Product List */}
      <div className="p-2 max-h-[55vh] overflow-y-auto hide-scrollbar space-y-1.5">
        {categories.map((cat) => {
          const active = cat.id === activeCategoryId;
          const isExpanded = Boolean(expandedMap[cat.id]);
          const CatIcon = getCategoryIcon(cat.name);

          return (
            <div
              key={cat.id}
              className={`rounded-2xl border transition ${
                active
                  ? 'border-[#56321F]/30 bg-white shadow-sm'
                  : 'border-transparent bg-white/45'
              }`}
            >
              <div className="flex items-center gap-1 p-1.5">
                <button
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl p-1 hover:bg-[#EFE2D5]/60 transition"
                >
                  <div className="w-8 h-8 rounded-xl overflow-hidden bg-[#EFE2D5] shrink-0">
                    <CafeItemPhoto item={cat.spotlightItem} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#2C1A11] truncate flex items-center gap-1.5">
                      <CatIcon
                        className={`w-3 h-3 shrink-0 ${
                          active ? 'text-[#9E532E]' : 'text-[#7D6657]'
                        }`}
                      />
                      <span className="truncate">{cat.name}</span>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      )}
                    </p>
                    <p className="font-mono text-[10px] text-[#7D6657]">
                      {cat.indexLabel} · {cat.items.length}{' '}
                      {cat.items.length === 1 ? 'item' : 'items'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleExpand(cat.id)}
                  aria-expanded={isExpanded}
                  aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${cat.name} items`}
                  className="w-8 h-8 rounded-xl hover:bg-[#EFE2D5] text-[#56321F] flex items-center justify-center shrink-0 transition"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#9E532E]" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Nested Individual Products */}
              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden border-t border-[#EFE3D7]"
                  >
                    <div className="p-1.5 pl-4 space-y-0.5">
                      {cat.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectProduct(item)}
                          className="w-full rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#EFE2D5]/75 transition group"
                        >
                          <span className="text-xs font-medium text-[#2C1A11] truncate group-hover:text-[#9E532E]">
                            {item.name}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#7D6657] shrink-0 font-tabular">
                            ₹{Number(item.price).toFixed(0)}
                            <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 text-[#9E532E] transition" />
                          </span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </motion.nav>
  );
}

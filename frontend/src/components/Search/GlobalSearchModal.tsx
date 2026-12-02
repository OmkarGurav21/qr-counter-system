import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Plus, ArrowUpRight } from 'lucide-react';
import { CafeItemPhoto } from '../CafeArtwork';
import { CAFE_EASE } from '../../animations/motionVariants';
import type { MenuItem } from '../../types/menu';

interface GlobalSearchModalProps {
  isOpen: boolean;
  items: MenuItem[];
  cart: Record<number, { qty: number }>;
  onClose: () => void;
  onSelectProduct: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

export function GlobalSearchModal({
  isOpen,
  items,
  cart,
  onClose,
  onSelectProduct,
  onQuickAdd,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 8);
    return items
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [items, query]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-[#2C1A11]/55 backdrop-blur-md flex items-start sm:items-center justify-center p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.24, ease: CAFE_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#FAF3EC] rounded-[28px] shadow-2xl border border-[#DFCEBC] overflow-hidden mt-6 sm:mt-0"
          >
            {/* Search Input Header */}
            <div className="p-4 border-b border-[#E8D8C8] bg-white/80 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-[#9E532E] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any coffee, dosa, snack, brownie…"
                className="flex-1 bg-transparent text-sm font-medium text-[#2C1A11] placeholder:text-[#9E8A7B] focus:outline-none"
                aria-label="Search menu across all categories"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="w-7 h-7 rounded-full hover:bg-[#EFE2D5] text-[#7D6657] flex items-center justify-center"
                  aria-label="Clear search query"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-full bg-[#EFE2D5] hover:bg-[#E4D1BE] text-[#56321F] text-xs font-semibold transition"
              >
                Close
              </button>
            </div>

            {/* Instant Search Results */}
            <div className="max-h-[65vh] overflow-y-auto hide-scrollbar p-3 space-y-1.5">
              <div className="px-2 pb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7D6657]">
                  {query.trim()
                    ? `${matches.length} ${matches.length === 1 ? 'Match' : 'Matches'}`
                    : 'Popular Picks'}
                </span>
                <span className="font-mono text-[10px] text-[#9E8A7B]">
                  Tap to jump to item
                </span>
              </div>

              {matches.length === 0 ? (
                <div className="py-10 text-center space-y-1">
                  <p className="font-display font-bold text-base text-[#2C1A11]">
                    No items found for &ldquo;{query}&rdquo;
                  </p>
                  <p className="text-xs text-[#7D6657]">
                    Try searching coffee, chai, dosa, toast, or brownie.
                  </p>
                </div>
              ) : (
                matches.map((item) => {
                  const qty = cart[item.id]?.qty || 0;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-white hover:bg-[#EFE2D5]/55 border border-[#EFE3D7] p-2.5 flex items-center justify-between gap-3 transition"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectProduct(item);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#EFE2D5] shrink-0">
                          <CafeItemPhoto item={item} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-display font-bold text-sm text-[#2C1A11] truncate flex items-center gap-1">
                            <span className="truncate">{item.name}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#9E532E] shrink-0" />
                          </p>
                          <p className="text-[11px] font-mono text-[#7D6657] truncate">
                            {item.category} · ₹{Number(item.price).toFixed(0)}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onQuickAdd(item)}
                        className="h-8 px-3 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition active:scale-90"
                        aria-label={`Add ${item.name} to bag`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{qty > 0 ? `${qty}` : 'Add'}</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

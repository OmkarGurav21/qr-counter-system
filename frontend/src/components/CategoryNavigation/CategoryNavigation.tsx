import { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { CategoryNavigationButton } from './CategoryNavigationButton';
import { CategoryNavigationPanel } from './CategoryNavigationPanel';
import type { CategoryGroup, MenuItem } from '../../types/menu';

interface CategoryNavigationProps {
  categories: CategoryGroup[];
  activeCategoryId: string;
  hasCartItems: boolean;
  reduceMotion: boolean;
  onSelectCategory: (category: CategoryGroup) => void;
  onSelectProduct: (item: MenuItem) => void;
  onOpenSearch: () => void;
}

export function CategoryNavigation({
  categories,
  activeCategoryId,
  hasCartItems,
  reduceMotion,
  onSelectCategory,
  onSelectProduct,
  onOpenSearch,
}: CategoryNavigationProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (categories.length === 0) return null;

  const activeCategory = categories.find((c) => c.id === activeCategoryId) || categories[0];

  const handleSelectCategory = (category: CategoryGroup) => {
    setOpen(false);
    onSelectCategory(category);
    const el = document.getElementById(category.id);
    if (el) {
      el.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const handleSelectProduct = (item: MenuItem) => {
    setOpen(false);
    onSelectProduct(item);
  };

  const handleOpenSearch = () => {
    setOpen(false);
    onOpenSearch();
  };

  return (
    <div
      ref={wrapperRef}
      className={`fixed right-3.5 sm:right-6 z-30 flex flex-col items-end gap-2 transition-all duration-300 ${
        hasCartItems ? 'bottom-24' : 'bottom-6'
      }`}
    >
      <AnimatePresence>
        {open && (
          <CategoryNavigationPanel
            categories={categories}
            activeCategoryId={activeCategoryId}
            onSelectCategory={handleSelectCategory}
            onSelectProduct={handleSelectProduct}
            onOpenSearch={handleOpenSearch}
            onClose={() => setOpen(false)}
          />
        )}
      </AnimatePresence>

      <div className="flex items-center gap-2">
        {/* Persistent Garix AI Chat Trigger */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={handleOpenSearch}
          aria-label="Chat with Garix AI"
          className="h-11 px-3.5 rounded-full bg-gradient-to-br from-[#9E532E] to-[#56321F] hover:brightness-110 text-white border border-[#EED7C5]/40 shadow-[0_12px_28px_-6px_rgba(158,83,46,0.5)] flex items-center gap-1.5 transition"
        >
          <Sparkles className="w-4 h-4 text-[#F6DFC9]" />
          <span className="text-xs font-semibold tracking-tight">Garix AI</span>
        </motion.button>

        <CategoryNavigationButton
          activeCategory={activeCategory}
          totalCategories={categories.length}
          isOpen={open}
          onClick={() => setOpen((prev) => !prev)}
        />
      </div>
    </div>
  );
}

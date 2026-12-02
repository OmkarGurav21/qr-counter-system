import { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search } from 'lucide-react';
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
        {/* Persistent Quick Global Search Trigger */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={handleOpenSearch}
          aria-label="Search menu"
          className="w-11 h-11 rounded-full bg-white/95 hover:bg-white backdrop-blur-md text-[#2C1A11] border border-[#DFCEBC] shadow-[0_12px_26px_-8px_rgba(44,26,17,0.28)] flex items-center justify-center transition"
        >
          <Search className="w-4 h-4 text-[#9E532E]" />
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

import { useState, useEffect, useRef } from 'react';
import { AnimatePresence } from 'framer-motion';
import { CategoryNavigationButton } from './CategoryNavigationButton';
import { CategoryNavigationPanel } from './CategoryNavigationPanel';
import type { CategoryGroup } from '../../types/menu';

interface CategoryNavigationProps {
  categories: CategoryGroup[];
  activeCategoryId: string;
  hasCartItems: boolean;
  reduceMotion: boolean;
  onSelectCategory: (category: CategoryGroup) => void;
}

export function CategoryNavigation({
  categories,
  activeCategoryId,
  hasCartItems,
  reduceMotion,
  onSelectCategory,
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

  const handleSelect = (category: CategoryGroup) => {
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
            onSelect={handleSelect}
            onClose={() => setOpen(false)}
          />
        )}
      </AnimatePresence>

      <CategoryNavigationButton
        activeCategory={activeCategory}
        totalCategories={categories.length}
        isOpen={open}
        onClick={() => setOpen((prev) => !prev)}
      />
    </div>
  );
}

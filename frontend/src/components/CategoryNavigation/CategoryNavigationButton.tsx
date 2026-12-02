import { motion } from 'framer-motion';
import { LayoutGrid } from 'lucide-react';
import { getCategoryIcon } from '../CafeArtwork';
import type { CategoryGroup } from '../../types/menu';

interface CategoryNavigationButtonProps {
  activeCategory?: CategoryGroup;
  totalCategories: number;
  isOpen: boolean;
  onClick: () => void;
}

export function CategoryNavigationButton({
  activeCategory,
  totalCategories,
  isOpen,
  onClick,
}: CategoryNavigationButtonProps) {
  const Icon = activeCategory ? getCategoryIcon(activeCategory.name) : LayoutGrid;

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      onClick={onClick}
      aria-expanded={isOpen}
      aria-label="Open category navigation"
      className="inline-flex items-center gap-2 rounded-full bg-[#2C1A11]/95 hover:bg-[#3A2217] backdrop-blur-md text-white pl-3 pr-3.5 py-2.5 shadow-[0_14px_30px_-8px_rgba(44,26,17,0.45)] border border-[#EED7C5]/25 transition"
    >
      <span className="w-7 h-7 rounded-full bg-[#9E532E] text-white flex items-center justify-center shrink-0">
        <Icon className="w-3.5 h-3.5" />
      </span>
      <span className="text-left leading-tight">
        <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-[#EED7C5]">
          {activeCategory ? `${activeCategory.indexLabel}/${String(totalCategories).padStart(2, '0')}` : 'Browse'}
        </span>
        <span className="block text-xs font-semibold max-w-[96px] truncate">
          {activeCategory ? activeCategory.name : 'Categories'}
        </span>
      </span>
    </motion.button>
  );
}

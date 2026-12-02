import { motion } from 'framer-motion';
import { getCategoryIcon } from '../CafeArtwork';
import { FloatingCategoryCard } from './FloatingCategoryCard';
import { categoryTextVariants } from '../../animations/motionVariants';
import type { CategoryGroup, MenuItem } from '../../types/menu';

interface CategoryHeroProps {
  group: CategoryGroup;
  index: number;
  reduceMotion: boolean;
  onSelectItem: (item: MenuItem) => void;
}

export function CategoryHero({ group, index, reduceMotion, onSelectItem }: CategoryHeroProps) {
  const CatIcon = getCategoryIcon(group.name);
  const reverseOnDesktop = index % 2 === 1;

  return (
    <div className="space-y-4">
      <div
        className={`grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-6 items-center ${
          reverseOnDesktop ? 'sm:[&>*:first-child]:order-2 sm:[&>*:last-child]:order-1' : ''
        }`}
      >
        {/* Editorial Category Typography */}
        <motion.div
          variants={categoryTextVariants}
          className="sm:col-span-6 space-y-2"
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE2D5] border border-[#E2D0BE] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#56321F]">
              <CatIcon className="w-3 h-3 text-[#9E532E]" />
              {group.indexLabel} · {group.items.length}{' '}
              {group.items.length === 1 ? 'Item' : 'Items'}
            </span>
          </div>

          <h2 className="font-display font-bold text-[26px] sm:text-[32px] leading-[1.08] tracking-[-0.02em] text-[#2C1A11]">
            {group.name}
          </h2>

          <p className="text-xs sm:text-sm text-[#7D6657] leading-relaxed max-w-sm">
            {group.tagline}
          </p>
        </motion.div>

        {/* Floating 3D Category Showcase Card */}
        <div className="sm:col-span-6">
          <FloatingCategoryCard
            item={group.spotlightItem}
            categoryIndex={index}
            categoryName={group.name}
            reduceMotion={reduceMotion}
            onSelect={onSelectItem}
          />
        </div>
      </div>

      {/* Subtle Editorial Divider */}
      <div className="h-px w-full bg-gradient-to-r from-[#DFCEBC] via-[#E8D8C8] to-transparent" />
    </div>
  );
}

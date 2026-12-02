import { motion } from 'framer-motion';
import { CategoryHero } from './CategoryHero';
import { ProductGrid } from '../ProductGrid/ProductGrid';
import { categoryContainerVariants } from '../../animations/motionVariants';
import type { CategoryGroup, ItemCustomization, MenuItem } from '../../types/menu';

interface CategorySectionProps {
  group: CategoryGroup;
  index: number;
  reduceMotion: boolean;
  cart: Record<number, { qty: number }>;
  customizations: Record<number, ItemCustomization>;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
}

export function CategorySection({
  group,
  index,
  reduceMotion,
  cart,
  customizations,
  onOpenDetail,
  onAdd,
  onRemove,
}: CategorySectionProps) {
  return (
    <motion.section
      id={group.id}
      aria-labelledby={`${group.id}-heading`}
      variants={categoryContainerVariants}
      initial={reduceMotion ? 'visible' : 'hidden'}
      whileInView="visible"
      viewport={{ once: true, amount: 0.14 }}
      className="scroll-mt-5 rounded-[32px] p-4 sm:p-6 border border-[#E8D8C8]/75 shadow-sm space-y-5 transition-colors duration-500"
      style={{
        backgroundColor: index % 2 === 0 ? 'rgba(255, 255, 255, 0.56)' : 'rgba(239, 226, 213, 0.45)',
      }}
    >
      <div id={`${group.id}-heading`} className="sr-only">
        {group.name}
      </div>

      <CategoryHero
        group={group}
        index={index}
        reduceMotion={reduceMotion}
        onSelectItem={onOpenDetail}
      />

      <ProductGrid
        items={group.items}
        reduceMotion={reduceMotion}
        cart={cart}
        customizations={customizations}
        onOpenDetail={onOpenDetail}
        onAdd={onAdd}
        onRemove={onRemove}
      />
    </motion.section>
  );
}

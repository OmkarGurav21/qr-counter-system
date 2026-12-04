import { useNavigate } from 'react-router-dom';
import { CategoryHero } from './CategoryHero';
import { ProductGrid } from '../ProductGrid/ProductGrid';
import { getFeaturedCategoryItems } from '../../data/menuData';
import type { CategoryGroup, ItemCustomization, MenuItem } from '../../types/menu';

const SECTION_TINTS = [
  '#F4E9DC', // Category 1 (Soft Latte Oat)
  '#F4E9DC', // Category 2 (Soft Latte Oat)
  '#EFECE3', // Category 3 (Muted Olive Cream)
  '#F5E6D8', // Category 4 (Soft Caramel Blush)
  '#F4E9DC', // Category 5 (Soft Latte Oat)
];

interface CategorySectionProps {
  group: CategoryGroup;
  index: number;
  reduceMotion: boolean;
  highlightedProductId: number | null;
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
  highlightedProductId,
  cart,
  customizations,
  onOpenDetail,
  onAdd,
  onRemove,
}: CategorySectionProps) {
  const navigate = useNavigate();
  const bgTint = SECTION_TINTS[index % SECTION_TINTS.length];
  const featuredItems = getFeaturedCategoryItems(group.items, 4);

  const handleOpenCategoryPage = () => {
    navigate(`/menu/category/${group.slug}`);
  };

  return (
    <section
      id={group.id}
      aria-labelledby={`${group.id}-heading`}
      className={`scroll-mt-4 py-8 sm:py-11 px-4 transition-colors duration-700 ${
        index > 0 ? 'border-t border-[#E6D4C2]/70' : ''
      }`}
      style={{ backgroundColor: bgTint }}
    >
      <div className="max-w-2xl mx-auto space-y-5">
        <div id={`${group.id}-heading`} className="sr-only">
          {group.name}
        </div>

        <CategoryHero
          group={group}
          index={index}
          reduceMotion={reduceMotion}
          onSelectCategory={handleOpenCategoryPage}
        />

        <div id={`${group.id}-items`} className="scroll-mt-5">
          <ProductGrid
            items={featuredItems}
            reduceMotion={reduceMotion}
            highlightedProductId={highlightedProductId}
            cart={cart}
            customizations={customizations}
            onOpenDetail={onOpenDetail}
            onAdd={onAdd}
            onRemove={onRemove}
          />
        </div>
      </div>
    </section>
  );
}

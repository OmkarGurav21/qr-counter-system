import { CategorySection } from './CategorySection';
import type { CategoryGroup, ItemCustomization, MenuItem } from '../../types/menu';

interface CategoryContainerProps {
  groups: CategoryGroup[];
  reduceMotion: boolean;
  highlightedProductId: number | null;
  cart: Record<number, { qty: number }>;
  customizations: Record<number, ItemCustomization>;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
}

export function CategoryContainer({
  groups,
  reduceMotion,
  highlightedProductId,
  cart,
  customizations,
  onOpenDetail,
  onAdd,
  onRemove,
}: CategoryContainerProps) {
  return (
    <div>
      {groups.map((group, index) => (
        <CategorySection
          key={group.id}
          group={group}
          index={index}
          reduceMotion={reduceMotion}
          highlightedProductId={highlightedProductId}
          cart={cart}
          customizations={customizations}
          onOpenDetail={onOpenDetail}
          onAdd={onAdd}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}

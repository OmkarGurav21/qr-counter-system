import { CategorySection } from './CategorySection';
import type { CategoryGroup, ItemCustomization, MenuItem } from '../../types/menu';

interface CategoryContainerProps {
  groups: CategoryGroup[];
  reduceMotion: boolean;
  cart: Record<number, { qty: number }>;
  customizations: Record<number, ItemCustomization>;
  searchQuery: string;
  onClearSearch: () => void;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
}

export function CategoryContainer({
  groups,
  reduceMotion,
  cart,
  customizations,
  searchQuery,
  onClearSearch,
  onOpenDetail,
  onAdd,
  onRemove,
}: CategoryContainerProps) {
  if (groups.length === 0) {
    return (
      <div className="text-center py-12 rounded-3xl bg-white border border-[#E8D8C8] px-6">
        <p className="text-sm font-medium text-[#7D6657]">
          No items match &ldquo;{searchQuery}&rdquo;.
        </p>
        <button
          type="button"
          onClick={onClearSearch}
          className="mt-3 px-5 py-2 rounded-full bg-[#9E532E] text-white text-xs font-semibold hover:bg-[#864423] transition"
        >
          Show All Categories
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {groups.map((group, index) => (
        <CategorySection
          key={group.id}
          group={group}
          index={index}
          reduceMotion={reduceMotion}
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

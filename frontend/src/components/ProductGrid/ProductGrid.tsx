import { ProductCard } from '../ProductCard/ProductCard';
import type { ItemCustomization, MenuItem } from '../../types/menu';

interface ProductGridProps {
  items: MenuItem[];
  cart: Record<number, { qty: number }>;
  customizations: Record<number, ItemCustomization>;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
}

export function ProductGrid({
  items,
  cart,
  customizations,
  onOpenDetail,
  onAdd,
  onRemove,
}: ProductGridProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
      {items.map((item) => (
        <ProductCard
          key={item.id}
          item={item}
          qty={cart[item.id]?.qty || 0}
          customization={customizations[item.id]}
          onOpenDetail={onOpenDetail}
          onAdd={onAdd}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}

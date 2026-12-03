import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ProductCard } from '../ProductCard/ProductCard';
import type { ItemCustomization, MenuItem } from '../../types/menu';

gsap.registerPlugin(ScrollTrigger);

interface ProductGridProps {
  items: MenuItem[];
  reduceMotion: boolean;
  highlightedProductId: number | null;
  cart: Record<number, { qty: number }>;
  customizations: Record<number, ItemCustomization>;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
}

export function ProductGrid({
  items,
  reduceMotion,
  highlightedProductId,
  cart,
  customizations,
  onOpenDetail,
  onAdd,
  onRemove,
}: ProductGridProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduceMotion || !listRef.current) return;
    const rows = Array.from(listRef.current.querySelectorAll<HTMLElement>('[data-product-row]'));
    if (!rows.length) return;

    const ctx = gsap.context(() => {
      rows.forEach((row, idx) => {
        gsap.fromTo(
          row,
          { opacity: 0, y: 16, scale: 0.95 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.38,
            delay: (idx % 3) * 0.03,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: row,
              start: 'top 96%',
              end: 'bottom 4%',
              toggleActions: 'play reverse play reverse',
            },
          }
        );
      });
    }, listRef);

    return () => ctx.revert();
  }, [items.length, reduceMotion]);

  return (
    <div ref={listRef} className="divide-y divide-[#DFCEBC]/75">
      {items.map((item) => (
        <ProductCard
          key={item.id}
          item={item}
          qty={cart[item.id]?.qty || 0}
          isHighlighted={highlightedProductId === item.id}
          customization={customizations[item.id]}
          onOpenDetail={onOpenDetail}
          onAdd={onAdd}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}

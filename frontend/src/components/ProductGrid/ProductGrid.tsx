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
    const rows = listRef.current.querySelectorAll('[data-product-row]');
    if (!rows.length) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        rows,
        { opacity: 0, y: 14, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.42,
          stagger: 0.045,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: listRef.current,
            start: 'top 90%',
            once: true,
          },
        }
      );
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

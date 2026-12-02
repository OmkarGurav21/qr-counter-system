import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ProductCard } from '../ProductCard/ProductCard';
import type { ItemCustomization, MenuItem } from '../../types/menu';

gsap.registerPlugin(ScrollTrigger);

interface ProductGridProps {
  items: MenuItem[];
  reduceMotion: boolean;
  cart: Record<number, { qty: number }>;
  customizations: Record<number, ItemCustomization>;
  onOpenDetail: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onRemove: (item: MenuItem) => void;
}

export function ProductGrid({
  items,
  reduceMotion,
  cart,
  customizations,
  onOpenDetail,
  onAdd,
  onRemove,
}: ProductGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduceMotion || !gridRef.current) return;
    const cards = gridRef.current.querySelectorAll('[data-product-card]');
    if (!cards.length) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        cards,
        (i) => ({
          opacity: 0,
          y: 22,
          x: i % 2 === 0 ? -12 : 12,
          scale: 0.93,
          rotateX: 5,
        }),
        {
          opacity: 1,
          y: 0,
          x: 0,
          scale: 1,
          rotateX: 0,
          duration: 0.5,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: gridRef.current,
            start: 'top 88%',
            once: true,
          },
        }
      );
    }, gridRef);

    return () => ctx.revert();
  }, [items.length, reduceMotion]);

  return (
    <div
      ref={gridRef}
      className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 perspective-stage"
    >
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

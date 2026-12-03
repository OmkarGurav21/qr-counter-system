import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FloatingCategoryCard } from './FloatingCategoryCard';
import type { CategoryGroup } from '../../types/menu';

gsap.registerPlugin(ScrollTrigger);

interface CategoryHeroProps {
  group: CategoryGroup;
  index: number;
  reduceMotion: boolean;
  onSelectCategory: () => void;
}

export function CategoryHero({ group, index, reduceMotion, onSelectCategory }: CategoryHeroProps) {
  const textRef = useRef<HTMLDivElement>(null);
  const reverseOnDesktop = index % 2 === 1;

  useEffect(() => {
    if (reduceMotion || !textRef.current) return;
    const parts = textRef.current.querySelectorAll('[data-cat-stagger]');
    if (!parts.length) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        parts,
        { opacity: 0, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.48,
          stagger: 0.08,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: textRef.current,
            start: 'top 94%',
            end: 'bottom 6%',
            toggleActions: 'play reverse play reverse',
          },
        }
      );
    }, textRef);

    return () => ctx.revert();
  }, [reduceMotion]);

  return (
    <div className="space-y-5">
      <div
        className={`grid grid-cols-1 sm:grid-cols-12 gap-5 sm:gap-8 items-center ${
          reverseOnDesktop ? 'sm:[&>*:first-child]:order-2 sm:[&>*:last-child]:order-1' : ''
        }`}
      >
        {/* Minimal Editorial Typography */}
        <div ref={textRef} className="sm:col-span-6 space-y-2">
          <span
            data-cat-stagger
            className="inline-block font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#9E532E]"
          >
            {group.indexLabel} / {String(group.items.length).padStart(2, '0')} ITEMS
          </span>

          <h2
            data-cat-stagger
            className="font-display font-bold text-[30px] sm:text-[38px] leading-[1.04] tracking-[-0.025em] text-[#2C1A11]"
          >
            {group.name}
          </h2>

          <p
            data-cat-stagger
            className="text-xs sm:text-sm text-[#7D6657] leading-relaxed max-w-sm"
          >
            {group.tagline}
          </p>
        </div>

        {/* Sculpted Floating Category Food Photography */}
        <div className="sm:col-span-6">
          <FloatingCategoryCard
            item={group.spotlightItem}
            categoryIndex={index}
            categoryName={group.name}
            reduceMotion={reduceMotion}
            onSelect={onSelectCategory}
          />
        </div>
      </div>

      {/* Clean Editorial Hairline Rule */}
      <div className="h-px w-full bg-gradient-to-r from-[#D9C5B2] via-[#E8D8C8] to-transparent" />
    </div>
  );
}

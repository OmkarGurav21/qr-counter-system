import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CafeItemPhoto } from '../CafeArtwork';
import type { MenuItem } from '../../types/menu';

gsap.registerPlugin(ScrollTrigger);

interface FloatingCategoryCardProps {
  item: MenuItem;
  categoryIndex: number;
  categoryName: string;
  reduceMotion: boolean;
  onSelect: () => void;
}

/**
 * Bidirectional scroll-driven sculpted category photography.
 * Replays smoothly whenever scrolling back and forth across the viewport.
 */
export function FloatingCategoryCard({
  item,
  categoryIndex,
  categoryName,
  reduceMotion,
  onSelect,
}: FloatingCategoryCardProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLButtonElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduceMotion || !stageRef.current || !visualRef.current) return;

    const variant = categoryIndex % 4;
    const fromVars =
      variant === 0
        ? { opacity: 0, x: 52, y: 12, scale: 0.84, rotateY: -10, rotateX: 4, rotateZ: 2 }
        : variant === 1
        ? { opacity: 0, x: -52, y: 12, scale: 0.86, rotateY: 10, rotateX: 4, rotateZ: -2 }
        : variant === 2
        ? { opacity: 0, x: 0, y: 48, scale: 0.84, rotateX: 12, rotateY: 0, rotateZ: 0 }
        : { opacity: 0, x: 30, y: 28, scale: 0.86, rotateY: -6, rotateX: 6, rotateZ: 3.5 };

    const settleY = categoryIndex % 2 === 0 ? -2.5 : 2.5;

    const ctx = gsap.context(() => {
      // Bidirectional entrance/exit as user scrolls back and forth
      gsap.fromTo(visualRef.current, fromVars, {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        rotateY: settleY,
        rotateX: 1,
        rotateZ: 0,
        duration: 0.65,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: stageRef.current,
          start: 'top 94%',
          end: 'bottom 6%',
          toggleActions: 'play reverse play reverse',
        },
      });

      // Continuous scroll-scrubbed layered parallax
      gsap.fromTo(
        stageRef.current,
        { y: 18 },
        {
          y: -18,
          ease: 'none',
          scrollTrigger: {
            trigger: stageRef.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.6,
          },
        }
      );

      if (shadowRef.current) {
        gsap.fromTo(
          shadowRef.current,
          { scale: 0.72, opacity: 0.1 },
          {
            scale: 1,
            opacity: 0.24,
            duration: 0.65,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: stageRef.current,
              start: 'top 94%',
              end: 'bottom 6%',
              toggleActions: 'play reverse play reverse',
            },
          }
        );
      }
    }, stageRef);

    return () => ctx.revert();
  }, [categoryIndex, reduceMotion]);

  const shapeClass =
    categoryIndex % 3 === 0
      ? 'rounded-[96px_96px_32px_32px]'
      : categoryIndex % 3 === 1
      ? 'rounded-[44px_16px_44px_16px]'
      : 'rounded-[36px]';

  return (
    <div ref={stageRef} className="relative perspective-stage py-2 will-change-transform">
      {/* Grounded Ambient Shadow beneath Floating Photography */}
      <div
        ref={shadowRef}
        className="pointer-events-none absolute -bottom-1 left-6 right-6 h-7 rounded-full bg-[#2C1A11]/25 blur-xl"
        aria-hidden="true"
      />

      <button
        ref={visualRef}
        type="button"
        onClick={onSelect}
        aria-label={`View all products in ${categoryName}`}
        className={`preserve-3d group relative block w-full h-52 sm:h-60 ${shapeClass} overflow-hidden shadow-[0_26px_48px_-18px_rgba(44,26,17,0.38)] border-2 border-white/85 focus:outline-none`}
      >
        <CafeItemPhoto
          item={item}
          className="transition-transform duration-700 ease-out group-hover:scale-105"
        />
        <div
          className="absolute inset-0 bg-gradient-to-tr from-[#2C1A11]/15 via-transparent to-white/20 pointer-events-none"
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

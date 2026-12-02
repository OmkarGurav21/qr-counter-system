import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Sparkles, ArrowUpRight } from 'lucide-react';
import { CafeItemPhoto } from '../CafeArtwork';
import { getCategoryCardVariant } from '../../animations/motionVariants';
import type { MenuItem } from '../../types/menu';

gsap.registerPlugin(ScrollTrigger);

interface FloatingCategoryCardProps {
  item: MenuItem;
  categoryIndex: number;
  categoryName: string;
  reduceMotion: boolean;
  onSelect: (item: MenuItem) => void;
}

export function FloatingCategoryCard({
  item,
  categoryIndex,
  categoryName,
  reduceMotion,
  onSelect,
}: FloatingCategoryCardProps) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduceMotion || !wrapRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        wrapRef.current,
        { y: 14 },
        {
          y: -14,
          ease: 'none',
          scrollTrigger: {
            trigger: wrapRef.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.6,
          },
        }
      );
    }, wrapRef);
    return () => ctx.revert();
  }, [reduceMotion]);

  const tiltDeg = categoryIndex % 2 === 0 ? -1.4 : 1.4;

  return (
    <motion.div
      variants={getCategoryCardVariant(categoryIndex)}
      className="relative perspective-stage"
    >
      <div ref={wrapRef} className="will-change-transform">
        <button
          type="button"
          onClick={() => onSelect(item)}
          className="group relative w-full h-44 sm:h-52 rounded-[26px] overflow-hidden bg-[#56321F] border-2 border-white shadow-[0_22px_42px_-16px_rgba(44,26,17,0.34)] text-left transition-transform duration-300 hover:scale-[1.015] active:scale-[0.985]"
          style={{
            transform: reduceMotion ? undefined : `perspective(950px) rotateY(${tiltDeg}deg)`,
          }}
        >
          <CafeItemPhoto
            item={item}
            className="transition-transform duration-500 ease-out group-hover:scale-105"
          />

          {/* Soft cinematic depth scrim for crisp contrast */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#170D07]/90 via-[#170D07]/25 to-transparent" />
          <div className="absolute inset-0 ring-1 ring-inset ring-white/25 rounded-[24px] pointer-events-none" />

          {/* Floating Spotlight Pill + Price */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/92 backdrop-blur px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#2C1A11] shadow-sm">
              <Sparkles className="w-3 h-3 text-[#9E532E]" />
              {categoryName.split(' ')[0]} Pick
            </span>
            <span className="rounded-full bg-[#2C1A11]/88 text-[#EED7C5] px-2.5 py-1 font-mono text-xs font-bold font-tabular shadow-sm">
              ₹{Number(item.price).toFixed(0)}
            </span>
          </div>

          {/* Bottom Editorial Caption */}
          <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3 text-white">
            <div className="min-w-0">
              <p className="font-display font-bold text-base sm:text-lg leading-tight truncate">
                {item.name}
              </p>
              <p className="text-[11px] font-mono text-[#EED7C5] mt-0.5 truncate">
                Tap to customize &amp; add
              </p>
            </div>
            <span className="w-8 h-8 rounded-full bg-white/92 text-[#2C1A11] flex items-center justify-center shrink-0 shadow-sm group-hover:bg-[#9E532E] group-hover:text-white transition">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
        </button>
      </div>
    </motion.div>
  );
}

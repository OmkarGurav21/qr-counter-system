import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Clock, ArrowRight, ChevronDown, SendHorizontal } from 'lucide-react';
import { getTimeAwareMoodChips } from '../../data/menuData';
import { FloatingHeroObject } from '../FloatingHero/FloatingHeroObject';
import {
  CaramelBrushUnderline,
  CatCoffeeLogo,
  FloatingBean3D,
  GarixAiMark,
} from '../CafeArtwork';

gsap.registerPlugin(ScrollTrigger);

interface WelcomeHeroProps {
  cafeName: string;
  estimatedMinutes: number;
  primaryActiveOrder: any;
  reduceMotion: boolean;
  scrollY: number;
  onOpenOrderPass: (order: any) => void;
  onExploreClick: () => void;
  onAskAiWithQuery: (query?: string) => void;
}

export function WelcomeHero({
  cafeName,
  estimatedMinutes,
  primaryActiveOrder,
  reduceMotion,
  scrollY,
  onOpenOrderPass,
  onExploreClick,
  onAskAiWithQuery,
}: WelcomeHeroProps) {
  const headerRef = useRef<HTMLElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const scrollCueRef = useRef<HTMLDivElement>(null);
  const [heroPrompt, setHeroPrompt] = useState('');
  const moodChips = getTimeAwareMoodChips().slice(0, 3);
  const parallaxY = reduceMotion ? 0 : Math.min(scrollY, 260);

  useEffect(() => {
    if (reduceMotion || !headerRef.current) return;

    const ctx = gsap.context(() => {
      if (heroCopyRef.current) {
        gsap.fromTo(
          heroCopyRef.current,
          { y: 0, opacity: 1, scale: 1 },
          {
            y: -26,
            opacity: 0.12,
            scale: 0.95,
            ease: 'none',
            scrollTrigger: {
              trigger: headerRef.current,
              start: 'top top',
              end: 'bottom top',
              scrub: 0.5,
            },
          }
        );
      }

      if (scrollCueRef.current) {
        gsap.fromTo(
          scrollCueRef.current,
          { y: 0, opacity: 1 },
          {
            y: 12,
            opacity: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: headerRef.current,
              start: 'top top',
              end: '45% top',
              scrub: 0.4,
            },
          }
        );
      }
    }, headerRef);

    return () => ctx.revert();
  }, [reduceMotion]);

  return (
    <header
      ref={headerRef}
      className="relative min-h-[70svh] flex flex-col justify-between pt-4 pb-5 px-4 max-w-2xl mx-auto"
    >
      {/* Subtle organic cream-caramel backdrop aura */}
      <div
        className="pointer-events-none absolute -top-16 -left-16 w-52 h-52 rounded-full bg-[#EED7C5]/70 blur-xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-32 -right-14 w-44 h-44 rounded-full bg-[#EED7C5]/50 blur-xl"
        aria-hidden="true"
      />

      {/* Restrained Floating Roasted Beans */}
      <div
        className="pointer-events-none absolute right-3 top-20 z-0"
        style={{ transform: `translate3d(0, ${-parallaxY * 0.08}px, 0)` }}
      >
        <FloatingBean3D className="w-6 h-7 bean-drift-a" rotation={24} blur />
      </div>
      <div
        className="pointer-events-none absolute left-2 top-48 z-0"
        style={{ transform: `translate3d(0, ${-parallaxY * 0.11}px, 0)` }}
      >
        <FloatingBean3D className="w-5 h-7 bean-drift-b" rotation={-30} />
      </div>

      {/* Minimal Top Bar: Café Brand + Queue Wait */}
      <div className="relative z-20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#56321F] text-[#FAF3EC] shadow-sm shrink-0">
            <CatCoffeeLogo className="w-5 h-5" strokeWidth={4.2} />
          </span>
          <p className="font-display font-bold text-base sm:text-lg text-[#2C1A11] truncate">
            {cafeName}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-[#E8D8C8] px-3 py-1.5 text-xs font-semibold text-[#2C1A11] shadow-sm font-tabular shrink-0">
          <Clock className="w-3.5 h-3.5 text-[#9E532E]" />
          <span>~{estimatedMinutes}m</span>
        </span>
      </div>

      {/* Slim Active Order Live Banner (only when customer has an active order) */}
      {primaryActiveOrder && (
        <button
          type="button"
          onClick={() => onOpenOrderPass(primaryActiveOrder)}
          className="relative z-20 mt-2.5 w-full rounded-2xl bg-[#56321F] text-white px-4 py-2.5 flex items-center justify-between gap-3 shadow-card text-left transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot shrink-0" />
            <p className="text-xs font-semibold truncate">
              Token #{primaryActiveOrder.token_no || primaryActiveOrder.id} ·{' '}
              {primaryActiveOrder.status === 'ready'
                ? 'Ready at Counter'
                : primaryActiveOrder.status === 'preparing'
                ? 'Being Crafted'
                : 'Queued'}
            </p>
          </div>
          <ArrowRight className="w-4 h-4 shrink-0 text-[#EED7C5]" />
        </button>
      )}

      {/* Central Rotating Café Logo + Scroll-Responsive Welcoming Copy */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center py-3">
        <FloatingHeroObject cafeName={cafeName} reduceMotion={reduceMotion} />

        <div ref={heroCopyRef} className="will-change-transform flex flex-col items-center w-full">
          <h1 className="mt-2 font-display font-bold text-[32px] sm:text-[42px] leading-[1.06] tracking-[-0.025em] text-[#2C1A11]">
            Good coffee.{' '}
            <span className="relative inline-block text-[#9E532E] italic font-semibold">
              Good moments.
              <CaramelBrushUnderline className="w-full h-2.5 -mt-0.5" />
            </span>
          </h1>

          <p className="mt-2.5 text-sm text-[#7D6657] max-w-xs">
            Discover something delicious today.
          </p>

          {/* Interactive Search & Chat Input Box (Porcelain + Copper + Cat Sparkle) */}
          <div className="mt-5 w-full max-w-md space-y-2.5">
            <p className="font-display font-semibold text-sm text-[#2C1A11]">
              Not sure what to order?{' '}
              <span className="text-[#9E532E]">Ask our Garix AI</span>
            </p>

            <form
              data-ai-spotlight="hero-input"
              onSubmit={(e) => {
                e.preventDefault();
                const clean = heroPrompt.trim();
                setHeroPrompt('');
                onAskAiWithQuery(clean || undefined);
              }}
              className="w-full rounded-2xl bg-gradient-to-b from-white to-[#FFF9F2] border border-[#D4A17A]/50 focus-within:border-[#9E532E]/75 p-1.5 pl-3 shadow-[inset_0_0_16px_rgba(181,106,63,0.16),0_12px_28px_-12px_rgba(44,26,17,0.18)] flex items-center gap-2.5 transition"
            >
              <span className="w-8 h-8 rounded-xl bg-[#FBF2E8] border border-[#E5D3C0] text-[#2C1A11] flex items-center justify-center shrink-0">
                <GarixAiMark className="w-5 h-5" sparkleClassName="w-2.5 h-2.5" strokeWidth={4} />
              </span>

              <input
                type="text"
                value={heroPrompt}
                onChange={(e) => setHeroPrompt(e.target.value)}
                placeholder="Craving warm, sweet, iced, or a dish…"
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-medium text-[#2C1A11] placeholder:text-[#9E8A7B] focus:outline-none"
                aria-label="Not sure what to order? Ask our Garix AI"
              />

              <button
                type="submit"
                className="w-9 h-9 rounded-xl bg-[#9E532E] hover:bg-[#864423] text-white flex items-center justify-center shrink-0 shadow-sm transition active:scale-95"
                aria-label="Ask Garix AI"
              >
                <SendHorizontal className="w-4 h-4" />
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {moodChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => onAskAiWithQuery(chip.prompt)}
                  className="px-2.5 py-1 rounded-full bg-white/85 hover:bg-white border border-[#E5D3C0] text-[11px] font-medium text-[#56321F] shadow-sm transition active:scale-95"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Scroll Indicator */}
      <div ref={scrollCueRef} className="relative z-10 flex justify-center will-change-transform">
        <button
          type="button"
          onClick={onExploreClick}
          className="inline-flex flex-col items-center gap-1 text-[#7D6657] hover:text-[#2C1A11] transition focus:outline-none"
          aria-label="Scroll to explore menu"
        >
          <span className="font-mono text-[9px] uppercase tracking-[0.22em]">Scroll</span>
          <motion.span
            animate={reduceMotion ? undefined : { y: [0, 4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ChevronDown className="w-4 h-4 text-[#9E532E]" />
          </motion.span>
        </button>
      </div>
    </header>
  );
}

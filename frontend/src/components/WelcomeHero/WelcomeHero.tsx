import { motion } from 'framer-motion';
import { Clock, ReceiptText, ArrowRight, Search, X } from 'lucide-react';
import { FloatingHeroObject } from '../FloatingHero/FloatingHeroObject';
import { ScrollIndicator } from './ScrollIndicator';
import { CaramelBrushUnderline, FloatingBean3D } from '../CafeArtwork';
import { heroHeadlineVariants, heroSubtitleVariants } from '../../animations/motionVariants';

interface WelcomeHeroProps {
  cafeName: string;
  customerName: string;
  estimatedMinutes: number;
  activeOrdersCount: number;
  totalOrdersCount: number;
  primaryActiveOrder: any;
  reduceMotion: boolean;
  scrollY: number;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onOpenOrders: () => void;
  onOpenOrderPass: (order: any) => void;
  onExploreClick: () => void;
}

function getTimeGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good Morning';
  if (hr < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function WelcomeHero({
  cafeName,
  customerName,
  estimatedMinutes,
  activeOrdersCount,
  totalOrdersCount,
  primaryActiveOrder,
  reduceMotion,
  scrollY,
  searchQuery,
  onSearchChange,
  onOpenOrders,
  onOpenOrderPass,
  onExploreClick,
}: WelcomeHeroProps) {
  const parallaxY = reduceMotion ? 0 : Math.min(scrollY, 320);

  return (
    <header className="relative min-h-[88svh] sm:min-h-[90svh] flex flex-col justify-between pt-4 pb-6 px-4 max-w-2xl mx-auto">
      {/* Subtle organic cream-caramel backdrop aura */}
      <div
        className="pointer-events-none absolute -top-16 -left-16 w-56 h-56 rounded-full bg-[#EED7C5]/70 blur-xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-40 -right-14 w-48 h-48 rounded-full bg-[#EED7C5]/50 blur-xl"
        aria-hidden="true"
      />

      {/* Restrained 3D Floating Roasted Beans */}
      <div
        className="pointer-events-none absolute right-3 top-20 z-0"
        style={{ transform: `translate3d(0, ${-parallaxY * 0.08}px, 0)` }}
      >
        <FloatingBean3D className="w-6 h-7 bean-drift-a" rotation={24} blur />
      </div>
      <div
        className="pointer-events-none absolute left-2 top-56 z-0"
        style={{ transform: `translate3d(0, ${-parallaxY * 0.11}px, 0)` }}
      >
        <FloatingBean3D className="w-5 h-7 bean-drift-b" rotation={-30} />
      </div>

      {/* Top Minimal Brand + Live Queue / Orders Controls */}
      <div className="relative z-20 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-[#7D6657] truncate">
            {getTimeGreeting()}
            {customerName ? `, ${customerName}` : ''}
          </p>
          <p className="font-display font-bold text-base sm:text-lg text-[#2C1A11] truncate">
            {cafeName}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-[#E8D8C8] px-3 py-1.5 text-xs font-semibold text-[#2C1A11] shadow-sm font-tabular">
            <Clock className="w-3.5 h-3.5 text-[#9E532E]" />
            <span>~{estimatedMinutes}m</span>
          </span>

          <button
            type="button"
            onClick={onOpenOrders}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#56321F] hover:bg-[#432617] text-white px-3.5 py-1.5 text-xs font-semibold shadow-sm transition"
          >
            <ReceiptText className="w-3.5 h-3.5 text-[#EED7C5]" />
            <span>
              {activeOrdersCount > 0
                ? `Orders · ${activeOrdersCount}`
                : totalOrdersCount > 0
                ? `Orders (${totalOrdersCount})`
                : 'Orders'}
            </span>
            {activeOrdersCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot" />
            )}
          </button>
        </div>
      </div>

      {/* Optional Slim Active Order Live Banner */}
      {primaryActiveOrder && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => onOpenOrderPass(primaryActiveOrder)}
          className="relative z-20 mt-3 w-full rounded-2xl bg-[#56321F] text-white px-4 py-2.5 flex items-center justify-between gap-3 shadow-card text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#EED7C5]">
                Token #{primaryActiveOrder.token_no || primaryActiveOrder.id} ·{' '}
                {primaryActiveOrder.status === 'ready'
                  ? 'Ready at Counter'
                  : primaryActiveOrder.status === 'preparing'
                  ? 'Being Crafted'
                  : 'Queued'}
              </p>
              <p className="text-xs font-semibold truncate">
                {primaryActiveOrder.status === 'ready'
                  ? 'Hot & ready for pickup — tap to view pass'
                  : 'Tap to track live kitchen status'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 shrink-0 text-[#EED7C5]" />
        </motion.button>
      )}

      {/* Central 3D Ceramic Coffee Object + Minimal Editorial Copy */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center py-3">
        <FloatingHeroObject reduceMotion={reduceMotion} />

        <motion.div
          variants={heroHeadlineVariants}
          initial={reduceMotion ? 'visible' : 'hidden'}
          animate="visible"
          className="mt-1 space-y-2"
        >
          <span className="inline-block font-mono text-[10px] uppercase tracking-[0.22em] text-[#9E532E] font-semibold">
            Single QR · Counter Fresh
          </span>

          <h1 className="font-display font-bold text-[34px] sm:text-[46px] leading-[1.04] tracking-[-0.025em] text-[#2C1A11]">
            Good coffee.{' '}
            <span className="relative inline-block text-[#9E532E] italic font-semibold">
              Good moments.
              <CaramelBrushUnderline className="w-full h-2.5 -mt-0.5" />
            </span>
          </h1>
        </motion.div>

        <motion.p
          variants={heroSubtitleVariants}
          initial={reduceMotion ? 'visible' : 'hidden'}
          animate="visible"
          className="mt-3 text-sm sm:text-[15px] text-[#7D6657] max-w-xs sm:max-w-sm leading-relaxed"
        >
          Explore our menu and discover something you&apos;ll love.
        </motion.p>

        {/* Compact Instant Search Pill */}
        <motion.div
          variants={heroSubtitleVariants}
          initial={reduceMotion ? 'visible' : 'hidden'}
          animate="visible"
          className="mt-5 w-full max-w-sm relative"
        >
          <Search className="w-4 h-4 text-[#7D6657] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Quick search coffee, dosa, snacks…"
            className="w-full bg-white/95 border border-[#E8D8C8] text-[#2C1A11] placeholder:text-[#9E8A7B] rounded-full pl-10 pr-9 py-2.5 text-xs sm:text-sm font-medium shadow-sm focus:outline-none focus:border-[#9E532E] transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="w-7 h-7 rounded-full hover:bg-[#EFE2D5] text-[#7D6657] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </motion.div>
      </div>

      {/* Bottom Pulsing Scroll Prompt */}
      <div className="relative z-10 pt-1">
        <ScrollIndicator onClick={onExploreClick} reduceMotion={reduceMotion} />
      </div>
    </header>
  );
}

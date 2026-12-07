import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, SendHorizontal, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { CAFE_EASE } from '../animations/motionVariants';
import { CatCoffeeLogo, GarixAiMark } from './CafeArtwork';

interface AiDiscoverySpotlightProps {
  enabled: boolean;
  reduceMotion: boolean;
  onTryAi: (query?: string) => void;
}

function ClocheDishIcon({
  className = 'w-6 h-6',
  strokeWidth = 1.9,
}: {
  className?: string;
  strokeWidth?: number | string;
}) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="14" cy="7.5" r="1.6" stroke="currentColor" strokeWidth={strokeWidth} />
      <path
        d="M5.5 18.5C5.5 13.8 9.3 10 14 10C18.7 10 22.5 13.8 22.5 18.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M3.5 18.5H24.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M5 21.2H23"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

function FourPointStar({ className = 'w-3 h-3' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
    </svg>
  );
}

const FEATURE_TILES = [
  {
    id: 'dishes',
    label: 'Find Dishes',
    prefill: "I'm looking for a dish with ",
    icon: ClocheDishIcon,
  },
  {
    id: 'mood',
    label: 'Filter by Mood',
    prefill: "I'm in the mood for ",
    icon: SlidersHorizontal,
  },
  {
    id: 'picks',
    label: 'Get Recommendations',
    prefill: 'Recommend me something ',
    icon: Sparkles,
  },
] as const;

/**
 * Clean editorial welcome overlay for Garix AI shown whenever /menu loads or refreshes.
 * Communicates capabilities at a glance via 3 clickable intent tiles, a live prompt input,
 * and a high-contrast primary CTA. Portaled to document.body for reliable Safari/WebKit display.
 */
export function AiDiscoverySpotlight({
  enabled,
  reduceMotion,
  onTryAi,
}: AiDiscoverySpotlightProps) {
  const [dismissed, setDismissed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [cravingInput, setCravingInput] = useState('');
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enabled || dismissed) {
      setVisible(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 180);

    return () => window.clearTimeout(timer);
  }, [enabled, dismissed]);

  const dismissSpotlight = useCallback(() => {
    setVisible(false);
    setDismissed(true);
  }, []);

  const handleTilePrefill = useCallback((tileId: string, prefill: string) => {
    setSelectedTileId(tileId);
    setCravingInput(prefill);
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      try {
        el.setSelectionRange(prefill.length, prefill.length);
      } catch {
        // Ignore selection errors on unsupported inputs
      }
    });
  }, []);

  const launchWithPrompt = useCallback(
    (prompt?: string) => {
      const clean = (prompt ?? cravingInput).trim();
      setCravingInput('');
      setSelectedTileId(null);
      dismissSpotlight();
      onTryAi(clean || undefined);
    },
    [cravingInput, dismissSpotlight, onTryAi]
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Garix AI menu assistant"
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: CAFE_EASE }}
          onClick={dismissSpotlight}
          className="fixed inset-0 z-[70] overflow-y-auto px-4 py-8 flex items-center justify-center bg-[#FAF2E8]/90"
          style={{
            WebkitBackdropFilter: 'blur(16px)',
            backdropFilter: 'blur(16px)',
            transform: 'translateZ(0)',
          }}
        >
          {/* Subtle Warm Porcelain-Copper Ambient Aura */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 24%, rgba(255, 252, 248, 0.92) 0%, rgba(247, 224, 203, 0.56) 46%, rgba(196, 126, 82, 0.14) 100%)',
            }}
          />

          {/* Close Button (Always Accessible Top-Right) */}
          <motion.button
            type="button"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.22, delay: 0.08 }}
            onClick={(e) => {
              e.stopPropagation();
              dismissSpotlight();
            }}
            aria-label="Close Garix AI guide"
            className="fixed top-4 right-4 z-[73] w-10 h-10 rounded-full bg-[#FFFDF9] hover:bg-white text-[#2C1A11] border border-[#E5D3C2] shadow-[0_8px_22px_rgba(44,26,17,0.14)] flex items-center justify-center transition active:scale-95"
          >
            <X className="w-4 h-4" />
          </motion.button>

          {/* Compact Scan -> Understand -> Interact Content Stage */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.3, ease: CAFE_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-[72] w-full max-w-[400px] flex flex-col items-center text-center my-auto"
          >
            {/* Brand Medallion + Floating 4-Point Copper Sparkles */}
            <div className="relative flex items-center justify-center mb-3.5">
              <FourPointStar className="w-2.5 h-2.5 text-[#9E532E]/85 absolute -left-8 top-4" />
              <FourPointStar className="w-2 h-2 text-[#B86E45]/75 absolute -left-11 bottom-5" />
              <FourPointStar className="w-3 h-3 text-[#9E532E]/85 absolute -right-8 top-3" />
              <FourPointStar className="w-2 h-2 text-[#B86E45]/75 absolute -right-11 bottom-6" />

              <div className="w-[88px] h-[88px] sm:w-24 sm:h-24 rounded-full bg-gradient-to-b from-[#FFFFFF] to-[#F9E7D7] p-1.5 border border-[#EACAB1] shadow-[inset_0_2px_6px_rgba(255,255,255,0.9),0_14px_32px_-12px_rgba(125,62,28,0.28)] flex items-center justify-center">
                <div className="w-full h-full rounded-full bg-[#FFFDF9] border border-[#DFB391]/70 flex items-center justify-center shadow-[inset_0_0_16px_rgba(181,106,63,0.16)]">
                  <CatCoffeeLogo
                    className="w-12 h-12 sm:w-[54px] sm:h-[54px] text-[#7A3F22]"
                    strokeWidth={3.6}
                  />
                </div>
              </div>
            </div>

            {/* DM Serif Display Heading */}
            <div className="relative inline-flex items-start justify-center">
              <h2 className="font-aiDisplay text-[38px] sm:text-[42px] leading-[1.04] tracking-[-0.01em] text-[#2C1A11]">
                Garix AI
              </h2>
              <FourPointStar className="w-3.5 h-3.5 text-[#9E532E] -mt-0.5 ml-1 shrink-0" />
            </div>

            {/* Flanking Hairlines + Subtitle */}
            <div className="mt-1.5 w-full max-w-[290px] flex items-center gap-3 justify-center">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D5BCAA]" />
              <p className="font-aiSans italic text-[14px] sm:text-[15px] text-[#6E5647] shrink-0">
                Your AI menu assistant
              </p>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D5BCAA]" />
            </div>

            {/* Three Clickable Feature Tiles (Prefill Input on Tap) */}
            <div className="mt-6 w-full grid grid-cols-3 gap-2.5 sm:gap-3">
              {FEATURE_TILES.map((tile, idx) => {
                const Icon = tile.icon;
                const isSelected = selectedTileId === tile.id;
                return (
                  <motion.button
                    key={tile.id}
                    type="button"
                    initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.1 + idx * 0.05, ease: CAFE_EASE }}
                    onClick={() => handleTilePrefill(tile.id, tile.prefill)}
                    aria-pressed={isSelected}
                    className={`group rounded-2xl px-2 py-3.5 sm:py-4 flex flex-col items-center justify-center gap-2 transition hover:-translate-y-0.5 active:scale-[0.97] ${
                      isSelected
                        ? 'bg-white border border-[#9E532E] ring-2 ring-[#9E532E]/20 shadow-[inset_0_0_14px_rgba(181,106,63,0.14),0_12px_26px_-14px_rgba(86,50,31,0.28)]'
                        : 'bg-[#FFFDF9]/95 hover:bg-white border border-[#EAD9C8] hover:border-[#C77D4E]/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_12px_26px_-14px_rgba(86,50,31,0.22)]'
                    }`}
                  >
                    <Icon
                      className="w-6 h-6 text-[#9E532E] group-hover:scale-105 transition-transform"
                      strokeWidth={1.9}
                    />
                    <span className="font-aiSans font-semibold text-[12px] sm:text-[13px] leading-[1.2] text-[#2C1A11]">
                      {tile.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Prominent Prompt Input Field */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                launchWithPrompt(cravingInput);
              }}
              className="mt-5 w-full rounded-[22px] p-1.5 bg-white/70 border border-[#E9D7C5] shadow-[0_14px_34px_-14px_rgba(86,50,31,0.24)]"
            >
              <div className="w-full rounded-[16px] bg-[#FFFDF9] p-1.5 pl-2.5 flex items-center gap-2.5 shadow-[inset_0_0_14px_rgba(181,106,63,0.12)] border border-[#F0E1D2] focus-within:border-[#C77D4E]/75 transition">
                <span className="w-9 h-9 rounded-xl bg-[#FBF2E8] border border-[#E7D4C2] text-[#2C1A11] flex items-center justify-center shrink-0">
                  <GarixAiMark
                    className="w-5 h-5"
                    sparkleClassName="w-2.5 h-2.5 text-[#9E532E] fill-[#9E532E]"
                    strokeWidth={4}
                  />
                </span>

                <input
                  ref={inputRef}
                  type="text"
                  value={cravingInput}
                  onChange={(e) => {
                    setCravingInput(e.target.value);
                    if (!e.target.value) setSelectedTileId(null);
                  }}
                  placeholder="What are you craving today?"
                  className="flex-1 min-w-0 bg-transparent font-aiSans text-[13px] sm:text-[14px] font-medium text-[#2C1A11] placeholder:text-[#8E7666] focus:outline-none"
                  aria-label="What are you craving today?"
                />

                <button
                  type="submit"
                  className="w-10 h-10 rounded-xl bg-[#9E532E] hover:bg-[#864423] text-white flex items-center justify-center shrink-0 shadow-sm transition active:scale-95"
                  aria-label="Submit craving to Garix AI"
                >
                  <SendHorizontal className="w-4 h-4" />
                </button>
              </div>
            </form>

            {/* Strongest Element: Main CTA Button */}
            <motion.button
              type="button"
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.24, ease: CAFE_EASE }}
              onClick={() => launchWithPrompt()}
              className="mt-5 relative overflow-hidden inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-full bg-gradient-to-r from-[#56321F] via-[#9E532E] to-[#CA7E4E] text-[#FFF8F0] border border-[#F3D9C0]/45 shadow-[inset_0_1px_1px_rgba(255,235,215,0.38),0_18px_36px_-10px_rgba(115,55,24,0.58)] transition hover:scale-[1.02] active:scale-[0.98]"
            >
              {!reduceMotion && (
                <motion.span
                  aria-hidden="true"
                  animate={{ x: ['-130%', '200%'] }}
                  transition={{ duration: 2.3, repeat: Infinity, repeatDelay: 1.5, ease: 'easeInOut' }}
                  className="pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12"
                />
              )}
              <Sparkles className="relative w-4 h-4 text-[#FFF4E8] shrink-0" aria-hidden="true" />
              <span className="relative font-aiSans font-bold text-[12px] sm:text-[13px] uppercase tracking-[0.14em]">
                ASK GARIX AI
              </span>
              <ArrowRight className="relative w-4 h-4 text-[#FFF4E8] shrink-0" aria-hidden="true" />
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SendHorizontal, Sparkles, X } from 'lucide-react';
import { CAFE_EASE } from '../animations/motionVariants';
import { GarixAiMark } from './CafeArtwork';

const SPOTLIGHT_SESSION_KEY = 'garix_ai_spotlight_seen_v1';

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface AiDiscoverySpotlightProps {
  enabled: boolean;
  reduceMotion: boolean;
  onTryAi: (query?: string) => void;
}

/**
 * Animated first-visit onboarding spotlight highlighting both AI entry points:
 * the Welcome Board AI search bar and the bottom navbar Garix AI button.
 */
export function AiDiscoverySpotlight({
  enabled,
  reduceMotion,
  onTryAi,
}: AiDiscoverySpotlightProps) {
  const [visible, setVisible] = useState(false);
  const [heroRect, setHeroRect] = useState<RectBox | null>(null);
  const [dockRect, setDockRect] = useState<RectBox | null>(null);

  const measureTargets = useCallback(() => {
    const heroEl = document.querySelector<HTMLElement>('[data-ai-spotlight="hero-input"]');
    const dockEl = document.querySelector<HTMLElement>('[data-ai-spotlight="dock-button"]');
    if (!heroEl || !dockEl) return false;

    const hr = heroEl.getBoundingClientRect();
    const dr = dockEl.getBoundingClientRect();
    // Require enough gap between hero AI bar and bottom dock button for clear callouts
    if (hr.width === 0 || dr.width === 0 || hr.top < 40 || dr.top - hr.bottom < 120) {
      return false;
    }

    setHeroRect({ top: hr.top, left: hr.left, width: hr.width, height: hr.height });
    setDockRect({ top: dr.top, left: dr.left, width: dr.width, height: dr.height });
    return true;
  }, []);

  useEffect(() => {
    if (!enabled) {
      setVisible(false);
      return;
    }

    try {
      if (sessionStorage.getItem(SPOTLIGHT_SESSION_KEY) === '1') {
        return;
      }
    } catch {
      // Ignore sessionStorage read issues
    }

    const timer = window.setTimeout(() => {
      if (window.scrollY > 40) return;
      if (measureTargets()) {
        setVisible(true);
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [enabled, measureTargets]);

  useEffect(() => {
    if (!visible) return;

    const handleReposition = () => {
      if (window.scrollY > 90) {
        dismissSpotlight();
        return;
      }
      measureTargets();
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, { passive: true });
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition);
    };
  }, [visible, measureTargets]);

  const dismissSpotlight = () => {
    setVisible(false);
    try {
      sessionStorage.setItem(SPOTLIGHT_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleActivateAi = () => {
    dismissSpotlight();
    onTryAi();
  };

  const hasTargets = Boolean(visible && heroRect && dockRect);
  const guideTop = heroRect ? heroRect.top + heroRect.height + 6 : 0;
  const guideBottom = dockRect ? Math.max(window.innerHeight - dockRect.top + 6, 72) : 0;
  const compactGap =
    heroRect && dockRect ? dockRect.top - (heroRect.top + heroRect.height) < 190 : false;
  const guideMidY =
    heroRect && dockRect
      ? Math.round((heroRect.top + heroRect.height + dockRect.top) / 2)
      : 420;

  return (
    <AnimatePresence>
      {hasTargets && heroRect && dockRect && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Garix AI feature spotlight"
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.28, ease: CAFE_EASE }}
          onClick={dismissSpotlight}
          className="fixed inset-0 z-[55] overflow-hidden"
        >
          {/* Warm Espresso Frosted Backdrop with Luminous Porcelain-Copper Center */}
          <div
            className="absolute inset-0 bg-[#23140C]/60 backdrop-blur-[5px]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 86% 42% at 50% ${guideMidY}px, rgba(250, 243, 236, 0.94) 0%, rgba(247, 224, 203, 0.72) 42%, rgba(158, 83, 46, 0.14) 72%, transparent 100%)`,
            }}
            aria-hidden="true"
          />

          {/* Top-right Dismiss Button */}
          <motion.button
            type="button"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, delay: 0.12 }}
            onClick={(e) => {
              e.stopPropagation();
              dismissSpotlight();
            }}
            aria-label="Close AI guide"
            className="fixed top-4 right-4 z-[58] w-9 h-9 rounded-full bg-white/95 hover:bg-white text-[#2C1A11] border border-[#DFCEBC] shadow-[0_8px_22px_rgba(44,26,17,0.22)] flex items-center justify-center transition active:scale-95"
          >
            <X className="w-4 h-4" />
          </motion.button>

          {/* Highlighted Cutout 1: Welcome Board AI Bar */}
          <motion.button
            type="button"
            initial={reduceMotion ? false : { scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.34, ease: CAFE_EASE }}
            onClick={(e) => {
              e.stopPropagation();
              handleActivateAi();
            }}
            style={{
              top: heroRect.top,
              left: heroRect.left,
              width: heroRect.width,
              height: heroRect.height,
            }}
            aria-label="Try Garix AI search bar"
            className="fixed z-[57] rounded-2xl bg-gradient-to-b from-white to-[#FFF8F0] p-1.5 pl-3 flex items-center gap-2.5 text-left border border-[#C98456]/60 shadow-[inset_0_0_22px_rgba(181,106,63,0.28),0_0_0_4px_rgba(250,243,236,0.38),0_16px_38px_rgba(158,83,46,0.36)]"
          >
            <span className="w-8 h-8 rounded-xl bg-[#FBF2E8] border border-[#E5D3C0] text-[#2C1A11] flex items-center justify-center shrink-0">
              <GarixAiMark className="w-5 h-5" sparkleClassName="w-2.5 h-2.5" strokeWidth={4} />
            </span>
            <span className="flex-1 min-w-0 text-xs sm:text-sm font-medium text-[#7D6657] truncate">
              Craving warm, sweet, iced, or a dish…
            </span>
            <span className="w-9 h-9 rounded-xl bg-[#9E532E] text-white flex items-center justify-center shrink-0 shadow-sm">
              <SendHorizontal className="w-4 h-4" />
            </span>
          </motion.button>

          {/* Center Animated Arrows, Concise Notes & CTA */}
          <div
            className="pointer-events-none fixed inset-x-0 z-[57] flex flex-col items-center justify-between px-6"
            style={{ top: guideTop, bottom: guideBottom }}
          >
            {/* Top Arrow + Note -> points up to Welcome Board AI Box */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.14, ease: CAFE_EASE }}
              className="w-full max-w-sm flex items-start justify-center gap-2 pt-0.5"
            >
              <svg
                viewBox="0 0 64 58"
                className="w-11 h-10 sm:w-12 sm:h-11 shrink-0 -mt-1 text-[#9E532E]"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M48 52 C28 50, 18 36, 26 24 C32 16, 40 24, 31 31 C22 38, 12 22, 16 7"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray={180}
                  initial={reduceMotion ? false : { strokeDashoffset: 180 }}
                  animate={{ strokeDashoffset: 0 }}
                  transition={{ duration: 0.65, delay: 0.18, ease: CAFE_EASE }}
                />
                <motion.path
                  d="M9 13 L16 6 L23 13"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={36}
                  initial={reduceMotion ? false : { strokeDashoffset: 36, opacity: 0 }}
                  animate={{ strokeDashoffset: 0, opacity: 1 }}
                  transition={{ duration: 0.25, delay: 0.7, ease: CAFE_EASE }}
                />
              </svg>

              <p
                className={`font-display font-bold text-[#2C1A11] leading-snug text-left ${
                  compactGap ? 'text-sm' : 'text-[15px] sm:text-base'
                }`}
              >
                Ordering made smarter{' '}
                <span className="text-[#9E532E] block">for your cravings</span>
              </p>
            </motion.div>

            {/* Center Loading / Breathing CTA Pill */}
            <motion.button
              type="button"
              initial={reduceMotion ? false : { opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26, delay: 0.24 }}
              onClick={(e) => {
                e.stopPropagation();
                handleActivateAi();
              }}
              className="pointer-events-auto relative overflow-hidden inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#56321F] via-[#9E532E] to-[#B96A3F] text-[#FAF3EC] border border-[#F5DFC9]/45 shadow-[inset_0_0_18px_rgba(255,243,230,0.3),0_14px_30px_-8px_rgba(86,50,31,0.55)] transition hover:scale-[1.03] active:scale-95"
            >
              {!reduceMotion && (
                <motion.span
                  aria-hidden="true"
                  animate={{ x: ['-120%', '180%'] }}
                  transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 1.4, ease: 'easeInOut' }}
                  className="pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12"
                />
              )}
              <span className="relative flex items-center justify-center w-5 h-5">
                <svg viewBox="0 0 24 24" className="w-5 h-5 animate-spin" style={{ animationDuration: '3.2s' }}>
                  <circle
                    cx="12"
                    cy="12"
                    r="9"
                    fill="none"
                    stroke="rgba(250,243,236,0.28)"
                    strokeWidth="2.2"
                  />
                  <path
                    d="M12 3 A9 9 0 0 1 21 12"
                    fill="none"
                    stroke="#FAF3EC"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
                <Sparkles className="w-2.5 h-2.5 absolute text-[#FAF3EC]" aria-hidden="true" />
              </span>
              <span className="relative font-mono text-xs font-bold uppercase tracking-[0.14em]">
                Ask Garix AI
              </span>
            </motion.button>

            {/* Bottom Note + Arrow -> points down to Navbar Garix AI Button */}
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.32, ease: CAFE_EASE }}
              className="w-full max-w-sm flex items-end justify-center gap-2 pb-0.5"
            >
              <p
                className={`font-display font-bold text-[#2C1A11] leading-snug text-right ${
                  compactGap ? 'text-xs' : 'text-sm sm:text-[15px]'
                }`}
              >
                Always one tap away{' '}
                <span className="text-[#9E532E] block">on your bar</span>
              </p>

              <svg
                viewBox="0 0 58 54"
                className="w-10 h-9 sm:w-11 sm:h-10 shrink-0 -mb-1 text-[#9E532E]"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M10 6 C28 7, 40 20, 32 31 C26 38, 19 30, 27 24 C36 18, 46 31, 41 47"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray={180}
                  initial={reduceMotion ? false : { strokeDashoffset: 180 }}
                  animate={{ strokeDashoffset: 0 }}
                  transition={{ duration: 0.65, delay: 0.34, ease: CAFE_EASE }}
                />
                <motion.path
                  d="M34 42 L41 48 L48 41"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={36}
                  initial={reduceMotion ? false : { strokeDashoffset: 36, opacity: 0 }}
                  animate={{ strokeDashoffset: 0, opacity: 1 }}
                  transition={{ duration: 0.25, delay: 0.85, ease: CAFE_EASE }}
                />
              </svg>
            </motion.div>
          </div>

          {/* Highlighted Cutout 2: Bottom Navbar Garix AI Button with Inner Glow */}
          <motion.button
            type="button"
            initial={reduceMotion ? false : { scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.34, delay: 0.08, ease: CAFE_EASE }}
            onClick={(e) => {
              e.stopPropagation();
              handleActivateAi();
            }}
            style={{
              top: dockRect.top,
              left: dockRect.left,
              width: dockRect.width,
              height: dockRect.height,
            }}
            aria-label="Open Garix AI from bar"
            className="fixed z-[57] rounded-[22px] bg-gradient-to-b from-white via-[#FFF9F2] to-[#F6E4D3] border border-[#C98456]/60 px-3.5 flex items-center justify-center gap-2 text-[#2C1A11] shadow-[inset_0_0_22px_rgba(181,106,63,0.34),0_0_0_4px_rgba(250,243,236,0.42),0_14px_32px_rgba(158,83,46,0.4)]"
          >
            {!reduceMotion && (
              <motion.span
                aria-hidden="true"
                animate={{ opacity: [0.35, 0.75, 0.35] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                className="pointer-events-none absolute -inset-1 rounded-[24px] ring-2 ring-[#E8B78E]/70"
              />
            )}
            <GarixAiMark
              className="w-6 h-6 text-[#2C1A11]"
              sparkleClassName="w-2.5 h-2.5"
              strokeWidth={4.1}
            />
            <span className="text-xs sm:text-sm font-display font-bold text-[#2C1A11] truncate">
              Garix AI
            </span>
            <Sparkles className="w-3.5 h-3.5 text-[#9E532E] shrink-0" />
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

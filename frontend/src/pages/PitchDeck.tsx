import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeCanvas } from 'qrcode.react';
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Printer,
  QrCode,
  Sparkles,
  X,
} from 'lucide-react';
import { CatCoffeeLogo, CounterSealStamp } from '../components/CafeArtwork';

const CHAPTERS = [
  { id: 'slide-1', num: '01', label: 'Hero' },
  { id: 'slide-2', num: '02', label: 'Problem' },
  { id: 'slide-3', num: '03', label: 'Ecosystem' },
  { id: 'slide-4', num: '04', label: 'Guest Flow' },
  { id: 'slide-5', num: '05', label: 'Operations' },
  { id: 'slide-6', num: '06', label: 'Why Garix' },
  { id: 'slide-7', num: '07', label: 'Launch' },
];

const JOURNEY_STEPS = [
  {
    step: '01',
    title: '2-Second AI Spotlight',
    caption: 'Find dishes, filter moods, or ask in one tap.',
    image: '/pitch/ai-spotlight.png',
    alt: 'Garix AI Spotlight mobile screen',
    route: '/menu',
    routeLabel: 'See Spotlight',
  },
  {
    step: '02',
    title: 'Visual Menu + Table #4',
    caption: 'Appetizing photography with instant Bag & Dock navigation.',
    image: '/pitch/menu-cards.png',
    alt: 'Garix curated menu cards on mobile',
    route: '/menu?table=4',
    routeLabel: 'Open Table #4 Menu',
  },
  {
    step: '03',
    title: '2–4 Turn Barista AI',
    caption: 'Understands cravings fast and drops tappable dish cards.',
    image: '/pitch/ai-concierge.jpg',
    alt: 'Garix AI Concierge recommendation screen',
    route: '/menu',
    routeLabel: 'Chat With Garix AI',
  },
  {
    step: '04',
    title: 'Checkout + AI Upsells',
    caption: 'Pitches natural pairings right above 20-second UPI pay.',
    image: '/pitch/checkout-upsell.png',
    alt: 'Express Checkout with AI Smart Upsells and Serve Table #4',
    route: '/menu?table=4',
    routeLabel: 'Try Checkout Flow',
  },
];

const WHY_POINTS = [
  {
    num: '01',
    title: 'Zero App. Zero OTP.',
    contrast: 'Unlike DotPe login walls or clunky PDFs — guests pay in 20 seconds.',
  },
  {
    num: '02',
    title: 'AI That Sells, Not Chats.',
    contrast: 'Pitches food pairings inside checkout automatically — never stalls the line.',
  },
  {
    num: '03',
    title: 'No Proprietary POS Box.',
    contrast: 'Runs on any phone, iPad, or countertop browser — zero PetPooja hardware lock-in.',
  },
  {
    num: '04',
    title: 'You Own Every Guest.',
    contrast: 'Verified WhatsApp receipts & daily GST CSV books stay 100% yours forever.',
  },
];

function IPhoneFrame({
  src,
  alt,
  dark = false,
  className = '',
}: {
  src: string;
  alt: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`relative rounded-[36px] sm:rounded-[44px] p-2 sm:p-2.5 shadow-2xl ${
        dark
          ? 'bg-[#262321] border border-white/15 shadow-[0_30px_90px_-20px_rgba(0,0,0,0.85)]'
          : 'bg-[#1D1612] border border-[#2C1A11]/20 shadow-[0_30px_80px_-20px_rgba(44,26,17,0.35)]'
      } ${className}`}
    >
      <div className="mx-auto w-20 h-4 bg-black rounded-full mb-1.5 sm:mb-2 opacity-90" />
      <div className="rounded-[28px] sm:rounded-[34px] overflow-hidden bg-[#FAF3EC] aspect-[9/19.2]">
        <img src={src} alt={alt} className="w-full h-full object-cover object-top" loading="lazy" />
      </div>
    </div>
  );
}

function BrowserFrame({
  src,
  alt,
  urlLabel,
}: {
  src: string;
  alt: string;
  urlLabel: string;
}) {
  return (
    <div className="rounded-2xl sm:rounded-[28px] overflow-hidden border border-[#2C1A11]/15 bg-[#171412] shadow-[0_32px_90px_-24px_rgba(44,26,17,0.35)]">
      <div className="px-4 py-2.5 bg-[#231E1B] border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-300/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
        </div>
        <span className="font-mono text-[10px] sm:text-xs text-stone-300/90 bg-black/30 px-3 py-1 rounded-full truncate max-w-[220px] sm:max-w-sm">
          {urlLabel}
        </span>
        <div className="w-10 hidden sm:block" />
      </div>
      <div className="bg-[#0E1014] aspect-[16/10] w-full overflow-hidden">
        <img src={src} alt={alt} className="w-full h-full object-cover object-top" loading="lazy" />
      </div>
    </div>
  );
}

export default function PitchDeck() {
  const [activeJourney, setActiveJourney] = useState(0);
  const [opsView, setOpsView] = useState<'kitchen' | 'admin'>('kitchen');

  const liveOrigin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://counter.garix.in';

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentStep = JOURNEY_STEPS[activeJourney];

  return (
    <div className="min-h-screen bg-[#FAF3EC] text-[#2C1A11] overflow-x-hidden selection:bg-[#EED7C5]">
      {/* FLOATING MINIMAL PRESENTATION BAR */}
      <header className="sticky top-0 z-50 bg-[#FAF3EC]/88 backdrop-blur-md border-b border-[#E8D8C8]/80 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => scrollTo('slide-1')}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="w-8 h-8 rounded-full bg-[#56321F] text-[#FAF3EC] flex items-center justify-center shrink-0">
              <CatCoffeeLogo className="w-4 h-4" strokeWidth={4} />
            </span>
            <span className="font-display font-bold text-sm sm:text-base tracking-tight text-[#2C1A11]">
              Garix Counter
            </span>
          </button>

          <nav
            aria-label="Deck slides"
            className="hidden md:flex items-center gap-1 bg-white/75 border border-[#E8D8C8] rounded-full px-1.5 py-1"
          >
            {CHAPTERS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => scrollTo(ch.id)}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium text-[#56321F] hover:bg-[#EFE2D5] hover:text-[#2C1A11] transition whitespace-nowrap"
              >
                <span className="font-mono text-[10px] text-[#9E532E] mr-1">{ch.num}</span>
                {ch.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-xs font-semibold transition"
            >
              <Printer className="w-3.5 h-3.5 text-[#9E532E]" />
              <span>PDF</span>
            </button>
            <Link
              to="/menu"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold transition"
            >
              <span>Live Demo</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* ========================================================= */}
      {/* SLIDE 01 (LIGHT) — THE FUTURE OF DINING STARTS HERE       */}
      {/* ========================================================= */}
      <section
        id="slide-1"
        className="scroll-mt-16 bg-[#FAF3EC] pt-12 sm:pt-20 pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8 border-b border-[#E8D8C8]"
      >
        <div className="max-w-7xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="max-w-4xl mx-auto space-y-5"
          >
            <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#9E532E] font-bold">
              01 · Garix QR System
            </span>
            <h1 className="font-aiDisplay text-5xl sm:text-7xl lg:text-[84px] text-[#2C1A11] leading-[0.98] tracking-tight">
              The future of dining{' '}
              <span className="italic text-[#9E532E]">starts here.</span>
            </h1>
            <p className="text-base sm:text-xl text-[#56321F]/85 max-w-xl mx-auto font-normal">
              No apps. No queues. Guests scan, chat with AI, and pay in 20 seconds.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 no-print">
              <Link
                to="/menu?table=4"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#56321F] hover:bg-[#2C1A11] text-white text-sm font-semibold shadow-pill transition"
              >
                <span>Experience Live</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => scrollTo('slide-2')}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#2C1A11] text-sm font-semibold transition"
              >
                <span>See Why</span>
                <ArrowDown className="w-4 h-4 text-[#9E532E]" />
              </button>
            </div>
          </motion.div>

          {/* TRIPLE REAL PRODUCT HERO STAGE */}
          <div className="mt-12 sm:mt-16 flex items-end justify-center gap-3 sm:gap-7 max-w-5xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1 }}
              className="hidden sm:block w-52 lg:w-64 -rotate-3 translate-y-4 opacity-95"
            >
              <IPhoneFrame
                src="/pitch/ai-spotlight.png"
                alt="Garix AI onboarding screen"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65 }}
              className="w-64 sm:w-64 lg:w-72 z-10"
            >
              <IPhoneFrame
                src="/pitch/hero-table.png"
                alt="Garix Brew & Bite live Table #4 hero"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.15 }}
              className="hidden sm:block w-52 lg:w-64 rotate-3 translate-y-4 opacity-95"
            >
              <IPhoneFrame
                src="/pitch/checkout-upsell.png"
                alt="Garix Express Checkout with AI Upsells"
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* SLIDE 02 (DARK) — THE TRADITIONAL ORDERING PROBLEM        */}
      {/* ========================================================= */}
      <section
        id="slide-2"
        className="scroll-mt-16 bg-[#0E1014] text-[#F8F6F2] py-20 sm:py-28 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto space-y-12 sm:space-y-16">
          <div className="max-w-3xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#F7DEC4]">
              02 · Before vs After
            </span>
            <h2 className="font-aiDisplay text-4xl sm:text-6xl lg:text-7xl text-white mt-2 leading-[1.02]">
              Lines wait. <span className="text-stone-500">Sales walk out.</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 items-stretch">
            {/* BEFORE — STATIC PDF / OTP WALLS */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              className="rounded-[32px] bg-[#16181F] border border-white/10 p-6 sm:p-10 flex flex-col justify-between gap-8"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-[0.16em] text-rose-400 font-bold">
                  Before · Legacy &amp; PDFs
                </span>
                <X className="w-5 h-5 text-rose-400" />
              </div>

              {/* Faux Blurry Pinch-to-Zoom PDF Visual */}
              <div className="rounded-2xl bg-[#1E2028] border border-white/5 p-6 space-y-3 opacity-65 select-none">
                <div className="h-3 w-28 bg-stone-600/60 rounded" />
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="h-2.5 bg-stone-700/70 rounded" />
                  <div className="h-2.5 bg-stone-700/40 rounded w-12 justify-self-end" />
                  <div className="h-2.5 bg-stone-700/70 rounded" />
                  <div className="h-2.5 bg-stone-700/40 rounded w-10 justify-self-end" />
                  <div className="h-2.5 bg-stone-700/70 rounded w-4/5" />
                  <div className="h-2.5 bg-stone-700/40 rounded w-12 justify-self-end" />
                </div>
                <div className="pt-4 text-center font-mono text-[11px] uppercase tracking-wider text-rose-300">
                  Pinch-to-Zoom · Walk to Counter · SMS OTP Login
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs sm:text-sm text-stone-400">
                <div>
                  <p className="font-display font-bold text-xl sm:text-2xl text-stone-200">3+ min</p>
                  <p>Till bottleneck</p>
                </div>
                <div>
                  <p className="font-display font-bold text-xl sm:text-2xl text-stone-200">₹0</p>
                  <p>Auto upsells</p>
                </div>
                <div>
                  <p className="font-display font-bold text-xl sm:text-2xl text-stone-200">0%</p>
                  <p>Owned CRM</p>
                </div>
              </div>
            </motion.div>

            {/* AFTER — REAL GARIX CHECKOUT SCREEN */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ delay: 0.08 }}
              className="rounded-[32px] bg-gradient-to-br from-[#231B16] to-[#14171D] border border-[#F7DEC4]/30 p-6 sm:p-10 flex flex-col justify-between gap-6"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-[0.16em] text-emerald-400 font-bold">
                  After · Garix Counter
                </span>
                <Check className="w-5 h-5 text-emerald-400" />
              </div>

              <div className="flex justify-center">
                <div className="w-56 sm:w-64">
                  <IPhoneFrame
                    dark
                    src="/pitch/checkout-upsell.png"
                    alt="Garix Checkout with AI Smart Upsells"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs sm:text-sm text-stone-300">
                <div>
                  <p className="font-display font-bold text-xl sm:text-2xl text-[#F7DEC4]">20 sec</p>
                  <p>Direct UPI pay</p>
                </div>
                <div>
                  <p className="font-display font-bold text-xl sm:text-2xl text-emerald-400">Built-In</p>
                  <p>AI pairings</p>
                </div>
                <div>
                  <p className="font-display font-bold text-xl sm:text-2xl text-white">100%</p>
                  <p>WhatsApp list</p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* SLIDE 03 (LIGHT) — MEET GARIX COUNTER (ECOSYSTEM)         */}
      {/* ========================================================= */}
      <section
        id="slide-3"
        className="scroll-mt-16 bg-[#FAF3EC] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E8D8C8]"
      >
        <div className="max-w-7xl mx-auto space-y-12 sm:space-y-16">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9E532E] font-bold">
                03 · Meet Garix Counter
              </span>
              <h2 className="font-aiDisplay text-4xl sm:text-6xl text-[#2C1A11] mt-2 leading-[1.02]">
                Counter pickup. Table dine-in.{' '}
                <span className="italic text-[#9E532E]">One system.</span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <Link
                to="/menu"
                className="px-4 py-2 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-xs font-semibold transition"
              >
                Counter QR (/menu) ↗
              </Link>
              <Link
                to="/menu?table=4"
                className="px-4 py-2 rounded-full bg-[#56321F] text-white text-xs font-semibold transition"
              >
                Table QR (?table=4) ↗
              </Link>
            </div>
          </div>

          {/* 3-STAGE REAL SCREEN FLOW */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              className="lg:col-span-4 flex flex-col items-center text-center"
            >
              <div className="w-60 sm:w-64">
                <IPhoneFrame
                  src="/pitch/hero-table.png"
                  alt="Guest scans Counter or Table #4 QR"
                />
              </div>
              <span className="mt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#9E532E] font-bold">
                1 · Guest Phone
              </span>
              <p className="font-display font-bold text-xl text-[#2C1A11] mt-1">
                Scan Counter or Table #4
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ delay: 0.08 }}
              className="lg:col-span-4 flex flex-col items-center text-center"
            >
              <BrowserFrame
                src="/pitch/kds-desktop.png"
                alt="Live Kitchen Bar Display"
                urlLabel="counter.garix.in/kitchen"
              />
              <span className="mt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#9E532E] font-bold">
                2 · Bar &amp; Kitchen
              </span>
              <p className="font-display font-bold text-xl text-[#2C1A11] mt-1">
                Instant KOT &amp; Table Bills
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ delay: 0.16 }}
              className="lg:col-span-4 flex flex-col items-center text-center"
            >
              <BrowserFrame
                src="/pitch/admin-qr.png"
                alt="Owner Admin QR Standees & Settings"
                urlLabel="counter.garix.in/admin"
              />
              <span className="mt-5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#9E532E] font-bold">
                3 · Owner Portal
              </span>
              <p className="font-display font-bold text-xl text-[#2C1A11] mt-1">
                Standees, AI Menu &amp; CSV
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* SLIDE 04 (DARK) — THE CUSTOMER EXPERIENCE (QR -> ORDER)   */}
      {/* ========================================================= */}
      <section
        id="slide-4"
        className="scroll-mt-16 bg-[#17120E] text-[#FAF3EC] py-20 sm:py-28 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* LEFT — INTERACTIVE 4-STEP CHAPTER LIST */}
            <div className="lg:col-span-6 space-y-8">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#F7DEC4]">
                  04 · The Customer Experience
                </span>
                <h2 className="font-aiDisplay text-4xl sm:text-6xl text-white mt-2 leading-[1.02]">
                  QR → Menu → AI → Paid.
                </h2>
              </div>

              <div className="divide-y divide-white/10 border-t border-b border-white/10">
                {JOURNEY_STEPS.map((item, idx) => {
                  const active = activeJourney === idx;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setActiveJourney(idx)}
                      className={`w-full text-left py-4 sm:py-5 flex items-start justify-between gap-4 transition ${
                        active ? 'opacity-100' : 'opacity-50 hover:opacity-80'
                      }`}
                    >
                      <div className="flex items-baseline gap-4">
                        <span className="font-mono text-xs font-bold text-[#F7DEC4]">
                          {item.step}
                        </span>
                        <div>
                          <p className="font-display font-bold text-xl sm:text-2xl text-white">
                            {item.title}
                          </p>
                          {active && (
                            <p className="text-sm text-[#EED7C5] mt-1">{item.caption}</p>
                          )}
                        </div>
                      </div>
                      <ArrowRight
                        className={`w-5 h-5 shrink-0 mt-1 transition-transform ${
                          active ? 'text-[#F7DEC4] translate-x-0.5' : 'text-stone-500'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 no-print">
                <Link
                  to={currentStep.route}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#F7DEC4] hover:bg-white text-[#17120E] text-xs sm:text-sm font-bold transition"
                >
                  <span>{currentStep.routeLabel}</span>
                  <ExternalLink className="w-4 h-4" />
                </Link>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous step"
                    onClick={() =>
                      setActiveJourney((v) => (v - 1 + JOURNEY_STEPS.length) % JOURNEY_STEPS.length)
                    }
                    className="w-10 h-10 rounded-full border border-white/15 flex items-center justify-center hover:bg-white/10 transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next step"
                    onClick={() => setActiveJourney((v) => (v + 1) % JOURNEY_STEPS.length)}
                    className="w-10 h-10 rounded-full border border-white/15 flex items-center justify-center hover:bg-white/10 transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT — HERO IPHONE STAGE */}
            <div className="lg:col-span-6 flex justify-center">
              <div className="w-64 sm:w-72 lg:w-80">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentStep.step}
                    initial={{ opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -12, scale: 0.98 }}
                    transition={{ duration: 0.25 }}
                  >
                    <IPhoneFrame dark src={currentStep.image} alt={currentStep.alt} />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* SLIDE 05 (LIGHT) — THE RESTAURANT EXPERIENCE (KDS+ADMIN)  */}
      {/* ========================================================= */}
      <section
        id="slide-5"
        className="scroll-mt-16 bg-[#F3E8DC] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E8D8C8]"
      >
        <div className="max-w-7xl mx-auto space-y-10 sm:space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-3xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9E532E] font-bold">
                05 · The Restaurant Experience
              </span>
              <h2 className="font-aiDisplay text-4xl sm:text-6xl text-[#2C1A11] mt-2 leading-[1.02]">
                Calmer espresso bars.{' '}
                <span className="italic text-[#9E532E]">Zero end-of-night chaos.</span>
              </h2>
            </div>

            <div className="inline-flex bg-white p-1.5 rounded-full border border-[#E8D8C8] shadow-sm self-start no-print">
              <button
                type="button"
                onClick={() => setOpsView('kitchen')}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                  opsView === 'kitchen'
                    ? 'bg-[#0E1014] text-[#F7DEC4]'
                    : 'text-[#56321F] hover:bg-[#FAF3EC]'
                }`}
              >
                Kitchen Display
              </button>
              <button
                type="button"
                onClick={() => setOpsView('admin')}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                  opsView === 'admin'
                    ? 'bg-[#56321F] text-white'
                    : 'text-[#56321F] hover:bg-[#FAF3EC]'
                }`}
              >
                Owner HQ &amp; Standees
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={opsView}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.24 }}
              className="max-w-5xl mx-auto"
            >
              <BrowserFrame
                src={opsView === 'kitchen' ? '/pitch/kds-desktop.png' : '/pitch/admin-qr.png'}
                alt={
                  opsView === 'kitchen'
                    ? 'Live Kitchen Display System at /kitchen'
                    : 'Admin Settings and QR Standee Studio at /admin'
                }
                urlLabel={
                  opsView === 'kitchen'
                    ? 'counter.garix.in/kitchen'
                    : 'counter.garix.in/admin'
                }
              />
            </motion.div>
          </AnimatePresence>

          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium text-[#56321F]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#9E532E]" /> Live batch prep tally
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#9E532E]" /> Consolidated Table Bills
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#9E532E]" /> AI Photo-to-Menu + GST CSV
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0 no-print">
              <Link
                to="/kitchen"
                className="px-4 py-2 rounded-full bg-[#0E1014] text-[#F7DEC4] text-xs font-semibold"
              >
                Open /kitchen ↗
              </Link>
              <Link
                to="/admin"
                className="px-4 py-2 rounded-full bg-white border border-[#E8D8C8] text-[#2C1A11] text-xs font-semibold"
              >
                Open /admin ↗
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* SLIDE 06 (DARK) — WHY GARIX? (4 BOLD STATEMENTS)          */}
      {/* ========================================================= */}
      <section
        id="slide-6"
        className="scroll-mt-16 bg-[#0E1014] text-white py-20 sm:py-28 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-6xl mx-auto space-y-12">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#F7DEC4]">
              06 · Why Garix
            </span>
            <h2 className="font-aiDisplay text-4xl sm:text-6xl text-white mt-2">
              Not another POS. <span className="italic text-[#F7DEC4]">A revenue engine.</span>
            </h2>
          </div>

          <div className="divide-y divide-white/10 border-t border-b border-white/10">
            {WHY_POINTS.map((pt) => (
              <div
                key={pt.num}
                className="py-7 sm:py-9 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-baseline"
              >
                <span className="md:col-span-1 font-mono text-xs text-[#F7DEC4] font-bold">
                  {pt.num}
                </span>
                <h3 className="md:col-span-5 font-display font-bold text-2xl sm:text-3xl text-white">
                  {pt.title}
                </h3>
                <p className="md:col-span-6 text-sm sm:text-lg text-stone-400">
                  {pt.contrast}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* SLIDE 07 (WARM ESPRESSO) — LET'S TRANSFORM YOUR RESTAURANT */}
      {/* ========================================================= */}
      <section
        id="slide-7"
        className="scroll-mt-16 bg-gradient-to-br from-[#56321F] via-[#3A2114] to-[#22130B] text-white py-20 sm:py-28 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-8 space-y-6">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#EED7C5]">
              <Sparkles className="w-3.5 h-3.5" /> 07 · Launch In 24 Hours
            </span>
            <h2 className="font-aiDisplay text-5xl sm:text-6xl lg:text-7xl leading-[1.0] tracking-tight">
              Let’s transform your restaurant.
            </h2>
            <p className="text-base sm:text-xl text-[#EED7C5]/90 max-w-xl">
              Try every screen live right now—or scan the QR with your phone to order like your guests will.
            </p>

            <div className="flex flex-wrap gap-3 pt-2 no-print">
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white text-[#2C1A11] hover:bg-[#FAF3EC] text-sm font-bold shadow-pill transition"
              >
                <span>Open Counter Menu</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/menu?table=4"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-sm font-bold transition"
              >
                <QrCode className="w-4 h-4" />
                <span>Open Table #4</span>
              </Link>
              <Link
                to="/kitchen"
                className="px-5 py-3.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-semibold transition"
              >
                Kitchen KDS ↗
              </Link>
              <Link
                to="/admin"
                className="px-5 py-3.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-semibold transition"
              >
                Admin Portal ↗
              </Link>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col items-center lg:items-end gap-5">
            <div className="bg-white rounded-[32px] p-6 text-center text-[#2C1A11] shadow-2xl">
              <QRCodeCanvas value={`${liveOrigin}/menu`} size={160} level="M" />
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E] font-bold mt-4">
                Scan To Test Live
              </p>
              <p className="font-display font-bold text-base mt-0.5">counter.garix.in/menu</p>
            </div>
            <CounterSealStamp className="w-20 h-20 opacity-85 hidden lg:block" iconClassName="w-9 h-9" />
          </div>
        </div>
      </section>
    </div>
  );
}

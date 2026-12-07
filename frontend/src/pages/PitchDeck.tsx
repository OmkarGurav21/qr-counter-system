import { useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCheck,
  ChefHat,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Flame,
  Layers,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  TrendingUp,
  Upload,
  UtensilsCrossed,
  X,
  Zap,
} from 'lucide-react';
import {
  CatCoffeeLogo,
  CounterSealStamp,
  GarixAiMark,
} from '../components/CafeArtwork';

interface DeckSection {
  id: string;
  num: string;
  label: string;
}

const DECK_SECTIONS: DeckSection[] = [
  { id: 'overview', num: '01', label: 'Thesis' },
  { id: 'modes', num: '02', label: 'Counter + Table' },
  { id: 'features', num: '03', label: 'Customer & AI' },
  { id: 'operations', num: '04', label: 'Kitchen & Admin' },
  { id: 'comparison', num: '05', label: 'Vs Legacy POS' },
  { id: 'roi', num: '06', label: 'Long-Term ROI' },
];

const COMPETITOR_ROWS = [
  {
    dimension: 'Guest Checkout Friction',
    pdf: 'No checkout — walk back to counter',
    petpooja: 'POS queue / heavy kiosk / clunky forms',
    dotpe: 'Mandatory OTP login & app feel',
    garix: 'Zero login, 20-sec scan-to-UPI pass',
  },
  {
    dimension: 'Menu Guidance & Upsells',
    pdf: 'Static PDF pinch-and-zoom',
    petpooja: 'Flat grid with zero guidance',
    dotpe: 'Basic search bar only',
    garix: '2s AI Spotlight + 2-4 turn Concierge + Cart Pairings',
  },
  {
    dimension: 'Counter vs Table Flexibility',
    pdf: 'Static menu link only',
    petpooja: 'Tied to paid per-terminal hardware',
    dotpe: 'Separate fragmented flows',
    garix: 'One codebase: Counter, Table (?table=N) & Hybrid',
  },
  {
    dimension: 'WhatsApp & Retention Loop',
    pdf: 'None',
    petpooja: 'Paid SMS/CRM add-ons',
    dotpe: 'Platform shares/controls audience',
    garix: 'Live Token + Ready WhatsApp alerts + 100% owner list',
  },
  {
    dimension: 'Kitchen & Accounting Ops',
    pdf: 'Verbal callouts & manual tally',
    petpooja: 'Complex desktop billing screens',
    dotpe: 'Aggregator portal reconciliation',
    garix: 'Dark KDS + Table Bills + 1-click GST CSV ledger',
  },
];

const PAIN_POINTS = [
  {
    tag: 'PDF & DRIVE QR MENUS',
    title: 'Static PDFs force guests to pinch, zoom, and still wait in line',
    detail:
      'Customers stare at tiny scanned pages, cannot tell what suits their mood, still queue up just to ask "what is good here?", and never leave their WhatsApp contact for repeat visits.',
    fix: 'Garix replaces dead PDFs with crisp dish photography, 2-second AI discovery, and instant tap-to-bag checkout.',
  },
  {
    tag: 'DOTPE & AGGREGATOR QRS',
    title: 'Forced OTP walls & marketplace branding kill impulse coffee orders',
    detail:
      'Making a thirsty customer wait for an OTP SMS to order a Rs. 295 Cappuccino creates drop-offs, while generic white-label templates erase the craft identity of your cafe.',
    fix: 'Garix opens straight into your brand aesthetic with warm espresso warmth, zero logins, and optional AI pairing prompts.',
  },
  {
    tag: 'PETPOOJA & LEGACY POS BOXES',
    title: 'Heavy desktop software designed for billing clerks, not fast modern cafes',
    detail:
      'Traditional POS suites lock teams into proprietary hardware, multi-click billing trees, expensive add-on modules for QR/WhatsApp, and fragmented counter vs dine-in tracking.',
    fix: 'Garix runs cleanly in any browser across phone, tablet, iPad, or countertop screen—Counter Pickup and Table Bills unified in one system.',
  },
  {
    tag: 'CUSTOMER OWNERSHIP',
    title: 'Renting back your own walk-in regulars from third-party apps',
    detail:
      'When ordering flows through third-party portals, repeat guests stay trapped in their ecosystem instead of your cafe’s direct WhatsApp & billing ledger.',
    fix: 'Every order naturally collects verified guest WhatsApp numbers via useful Token # & Ready notifications—zero spam, 100% owner-held.',
  },
];

const GROWTH_STAGES = [
  {
    phase: 'Day 1',
    headline: 'Queue Compression & Zero Reprints',
    points: [
      'Print 1 Counter standee or Table #1–N standees straight from /admin.',
      'Upload a photo of your existing menu; Garix AI extracts SKUs, prices & categories in seconds.',
      'Baristas stop explaining basics at the till and focus on crafting drinks faster.',
    ],
  },
  {
    phase: 'Month 1',
    headline: 'Higher Ticket Size Without Pushy Staff',
    points: [
      'Garix AI Concierge narrows cravings in 2–4 replies instead of leaving guests undecided.',
      'AI Smart Cart Upsells surface natural food pairings at the exact moment of checkout.',
      'Live Batch Prep Tally in /kitchen helps staff pull milk & pastry shots together.',
    ],
  },
  {
    phase: 'Month 3–12+',
    headline: 'Owned Guest CRM & Automated Books',
    points: [
      'Every paying guest receives an itemized WhatsApp Token pass—building a clean repeat customer ledger.',
      'Export Excel-ready CSV ledgers tagged by Counter vs Table # for friction-free GST filing.',
      'AI Daily Revenue Digest highlights top sellers, hourly rush peaks & slow-mover opportunities.',
    ],
  },
];

export default function PitchDeck() {
  const [servicePreview, setServicePreview] = useState<'counter' | 'table'>('table');
  const [aiTab, setAiTab] = useState<'spotlight' | 'chat' | 'upsell'>('spotlight');
  const [opsTab, setOpsTab] = useState<'kitchen' | 'tables' | 'admin'>('kitchen');
  const [upsellAdded, setUpsellAdded] = useState(false);
  const [kotCopied, setKotCopied] = useState(false);

  const liveOrigin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://counter.garix.in';

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const previewTotal = 375 + (upsellAdded ? 140 : 0);

  return (
    <div className="min-h-screen bg-[#FAF3EC] text-[#2C1A11] overflow-x-hidden selection:bg-[#EED7C5] selection:text-[#2C1A11]">
      {/* STICKY EDITORIAL NAVIGATION */}
      <header className="sticky top-0 z-40 bg-[#FAF3EC]/92 backdrop-blur-md border-b border-[#E8D8C8] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#56321F] text-[#FAF3EC] flex items-center justify-center shadow-sm shrink-0">
              <CatCoffeeLogo className="w-5 h-5" strokeWidth={4} />
            </span>
            <div className="min-w-0">
              <p className="font-display font-bold text-sm sm:text-base text-[#2C1A11] truncate leading-tight">
                Garix QR System
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E] truncate">
                Interactive Client Pitch Deck
              </p>
            </div>
          </div>

          {/* Desktop & Tablet Chapter Pills */}
          <nav
            aria-label="Deck chapters"
            className="hidden lg:flex items-center gap-1 bg-white/80 border border-[#E8D8C8] rounded-full px-1.5 py-1"
          >
            {DECK_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToSection(sec.id)}
                className="px-3 py-1.5 rounded-full text-xs font-medium text-[#56321F] hover:bg-[#EFE2D5] hover:text-[#2C1A11] transition whitespace-nowrap"
              >
                <span className="font-mono text-[10px] text-[#9E532E] mr-1">{sec.num}</span>
                {sec.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-xs font-semibold text-[#2C1A11] transition"
            >
              <Printer className="w-3.5 h-3.5 text-[#9E532E]" />
              <span>Save PDF</span>
            </button>
            <Link
              to="/menu"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold shadow-sm transition"
            >
              <span>Live Demo</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Mobile / Tablet Quick Jump Strip */}
        <div className="lg:hidden border-t border-[#E8D8C8]/70 bg-[#FAF3EC]/95 px-4 py-2 flex items-center gap-2 overflow-x-auto hide-scrollbar">
          {DECK_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className="px-3 py-1 rounded-full bg-white border border-[#E8D8C8] text-[11px] font-semibold text-[#56321F] whitespace-nowrap shrink-0"
            >
              {sec.num} · {sec.label}
            </button>
          ))}
        </div>
      </header>

      {/* MAIN EDITORIAL DECK FLOW */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16 space-y-16 sm:space-y-24">
        {/* SECTION 01: EXECUTIVE THESIS HERO */}
        <section id="overview" className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full bg-white border border-[#E8D8C8] px-3.5 py-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 pulse-dot" />
              <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#56321F] font-semibold">
                Live Production System · Zero App Download · 0% Commission
              </span>
            </div>

            <h1 className="font-aiDisplay text-4xl sm:text-5xl lg:text-6xl text-[#2C1A11] leading-[1.06] tracking-tight">
              Turn every walk-in &amp; table scan into a{' '}
              <span className="italic text-[#9E532E]">20-second order</span> and an owned WhatsApp guest.
            </h1>

            <p className="text-base sm:text-lg text-[#56321F]/90 max-w-2xl leading-relaxed">
              Most cafés suffer between static PDF QRs that never upsell and bloated legacy POS terminals built for slow billing desks.{' '}
              <strong className="font-semibold text-[#2C1A11]">Garix QR</strong> unifies an AI Barista Concierge, instant UPI Checkout, Counter + Table # QR routing, a live Dark-Mode Kitchen Display, and automated WhatsApp alerts inside one fast web link.
            </p>

            {/* Primary Live Route Pills */}
            <div className="flex flex-wrap items-center gap-3 pt-1 no-print">
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#56321F] hover:bg-[#2C1A11] text-white text-sm font-semibold shadow-pill transition"
              >
                <span>Open Counter Demo</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/menu?table=4"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-sm font-semibold shadow-sm transition"
              >
                <QrCode className="w-4 h-4" />
                <span>Try Table #4 QR</span>
              </Link>
              <Link
                to="/kitchen"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#2C1A11] text-sm font-semibold transition"
              >
                <ChefHat className="w-4 h-4 text-[#9E532E]" />
                <span>Kitchen KDS</span>
              </Link>
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#2C1A11] text-sm font-semibold transition"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#9E532E]" />
                <span>Admin Portal</span>
              </Link>
            </div>

            {/* 4 Key Commercial Pillars */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {[
                { k: '~20 sec', v: 'Scan-to-pay checkout' },
                { k: '2–4 turns', v: 'Max AI chat to order' },
                { k: '1 Link', v: 'Counter + Table modes' },
                { k: '100%', v: 'Guest WhatsApp owned' },
              ].map((stat) => (
                <div
                  key={stat.k}
                  className="bg-white/90 border border-[#E8D8C8] rounded-2xl p-3.5 shadow-card"
                >
                  <p className="font-display font-bold text-xl sm:text-2xl text-[#9E532E] font-tabular">
                    {stat.k}
                  </p>
                  <p className="text-xs text-[#56321F] font-medium mt-0.5">{stat.v}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Live Interactive Architecture Card + Real Scannable QR */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-[32px] border border-[#E8D8C8] shadow-crevio overflow-hidden">
              <div className="bg-gradient-to-br from-[#56321F] to-[#2C1A11] text-white p-6 flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#EED7C5]">
                    Scan On Your Phone Right Now
                  </span>
                  <h2 className="font-display font-bold text-2xl mt-1">Four Live Surfaces</h2>
                  <p className="text-xs text-[#EED7C5]/85 mt-1">
                    Scan the QR with your camera or click any live route below to inspect in real time.
                  </p>
                </div>
                <div className="p-2.5 bg-white rounded-2xl shadow-sm shrink-0">
                  <QRCodeCanvas value={`${liveOrigin}/menu`} size={84} level="M" />
                </div>
              </div>

              <div className="p-5 space-y-2.5">
                {[
                  {
                    route: '/menu',
                    title: 'Customer Counter Ordering',
                    desc: 'Welcome Hero, Garix AI Spotlight, Popup Customizer & Token Pass',
                    badge: 'Guest App',
                    color: 'bg-[#FAF3EC] text-[#9E532E] border-[#E8D8C8]',
                  },
                  {
                    route: '/menu?table=4',
                    title: 'Table-Wise Dine-In Mode',
                    desc: 'Auto-binds Table #4 through cart, checkout, receipt & kitchen KDS',
                    badge: 'Table #4',
                    color: 'bg-amber-50 text-[#9E532E] border-amber-200',
                  },
                  {
                    route: '/kitchen',
                    title: 'Kitchen Bar Display & Table Bills',
                    desc: 'Live KOT cards, batch prep tally, shorthand modifiers & Table settle',
                    badge: 'Bar KDS',
                    color: 'bg-[#0E1014] text-[#F7DEC4] border-[#2C1A11]',
                  },
                  {
                    route: '/admin',
                    title: 'Owner Admin Command Center',
                    desc: 'AI Menu Photo Scanner, QR Standees, CSV GST Ledger & AI Digest',
                    badge: 'Owner HQ',
                    color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                  },
                ].map((surface) => (
                  <Link
                    key={surface.route}
                    to={surface.route}
                    className="group flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-[#E8D8C8] hover:border-[#9E532E] hover:bg-[#FAF3EC]/60 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[10px] font-bold uppercase tracking-[0.12em] px-2 py-0.5 rounded-full border ${surface.color}`}
                        >
                          {surface.badge}
                        </span>
                        <span className="font-mono text-[11px] text-[#7D6657] truncate">
                          {surface.route}
                        </span>
                      </div>
                      <p className="font-semibold text-sm text-[#2C1A11] mt-1">{surface.title}</p>
                      <p className="text-xs text-[#7D6657] line-clamp-1">{surface.desc}</p>
                    </div>
                    <ExternalLink className="w-4 h-4 text-[#9E532E] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 02: DUAL-MODE ARCHITECTURE & THOUGHT PROCESS */}
        <section id="modes" className="scroll-mt-28 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
                02 · Core Architecture &amp; Thought Process
              </span>
              <h2 className="font-aiDisplay text-3xl sm:text-4xl text-[#2C1A11] mt-1.5">
                Why we built ONE unified engine for Counter Pickup &amp; Table Dine-In
              </h2>
              <p className="text-sm sm:text-base text-[#56321F]/90 mt-2 leading-relaxed">
                Most cafés start with a single countertop standee, add outdoor seating 6 months later, or serve tables at night and takeaway coffee in the morning. Instead of forcing two separate apps, our system switches seamlessly using URL query binding (<code className="font-mono text-xs bg-white px-1.5 py-0.5 rounded border border-[#E8D8C8]">?table=4</code>) and Admin Service Modes.
              </p>
            </div>

            {/* Interactive Mode Toggle */}
            <div className="inline-flex bg-white p-1.5 rounded-full border border-[#E8D8C8] shadow-sm self-start shrink-0">
              <button
                type="button"
                onClick={() => setServicePreview('counter')}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                  servicePreview === 'counter'
                    ? 'bg-[#56321F] text-white shadow-sm'
                    : 'text-[#56321F] hover:bg-[#FAF3EC]'
                }`}
              >
                Counter Pickup Mode
              </button>
              <button
                type="button"
                onClick={() => setServicePreview('table')}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                  servicePreview === 'table'
                    ? 'bg-[#9E532E] text-white shadow-sm'
                    : 'text-[#56321F] hover:bg-[#FAF3EC]'
                }`}
              >
                Table Dine-In (?table=4)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Explanation Cards */}
            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  icon: Layers,
                  title: '3 Service Modes From Admin',
                  body: 'Switch the whole outlet between Counter Pickup Only, Table Dine-In Only, or Hybrid (Counter + Tables simultaneously) without touching code.',
                  linkTo: '/admin',
                  linkText: 'Configure in Admin',
                },
                {
                  icon: QrCode,
                  title: 'Zero-Confusion Table Binding',
                  body: 'Scanning Table #4 stores Table #4 in the guest session cleanly through browsing, cart edits, UPI payment, and receipt.',
                  linkTo: '/menu?table=4',
                  linkText: 'Test ?table=4 Live',
                },
                {
                  icon: Clock,
                  title: 'Live Token # + Queue ETA',
                  body: 'Every paid order gets an incremental daily Token (#101, #102…) and a dynamic wait estimate computed from active kitchen load.',
                  linkTo: '/menu',
                  linkText: 'View Counter Pass',
                },
                {
                  icon: MessageCircle,
                  title: 'Mode-Aware WhatsApp Alerts',
                  body: 'Counter guests receive "Collect at Counter"; Table guests receive "Bringing order to Table #4!"—eliminating manual announcements.',
                  linkTo: '/kitchen',
                  linkText: 'See Ready Trigger',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="bg-white rounded-3xl p-5 border border-[#E8D8C8] shadow-card flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="w-10 h-10 rounded-2xl bg-[#FAF3EC] border border-[#E8D8C8] flex items-center justify-center text-[#9E532E] mb-3.5">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="font-display font-bold text-lg text-[#2C1A11]">{card.title}</h3>
                      <p className="text-xs sm:text-sm text-[#7D6657] mt-1.5 leading-relaxed">
                        {card.body}
                      </p>
                    </div>
                    <Link
                      to={card.linkTo}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9E532E] hover:text-[#2C1A11] transition no-print"
                    >
                      <span>{card.linkText}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>

            {/* Live Mode Simulator Preview */}
            <div className="lg:col-span-6 bg-[#2C1A11] rounded-[32px] p-5 sm:p-7 text-white flex flex-col justify-between shadow-crevio">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/10">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#EED7C5]">
                  Live UI State Preview ·{' '}
                  {servicePreview === 'table' ? 'Scanned Table #4 QR' : 'Scanned Counter QR'}
                </span>
                <Link
                  to={servicePreview === 'table' ? '/menu?table=4' : '/menu'}
                  className="font-mono text-[11px] text-[#F7DEC4] underline underline-offset-4 hover:text-white no-print"
                >
                  Open {servicePreview === 'table' ? '/menu?table=4' : '/menu'} ↗
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-5">
                {/* Simulated Mobile Header + Checkout Card */}
                <div className="bg-[#FAF3EC] text-[#2C1A11] rounded-3xl p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-[#56321F] text-white flex items-center justify-center shrink-0">
                        <CatCoffeeLogo className="w-3.5 h-3.5" strokeWidth={4} />
                      </span>
                      <span className="font-display font-bold text-xs truncate">Garix Brew</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {servicePreview === 'table' && (
                        <span className="rounded-full bg-[#56321F] text-[#FAF3EC] px-2 py-0.5 text-[10px] font-mono font-bold">
                          Table #4
                        </span>
                      )}
                      <span className="rounded-full bg-white border border-[#E8D8C8] px-2 py-0.5 text-[10px] font-semibold">
                        ~4m
                      </span>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl p-3 border border-[#E8D8C8] space-y-2">
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#9E532E] block">
                      {servicePreview === 'table' ? 'Table #4 Order' : 'Express Counter Checkout'}
                    </span>
                    <div className="flex justify-between text-xs font-semibold">
                      <span>2× Cappuccino (Oat Milk)</span>
                      <span className="font-mono">₹590</span>
                    </div>
                    <div className="pt-2 border-t border-[#F2E7DC]">
                      <div className="w-full py-2 rounded-full bg-[#9E532E] text-white text-[11px] font-bold text-center">
                        {servicePreview === 'table'
                          ? 'Pay ₹590 · Serve Table #4'
                          : 'Pay ₹590 & Get Token'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Simulated Live Token Card + WhatsApp Alert */}
                <div className="space-y-3">
                  <div className="rounded-3xl overflow-hidden bg-white text-[#2C1A11]">
                    <div className="bg-emerald-600 text-white px-4 py-4 text-center">
                      <span className="font-mono text-[9px] uppercase tracking-[0.18em] opacity-85">
                        Daily Pickup Token · Live
                      </span>
                      <p className="font-display font-bold text-4xl leading-none mt-1 font-tabular">
                        #104
                      </p>
                      {servicePreview === 'table' && (
                        <span className="inline-block mt-2 rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[10px] font-bold">
                          TABLE #4
                        </span>
                      )}
                      <p className="text-[11px] font-medium mt-1.5 opacity-95">
                        {servicePreview === 'table'
                          ? 'Ready now — bringing to Table #4!'
                          : 'Ready now — please collect at the counter!'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#0B141A] border border-white/10 p-3 text-[11px] text-emerald-100 space-y-1">
                    <div className="flex items-center gap-1.5 text-emerald-400 font-mono text-[9px] uppercase tracking-wider font-bold">
                      <MessageCircle className="w-3 h-3" />
                      Auto WhatsApp Dispatched
                    </div>
                    <p className="leading-snug text-stone-200">
                      {servicePreview === 'table'
                        ? 'Hi Aarav! Order #104 is ready now — our barista is bringing it to Table #4.'
                        : 'Hi Aarav! Token #104 is ready — please collect fresh from our pickup counter!'}
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#EED7C5]/80">
                Toggle above to see how one customer component adapts automatically across{' '}
                <strong className="text-white">Counter Standee</strong> and{' '}
                <strong className="text-white">Table Standee</strong> deployments.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 03: EVERY CUSTOMER & AI FEATURE + THOUGHT PROCESS + LIVE VISUAL INSTANCES */}
        <section id="features" className="scroll-mt-28 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
                03 · Every Feature Explained With Live Instances
              </span>
              <h2 className="font-aiDisplay text-3xl sm:text-4xl text-[#2C1A11] mt-1.5">
                Designed around guest psychology: Scan → Understand → Order Fast
              </h2>
              <p className="text-sm sm:text-base text-[#56321F]/90 mt-2 leading-relaxed">
                Every UX decision intentionally removes friction—we capped AI chatter at 2–4 turns, moved drink modifiers into 1-tap popups, and placed checkout pairings right above Pay.
              </p>
            </div>

            <div className="inline-flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl sm:rounded-full border border-[#E8D8C8] shadow-sm self-start no-print">
              {[
                { id: 'spotlight', label: '2s AI Spotlight' },
                { id: 'chat', label: '2–4 Turn Concierge' },
                { id: 'upsell', label: 'Popup + Cart Upsell' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAiTab(t.id as 'spotlight' | 'chat' | 'upsell')}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold transition ${
                    aiTab === t.id
                      ? 'bg-[#9E532E] text-white'
                      : 'text-[#56321F] hover:bg-[#FAF3EC]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Feature Spotlight Deck */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center bg-white rounded-[32px] p-5 sm:p-8 border border-[#E8D8C8] shadow-crevio">
            <div className="lg:col-span-6 space-y-5">
              {aiTab === 'spotlight' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] px-3 py-1 rounded-full bg-[#FAF3EC] border border-[#E8D8C8] text-[#9E532E] font-bold">
                    <Sparkles className="w-3.5 h-3.5" /> Feature A · First-Visit AI Spotlight
                  </span>
                  <h3 className="font-aiDisplay text-3xl text-[#2C1A11]">
                    Communicates value in 2 seconds with zero reading effort
                  </h3>
                  <div className="space-y-3 text-sm text-[#56321F] leading-relaxed">
                    <p>
                      <strong className="text-[#2C1A11]">What it does:</strong> Greets visitors on page load with 3 compact interactive intent tiles (<em>Find Dishes</em>, <em>Filter by Mood</em>, <em>Get Recommendations</em>) that prefill the prompt bar instead of sending robotic messages on their behalf.
                    </p>
                    <p>
                      <strong className="text-[#2C1A11]">Thought process:</strong> Customers refuse to read paragraphs on a QR menu. Removing walls of text and making tiles prefill natural prompts converts curious scanners into engaged buyers immediately.
                    </p>
                  </div>
                </>
              )}

              {aiTab === 'chat' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] px-3 py-1 rounded-full bg-[#FAF3EC] border border-[#E8D8C8] text-[#9E532E] font-bold">
                    <Zap className="w-3.5 h-3.5" /> Feature B · Fast 2–4 Turn Barista Concierge + Instant Search
                  </span>
                  <h3 className="font-aiDisplay text-3xl text-[#2C1A11]">
                    Helpful like a real barista, calibrated never to stall checkout
                  </h3>
                  <div className="space-y-3 text-sm text-[#56321F] leading-relaxed">
                    <p>
                      <strong className="text-[#2C1A11]">What it does:</strong> Live global typing matches menu SKUs instantly while conversational queries go to Garix AI, which asks 1–2 targeted questions and surfaces tappable product cards with one-tap <code className="font-mono text-xs bg-[#FAF3EC] px-1 rounded">+ Add</code> buttons.
                    </p>
                    <p>
                      <strong className="text-[#2C1A11]">Thought process:</strong> Unbounded chatbots waste 8 turns discussing milk foam while table turnover stalls. Capping AI discovery at 2–4 turns keeps guests moving rapidly toward placing a paid order.
                    </p>
                  </div>
                </>
              )}

              {aiTab === 'upsell' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] px-3 py-1 rounded-full bg-[#FAF3EC] border border-[#E8D8C8] text-[#9E532E] font-bold">
                    <TrendingUp className="w-3.5 h-3.5" /> Feature C · 1-Tap Popup Customizer + AI Smart Upsells
                  </span>
                  <h3 className="font-aiDisplay text-3xl text-[#2C1A11]">
                    Lifts average order value organically at the checkout gate
                  </h3>
                  <div className="space-y-3 text-sm text-[#56321F] leading-relaxed">
                    <p>
                      <strong className="text-[#2C1A11]">What it does:</strong> Dish popups capture Milk, Roast, Spice, or Sugar choices visually with one tap. Right inside checkout, Garix AI checks the bag and pitches high-margin food pairings (generated by AI in <code className="font-mono text-xs">/admin</code>).
                    </p>
                    <p>
                      <strong className="text-[#2C1A11]">Thought process:</strong> Baristas forget to upsell during rush hours. Garix remembers 100% of the time without feeling pushy—adding pastries &amp; sides right when wallets are open.
                    </p>
                  </div>
                </>
              )}

              <div className="pt-1 flex flex-wrap gap-3 no-print">
                <Link
                  to="/menu"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#56321F] hover:bg-[#2C1A11] text-white text-xs font-semibold transition"
                >
                  <span>Try Live In Customer Menu</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Live Miniature Interactive UI Instance */}
            <div className="lg:col-span-6">
              {aiTab === 'spotlight' && (
                <div className="rounded-[28px] bg-gradient-to-b from-[#FAF3EC] to-[#F3E1D0] border border-[#E8D8C8] p-5 sm:p-6 text-center space-y-4 shadow-card">
                  <div className="w-12 h-12 rounded-full bg-white border border-[#E8D8C8] mx-auto flex items-center justify-center shadow-sm">
                    <GarixAiMark className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="font-aiDisplay text-2xl text-[#2C1A11]">Garix AI</h4>
                    <p className="font-aiSans italic text-xs text-[#7D6657]">
                      Your AI menu assistant
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { icon: UtensilsCrossed, label: 'Find Dishes' },
                      { icon: SlidersHorizontal, label: 'Filter by Mood' },
                      { icon: Sparkles, label: 'Get Recommendations' },
                    ].map((tile) => {
                      const TileIcon = tile.icon;
                      return (
                        <div
                          key={tile.label}
                          className="bg-white/95 border border-[#E8D8C8] rounded-2xl p-2.5 text-center shadow-sm"
                        >
                          <TileIcon className="w-4 h-4 text-[#9E532E] mx-auto mb-1" />
                          <p className="font-aiSans text-[11px] font-semibold text-[#2C1A11] leading-tight">
                            {tile.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                  <div className="bg-white rounded-full border border-[#E8D8C8] px-3 py-2 flex items-center justify-between text-xs text-[#7D6657]">
                    <span>What are you craving today?</span>
                    <span className="w-6 h-6 rounded-full bg-[#9E532E] text-white flex items-center justify-center">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#56321F] to-[#9E532E] text-white font-aiSans text-xs font-bold tracking-wider uppercase shadow-sm ai-glare-btn">
                    <Sparkles className="w-3.5 h-3.5" />
                    Ask Garix AI →
                  </div>
                </div>
              )}

              {aiTab === 'chat' && (
                <div className="rounded-[28px] bg-[#FAF3EC] border border-[#E8D8C8] p-4 sm:p-5 space-y-3 shadow-card">
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#E8D8C8]">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-white border border-[#E8D8C8] flex items-center justify-center">
                        <GarixAiMark className="w-4 h-4" />
                      </span>
                      <span className="font-display font-bold text-xs text-[#2C1A11]">Garix AI</span>
                      <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded-full bg-white border border-[#E8D8C8] text-[#9E532E]">
                        CONCIERGE
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[#7D6657]">Turn 2 of 3</span>
                  </div>

                  <div className="flex justify-end">
                    <span className="bg-[#2C1A11] text-white text-xs px-3.5 py-2 rounded-2xl rounded-tr-sm">
                      im working &amp; feeling sleepy
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-6 h-6 rounded-full bg-white border border-[#E8D8C8] flex items-center justify-center shrink-0">
                      <GarixAiMark className="w-3.5 h-3.5" />
                    </span>
                    <div className="bg-[#F2E5D8] text-[#2C1A11] text-xs px-3.5 py-2.5 rounded-2xl rounded-tl-sm">
                      Strong hot coffee to wake up, or something cold &amp; crisp for focus?
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <span className="bg-[#2C1A11] text-white text-xs px-3.5 py-2 rounded-2xl rounded-tr-sm">
                      Hot &amp; chocolatey
                    </span>
                  </div>

                  {/* Product Card Match */}
                  <div className="bg-white rounded-2xl p-3 border border-[#E8D8C8] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src="/images/hot-chocolate.jpg"
                        alt="Signature Hot Chocolate"
                        className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#EFE2D5]"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-xs text-[#2C1A11] truncate">
                          Signature Hot Chocolate ↗
                        </p>
                        <p className="text-[11px] text-[#7D6657] truncate">
                          Rich Belgian cocoa · ₹375
                        </p>
                      </div>
                    </div>
                    <Link
                      to="/menu"
                      className="px-3 py-1.5 rounded-full bg-[#9E532E] text-white text-[11px] font-semibold shrink-0 no-print"
                    >
                      + Add
                    </Link>
                  </div>
                </div>
              )}

              {aiTab === 'upsell' && (
                <div className="rounded-[28px] bg-[#FAF3EC] border border-[#E8D8C8] p-4 sm:p-5 space-y-3 shadow-card">
                  <div className="bg-white rounded-2xl p-3 border border-[#E8D8C8] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src="/images/hot-chocolate.jpg"
                          alt="Signature Hot Chocolate"
                          className="w-9 h-9 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#2C1A11] truncate">
                            Signature Hot Chocolate
                          </p>
                          <p className="text-[10px] text-[#9E532E]">Oat Milk · Less Sugar</p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold">₹375</span>
                    </div>

                    {upsellAdded && (
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F2E7DC]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src="/images/butter-croissant.jpg"
                            alt="French Butter Croissant"
                            className="w-9 h-9 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#2C1A11] truncate">
                              French Butter Croissant
                            </p>
                            <p className="text-[10px] text-emerald-700 font-medium">
                              Added via AI Pairing
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-bold">₹140</span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#F2E7DC] flex justify-between text-xs font-bold">
                      <span>Total Payable</span>
                      <span className="font-mono text-[#9E532E]">₹{previewTotal}</span>
                    </div>
                  </div>

                  {/* Interactive AI Upsell Card */}
                  <div className="ai-glare-card border border-[#DFB995] rounded-2xl p-3.5">
                    <div className="relative z-10 space-y-2">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] font-bold text-[#56321F]">
                        <Sparkles className="w-3.5 h-3.5 text-[#9E532E]" />
                        Pairs Best With Your Bag · Garix AI
                      </div>
                      <div className="bg-white rounded-xl p-2.5 border border-[#E8D8C8] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src="/images/butter-croissant.jpg"
                            alt="French Butter Croissant"
                            className="w-9 h-9 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#2C1A11] truncate">
                              French Butter Croissant · ₹140
                            </p>
                            <p className="text-[10px] text-[#7D6657] truncate">
                              Warm flaky butter pastry pairs cleanly
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setUpsellAdded((v) => !v)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 flex items-center gap-1 transition ${
                            upsellAdded
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#9E532E] text-white hover:bg-[#864423]'
                          }`}
                        >
                          {upsellAdded ? (
                            <>
                              <Check className="w-3 h-3" /> Added
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" /> Add
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Supporting Bento Row for Bottom Dock + Dish Customization + Shareable Tracking */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                icon: Smartphone,
                title: 'Thumb-Zone Bottom Dock',
                text: 'Sticky 3-pill dock keeps Orders, Garix AI, and Categories under one thumb without burying items in hamburger drawers.',
                route: '/menu',
                cta: 'See Bottom Dock',
              },
              {
                icon: SlidersHorizontal,
                title: '1-Tap Dish Popup Modifiers',
                text: 'Oat Milk, Sugar levels, Ice, and Cheese upgrades live in one clean sheet—so AI chats never bloat into lengthy modifier interviews.',
                route: '/menu',
                cta: 'Inspect Dish Sheet',
              },
              {
                icon: ShieldCheck,
                title: 'Zero-App Order Tracking',
                text: 'Every receipt includes a live Token Tracker Pass & shareable order URL with sound chimes, auto-sync, and WhatsApp completion pings.',
                route: '/menu',
                cta: 'Check Order Flow',
              },
            ].map((bento) => {
              const BIcon = bento.icon;
              return (
                <div
                  key={bento.title}
                  className="bg-white rounded-3xl p-5 border border-[#E8D8C8] shadow-card flex flex-col justify-between gap-3"
                >
                  <div>
                    <BIcon className="w-5 h-5 text-[#9E532E] mb-3" />
                    <h3 className="font-display font-bold text-lg text-[#2C1A11]">{bento.title}</h3>
                    <p className="text-xs sm:text-sm text-[#7D6657] mt-1.5 leading-relaxed">
                      {bento.text}
                    </p>
                  </div>
                  <Link
                    to={bento.route}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#9E532E] hover:text-[#2C1A11] no-print"
                  >
                    <span>{bento.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 04: DARK KDS KITCHEN + ADMIN HQ */}
        <section id="operations" className="scroll-mt-28 rounded-[36px] bg-[#0E1014] text-[#F8F6F2] p-5 sm:p-8 lg:p-10 shadow-crevio space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F7DEC4] font-bold">
                04 · Back-of-House Operations
              </span>
              <h2 className="font-aiDisplay text-3xl sm:text-4xl text-white mt-1.5">
                Built for speed behind the espresso bar &amp; clarity at closing time
              </h2>
              <p className="text-sm sm:text-base text-stone-300 mt-2 leading-relaxed">
                Your baristas get a high-contrast dark display designed for steam &amp; glare; managers get AI menu imports, instant printable QR standees, WhatsApp outbox monitoring, and GST-ready CSV books.
              </p>
            </div>

            <div className="inline-flex flex-wrap gap-1.5 bg-[#171920] p-1.5 rounded-2xl sm:rounded-full border border-white/10 self-start no-print">
              {[
                { id: 'kitchen', label: 'Kitchen KOT' },
                { id: 'tables', label: 'Table Bills' },
                { id: 'admin', label: 'Admin Command HQ' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOpsTab(tab.id as 'kitchen' | 'tables' | 'admin')}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold transition ${
                    opsTab === tab.id
                      ? 'bg-[#F7DEC4] text-[#17171A]'
                      : 'text-stone-300 hover:bg-white/5'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {opsTab === 'kitchen' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 space-y-4">
                <h3 className="font-display font-bold text-2xl text-[#F7DEC4]">
                  Live Dark Kitchen Display (/kitchen)
                </h3>
                <ul className="space-y-3 text-sm text-stone-300">
                  <li className="flex items-start gap-2.5">
                    <Flame className="w-4 h-4 text-[#F7DEC4] shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Live Prep Tally Bar:</strong> Aggregates duplicate drinks across all active queued orders (e.g. <em>Cappuccino ×4</em>) so baristas batch-steam efficiently.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Barista Shorthand Tags:</strong> Condenses long customer preferences into crisp badges (<em>OAT MILK · EXTRA HOT · RUSH</em>) with 1-tap KOT clipboard copy.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">One-Tap Ready + WhatsApp Dispatch:</strong> Tapping Ready plays audio chime status and triggers WhatsApp instantly.
                    </span>
                  </li>
                </ul>
                <Link
                  to="/kitchen"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F7DEC4] hover:bg-white text-[#17171A] text-xs font-bold transition no-print"
                >
                  <span>Open Live /kitchen Display</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>

              {/* Miniature KDS Ticket Card */}
              <div className="lg:col-span-7 space-y-3">
                <div className="bg-[#171920] border border-white/10 rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#F7DEC4] font-bold">
                    Batch Prep Tally:
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 font-mono text-stone-200">
                    3× Signature Hot Chocolate
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 font-mono text-stone-200">
                    2× Butter Croissant
                  </span>
                </div>

                <div className="bg-[#171920] border border-[#F7DEC4]/50 rounded-[28px] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full font-bold bg-amber-300 text-[#0E1014]">
                          PREPARING
                        </span>
                        <span className="text-[10px] font-mono uppercase tracking-[0.12em] px-2.5 py-0.5 rounded-full font-bold bg-white text-[#17171A]">
                          TABLE #4
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2.5 mt-2">
                        <span className="font-display font-extrabold text-4xl text-white font-tabular">
                          #104
                        </span>
                        <span className="text-base font-semibold text-stone-200">Aarav</span>
                      </div>
                    </div>
                    <span className="font-mono text-xs bg-white/5 text-stone-300 px-2.5 py-1 rounded-full">
                      2m ago · ₹515
                    </span>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span>
                        Signature Hot Chocolate{' '}
                        <span className="font-mono text-[10px] text-stone-500">GRX-013</span>
                      </span>
                      <span className="font-mono font-bold text-[#F7DEC4] bg-[#F7DEC4]/10 px-2 py-0.5 rounded-full text-xs">
                        ×1
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>
                        French Butter Croissant{' '}
                        <span className="font-mono text-[10px] text-stone-500">GRX-021</span>
                      </span>
                      <span className="font-mono font-bold text-[#F7DEC4] bg-[#F7DEC4]/10 px-2 py-0.5 rounded-full text-xs">
                        ×1
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {['OAT MILK', 'LESS SUGAR', 'RUSH'].map((t) => (
                      <span
                        key={t}
                        className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                          t === 'RUSH'
                            ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                            : 'bg-[#F7DEC4]/15 text-[#F7DEC4] border border-[#F7DEC4]/30'
                        }`}
                      >
                        {t}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setKotCopied(true);
                        setTimeout(() => setKotCopied(false), 1500);
                      }}
                      className="px-3.5 py-2.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold flex items-center gap-1.5"
                    >
                      {kotCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {kotCopied ? 'KOT Copied' : 'Copy KOT'}
                    </button>
                    <div className="flex-1 py-2.5 px-4 rounded-full bg-emerald-400 text-[#17171A] font-display font-bold text-xs sm:text-sm text-center">
                      Mark Ready &amp; Alert WhatsApp
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {opsTab === 'tables' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 space-y-4">
                <h3 className="font-display font-bold text-2xl text-[#F7DEC4]">
                  Consolidated Table Bills (/kitchen)
                </h3>
                <p className="text-sm text-stone-300 leading-relaxed">
                  Groups seated at Table #4 often order coffee first, pastries 15 minutes later, and cold brew after that. Instead of hunting scattered tokens at closeout, the <strong className="text-white">Table Bills</strong> tab automatically merges all open rounds per table into one clear bill.
                </p>
                <p className="text-sm text-stone-300 leading-relaxed">
                  One tap on <strong className="text-emerald-400">Settle &amp; Clear Table #4</strong> marks every round completed and syncs all kitchen screens immediately.
                </p>
                <Link
                  to="/kitchen"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F7DEC4] hover:bg-white text-[#17171A] text-xs font-bold transition no-print"
                >
                  <span>Try Table Bills Tab</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="lg:col-span-7">
                <div className="bg-[#0E2419] border border-emerald-500/60 rounded-[28px] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                    <div>
                      <span className="inline-block text-[10px] font-mono uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full font-bold bg-[#F7DEC4] text-[#17171A]">
                        2 ORDERS · #101, #104
                      </span>
                      <div className="flex items-baseline gap-2.5 mt-2">
                        <span className="font-display font-extrabold text-3xl text-white">
                          Table #4
                        </span>
                        <span className="text-sm text-stone-300">Aarav, Diya</span>
                      </div>
                    </div>
                    <p className="font-mono font-bold text-xl text-[#F7DEC4]">₹935</p>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>2× Cappuccino</span>
                      <span className="font-mono text-stone-300">₹590</span>
                    </div>
                    <div className="flex justify-between">
                      <span>1× Peri Peri Paneer Panini</span>
                      <span className="font-mono text-stone-300">₹345</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-stone-300">Q:0 · P:0 · R:2</span>
                    <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-400 text-[#17171A] font-display font-bold text-xs sm:text-sm">
                      <CheckCheck className="w-4 h-4" />
                      Settle &amp; Clear Table #4
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {opsTab === 'admin' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  icon: Upload,
                  title: 'AI Menu Photo-to-Catalog',
                  desc: 'Snap or upload a photo of a printed café menu (or paste messy WhatsApp text). Gemini AI extracts items, descriptions, categories, veg badges, and SKU prices in one batch.',
                },
                {
                  icon: Sparkles,
                  title: '1-Click AI Pairings & Copy',
                  desc: 'Click one button to auto-generate savory/sweet checkout upsell pitches for every drink across your catalog.',
                },
                {
                  icon: QrCode,
                  title: 'Instant Counter & Table Standees',
                  desc: 'Generates high-DPI PNG & print-ready Counter standees plus Table #1 to #50 QR cards with ?table=N pre-encoded.',
                },
                {
                  icon: FileSpreadsheet,
                  title: 'Excel CSV & JSON Accounting Feed',
                  desc: 'Filter date ranges, attach GST/staff notes, inspect itemized inventory consumption, and export CSV tagged with service_target (Counter vs Table #).',
                },
                {
                  icon: BarChart3,
                  title: 'AI Daily Revenue Digest',
                  desc: 'Generates a sharp daily management summary (revenue, token count, peak items) and sends it directly to the owner on WhatsApp.',
                },
                {
                  icon: MessageCircle,
                  title: 'WhatsApp Outbox & Bridge Status',
                  desc: 'Inspect every delivered receipt and ready notification in real time, supporting Meta Cloud API and webhook/WhatsApp Web fallback.',
                },
              ].map((feat) => {
                const FIcon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="bg-[#171920] border border-white/10 rounded-3xl p-5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <FIcon className="w-5 h-5 text-[#F7DEC4] mb-3" />
                      <h3 className="font-display font-bold text-lg text-white">{feat.title}</h3>
                      <p className="text-xs sm:text-sm text-stone-300 mt-1.5 leading-relaxed">
                        {feat.desc}
                      </p>
                    </div>
                    <Link
                      to="/admin"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#F7DEC4] hover:text-white no-print"
                    >
                      <span>Inspect in /admin</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SECTION 05: COMPETITIVE COMPARISON VS PETPOOJA, DOTPE & STATIC PDFS */}
        <section id="comparison" className="scroll-mt-28 space-y-8">
          <div className="max-w-3xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
              05 · Why Legacy Tools Leak Revenue
            </span>
            <h2 className="font-aiDisplay text-3xl sm:text-4xl text-[#2C1A11] mt-1.5">
              How Garix QR compares to PetPooja, DotPe &amp; PDF menus
            </h2>
            <p className="text-sm sm:text-base text-[#56321F]/90 mt-2 leading-relaxed">
              Legacy software treats QR ordering as a clunky afterthought—forcing either PDF eye-strain, annoying phone OTP walls, or pricey hardware add-ons.
            </p>
          </div>

          {/* Desktop / Tablet Matrix */}
          <div className="hidden md:block bg-white rounded-[32px] border border-[#E8D8C8] shadow-crevio overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E8D8C8] bg-[#FAF3EC]">
                    <th className="py-4 px-5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#7D6657]">
                      Capability
                    </th>
                    <th className="py-4 px-4 text-xs font-semibold text-[#7D6657]">Static PDF QR</th>
                    <th className="py-4 px-4 text-xs font-semibold text-[#7D6657]">PetPooja / Legacy POS</th>
                    <th className="py-4 px-4 text-xs font-semibold text-[#7D6657]">DotPe / Aggregators</th>
                    <th className="py-4 px-5 text-sm font-display font-bold text-[#2C1A11] bg-[#F4E3D4]/70">
                      Garix Unified QR
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE3D7] text-xs sm:text-sm">
                  {COMPETITOR_ROWS.map((row) => (
                    <tr key={row.dimension}>
                      <td className="py-4 px-5 font-semibold text-[#2C1A11]">{row.dimension}</td>
                      <td className="py-4 px-4 text-[#7D6657]">{row.pdf}</td>
                      <td className="py-4 px-4 text-[#7D6657]">{row.petpooja}</td>
                      <td className="py-4 px-4 text-[#7D6657]">{row.dotpe}</td>
                      <td className="py-4 px-5 font-semibold text-[#2C1A11] bg-[#F4E3D4]/40">
                        <span className="inline-flex items-start gap-1.5">
                          <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          <span>{row.garix}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Stacked Comparison Cards */}
          <div className="md:hidden space-y-3">
            {COMPETITOR_ROWS.map((row) => (
              <div
                key={row.dimension}
                className="bg-white rounded-3xl p-4 border border-[#E8D8C8] shadow-card space-y-2.5"
              >
                <h3 className="font-display font-bold text-base text-[#2C1A11]">{row.dimension}</h3>
                <div className="text-xs space-y-1.5 text-[#7D6657]">
                  <p>
                    <strong className="text-[#56321F]">Static PDF:</strong> {row.pdf}
                  </p>
                  <p>
                    <strong className="text-[#56321F]">PetPooja:</strong> {row.petpooja}
                  </p>
                  <p>
                    <strong className="text-[#56321F]">DotPe:</strong> {row.dotpe}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#EFE3D7] flex items-start gap-2 text-xs font-semibold text-[#2C1A11]">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Garix QR: {row.garix}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Pain Points Deep Dive */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PAIN_POINTS.map((pain) => (
              <div
                key={pain.tag}
                className="bg-white rounded-3xl p-6 border border-[#E8D8C8] shadow-card space-y-3"
              >
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em] text-[#9E532E] font-bold">
                  <X className="w-3.5 h-3.5 text-rose-600" />
                  {pain.tag}
                </span>
                <h3 className="font-display font-bold text-xl text-[#2C1A11]">{pain.title}</h3>
                <p className="text-sm text-[#7D6657] leading-relaxed">{pain.detail}</p>
                <div className="pt-2.5 border-t border-[#EFE3D7] flex items-start gap-2 text-xs sm:text-sm font-medium text-[#2C1A11]">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{pain.fix}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 06: LONG-RUN COMPOUNDING VALUE & LAUNCHPAD */}
        <section id="roi" className="scroll-mt-28 space-y-8">
          <div className="max-w-3xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
              06 · The Long-Run Compounding Picture
            </span>
            <h2 className="font-aiDisplay text-3xl sm:text-4xl text-[#2C1A11] mt-1.5">
              Value that compounds from Day 1 to Month 12
            </h2>
            <p className="text-sm sm:text-base text-[#56321F]/90 mt-2 leading-relaxed">
              A QR menu shouldn’t just display items—it should systematically lower front-counter workload, lift basket size, and build a repeat-visit WhatsApp asset your brand owns forever.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {GROWTH_STAGES.map((stage, idx) => (
              <div
                key={stage.phase}
                className={`rounded-3xl p-6 border flex flex-col justify-between gap-4 ${
                  idx === 2
                    ? 'bg-[#56321F] text-white border-[#56321F] shadow-crevio'
                    : 'bg-white text-[#2C1A11] border-[#E8D8C8] shadow-card'
                }`}
              >
                <div className="space-y-3">
                  <span
                    className={`inline-block font-mono text-[11px] uppercase tracking-[0.16em] px-3 py-1 rounded-full font-bold ${
                      idx === 2
                        ? 'bg-white/15 text-[#F7DEC4]'
                        : 'bg-[#FAF3EC] border border-[#E8D8C8] text-[#9E532E]'
                    }`}
                  >
                    {stage.phase}
                  </span>
                  <h3 className="font-display font-bold text-xl">{stage.headline}</h3>
                  <ul className="space-y-2.5 text-xs sm:text-sm leading-relaxed">
                    {stage.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            idx === 2 ? 'text-emerald-300' : 'text-emerald-700'
                          }`}
                        />
                        <span className={idx === 2 ? 'text-[#FAF3EC]/90' : 'text-[#56321F]'}>
                          {pt}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          {/* Closing Pitch Launchpad */}
          <div className="rounded-[36px] bg-gradient-to-br from-[#F4E3D4] via-[#FAF3EC] to-white border border-[#E8D8C8] p-6 sm:p-10 shadow-crevio flex flex-col lg:flex-row items-center justify-between gap-8">
            <div className="space-y-3 max-w-xl text-center lg:text-left">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E532E] font-bold">
                Ready For Live Walkthrough
              </span>
              <h2 className="font-aiDisplay text-3xl sm:text-4xl text-[#2C1A11]">
                Test the full cycle live in 60 seconds
              </h2>
              <p className="text-sm text-[#56321F] leading-relaxed">
                Open <code className="font-mono text-xs bg-white px-1.5 py-0.5 rounded">/menu?table=4</code> on your phone and{' '}
                <code className="font-mono text-xs bg-white px-1.5 py-0.5 rounded">/kitchen</code> on your laptop side by side—place a test order, settle the table bill, and inspect the CSV ledger inside{' '}
                <code className="font-mono text-xs bg-white px-1.5 py-0.5 rounded">/admin</code>.
              </p>
              <div className="flex flex-wrap justify-center lg:justify-start gap-3 pt-2 no-print">
                <Link
                  to="/menu"
                  className="px-5 py-3 rounded-full bg-[#56321F] hover:bg-[#2C1A11] text-white text-xs sm:text-sm font-semibold transition"
                >
                  Open Counter Menu →
                </Link>
                <Link
                  to="/menu?table=4"
                  className="px-5 py-3 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs sm:text-sm font-semibold transition"
                >
                  Open Table #4 Menu →
                </Link>
                <Link
                  to="/kitchen"
                  className="px-5 py-3 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#2C1A11] text-xs sm:text-sm font-semibold transition"
                >
                  Kitchen KDS
                </Link>
                <Link
                  to="/admin"
                  className="px-5 py-3 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#2C1A11] text-xs sm:text-sm font-semibold transition"
                >
                  Admin Portal
                </Link>
              </div>
            </div>

            <div className="shrink-0">
              <CounterSealStamp className="w-28 h-28 sm:w-32 sm:h-32" iconClassName="w-12 h-12" />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

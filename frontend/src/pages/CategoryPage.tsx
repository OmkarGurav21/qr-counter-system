import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ReceiptText } from 'lucide-react';
import { slugifyCategory } from '../data/menuData';
import { useScrollProgress } from '../hooks/useScrollProgress';
import { useMenuStore } from '../context/MenuStoreContext';
import { MenuLoadingState } from '../components/MenuLoadingState';
import { ProductGrid } from '../components/ProductGrid/ProductGrid';
import { CategoryNavigation } from '../components/CategoryNavigation/CategoryNavigation';
import { GlobalSearchModal } from '../components/Search/GlobalSearchModal';
import { FloatingCartBar } from '../components/Cart/FloatingCartBar';
import { getItemPhotoUrl } from '../components/CafeArtwork';
import type { CategoryGroup, MenuItem } from '../types/menu';

export default function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const {
    menuItems,
    categoryGroups,
    loading,
    error,
    fetchMenu,
    cart,
    itemCustomizations,
    totalItems,
    addItem,
    removeItem,
    openItemDetailSheet,
    searchOpen,
    setSearchOpen,
    setOrdersDrawerOpen,
    recentOrders,
    activeOrders,
    syncSavedOrders,
  } = useMenuStore();

  const { scrollY, reduceMotion } = useScrollProgress();
  const [swipeDirection, setSwipeDirection] = useState<1 | -1>(1);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [highlightedProductId, setHighlightedProductId] = useState<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const pendingScrollProductIdRef = useRef<number | null>(null);

  // Touch / pointer swipe state
  const swipeStartRef = useRef<{ x: number; y: number; time: number; active: boolean } | null>(null);
  const swipeLockRef = useRef<'none' | 'horizontal' | 'vertical'>('none');

  const activeIndex = useMemo(() => {
    if (categoryGroups.length === 0) return 0;
    const found = categoryGroups.findIndex((g) => g.slug === slug);
    return found >= 0 ? found : 0;
  }, [categoryGroups, slug]);

  const activeGroup: CategoryGroup | null = categoryGroups[activeIndex] || null;
  const totalCats = categoryGroups.length;
  const prevGroup =
    totalCats > 1 ? categoryGroups[(activeIndex - 1 + totalCats) % totalCats] : null;
  const nextGroup =
    totalCats > 1 ? categoryGroups[(activeIndex + 1) % totalCats] : null;

  const switchToCategory = (targetGroup: CategoryGroup, dir: 1 | -1, preserveScroll = false) => {
    setSwipeDirection(dir);
    setDragOffsetX(0);
    if (!preserveScroll) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    navigate(`/menu/category/${targetGroup.slug}`, { replace: true });
  };

  // Always start at top of hero when entering a category (unless jumping to a specific product)
  useEffect(() => {
    if (pendingScrollProductIdRef.current) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [slug]);

  // Scroll to pending product after category switch from search/navigation
  useEffect(() => {
    const pendingId = pendingScrollProductIdRef.current;
    if (!pendingId || !activeGroup) return;
    pendingScrollProductIdRef.current = null;
    window.setTimeout(() => {
      const el = document.getElementById(`product-${pendingId}`);
      el?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    }, 120);
  }, [activeGroup?.slug, reduceMotion]);

  const handleJumpToProduct = (item: MenuItem) => {
    const targetSlug = slugifyCategory(item.category || 'Signature');
    const targetIdx = categoryGroups.findIndex((g) => g.slug === targetSlug);
    const targetGroup = targetIdx >= 0 ? categoryGroups[targetIdx] : activeGroup;

    setHighlightedProductId(item.id);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedProductId(null);
    }, 2400);

    if (targetGroup && targetGroup.slug !== activeGroup?.slug) {
      pendingScrollProductIdRef.current = item.id;
      const dir: 1 | -1 = targetIdx > activeIndex ? 1 : -1;
      switchToCategory(targetGroup, dir, true);
    } else {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(`product-${item.id}`);
        el?.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'center',
        });
      });
    }
  };

  // Swipe right/left anywhere on screen
  const startSwipe = (clientX: number, clientY: number) => {
    swipeStartRef.current = { x: clientX, y: clientY, time: Date.now(), active: true };
    swipeLockRef.current = 'none';
  };

  const moveSwipe = (clientX: number, clientY: number) => {
    const start = swipeStartRef.current;
    if (!start?.active || totalCats <= 1) return;
    const dx = clientX - start.x;
    const dy = clientY - start.y;

    if (swipeLockRef.current === 'none') {
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        swipeLockRef.current = 'horizontal';
      } else if (Math.abs(dy) > 14) {
        swipeLockRef.current = 'vertical';
      }
    }

    if (swipeLockRef.current === 'horizontal') {
      const damped = Math.max(-72, Math.min(72, dx * 0.35));
      setDragOffsetX(damped);
    }
  };

  const endSwipe = (clientX: number) => {
    const start = swipeStartRef.current;
    if (!start?.active) return;
    const dx = clientX - start.x;
    const elapsed = Math.max(1, Date.now() - start.time);
    const velocity = Math.abs(dx) / elapsed;
    const lockedHoriz = swipeLockRef.current === 'horizontal';

    swipeStartRef.current = null;
    swipeLockRef.current = 'none';
    setDragOffsetX(0);

    if (!lockedHoriz || totalCats <= 1) return;
    if (Math.abs(dx) > 52 || (Math.abs(dx) > 26 && velocity > 0.45)) {
      if (dx < 0 && nextGroup) {
        switchToCategory(nextGroup, 1);
      } else if (dx > 0 && prevGroup) {
        switchToCategory(prevGroup, -1);
      }
    }
  };

  if (loading) {
    return <MenuLoadingState />;
  }

  if ((error && menuItems.length === 0) || !activeGroup) {
    return (
      <div className="min-h-screen bg-[#FAF3EC] flex items-center justify-center p-6">
        <div className="bg-white rounded-[28px] p-8 text-center max-w-sm shadow-crevio border border-[#E8D8C8]">
          <p className="text-[#56321F] text-sm font-medium mb-4">
            {error || 'Category not found.'}
          </p>
          <button
            onClick={() => (error ? fetchMenu() : navigate('/menu'))}
            className="px-6 py-3 bg-[#9E532E] hover:bg-[#864423] text-white rounded-full font-semibold text-sm transition"
          >
            {error ? 'Reload Menu' : 'Back to Menu'}
          </button>
        </div>
      </div>
    );
  }

  // Scroll-driven background blur & sheet overlap progress
  const blurProgress = reduceMotion ? 0 : Math.min(1, scrollY / 220);
  const bgBlurPx = blurProgress * 15;
  const bgScale = 1 + blurProgress * 0.06;
  const heroTextOpacity = reduceMotion ? 1 : Math.max(0, 1 - scrollY / 130);
  const headerScrolled = scrollY > 140;
  const heroPhotoUrl = getItemPhotoUrl(activeGroup.spotlightItem);

  return (
    <div
      className="min-h-screen bg-[#FAF3EC] text-[#2C1A11] relative overflow-x-hidden touch-pan-y select-none sm:select-auto"
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          startSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchMove={(e) => {
        if (e.touches.length === 1) {
          moveSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchEnd={(e) => {
        if (e.changedTouches.length > 0) {
          endSwipe(e.changedTouches[0].clientX);
        }
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button === 0) {
          const target = e.target as HTMLElement;
          if (target.closest('button, a, input, textarea, [role="button"]')) return;
          startSwipe(e.clientX, e.clientY);
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') {
          moveSwipe(e.clientX, e.clientY);
        }
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'mouse') {
          endSwipe(e.clientX);
        }
      }}
      onPointerCancel={() => {
        swipeStartRef.current = null;
        swipeLockRef.current = 'none';
        setDragOffsetX(0);
      }}
    >
      {/* FIXED TOP HEADER: Back (Left) · Category Pill Bar w/ Prev/Next Hints (Center) · Orders (Right) */}
      <header
        className={`fixed top-0 left-0 right-0 z-30 transition-colors duration-300 ${
          headerScrolled
            ? 'bg-[#FAF3EC]/92 backdrop-blur-md border-b border-[#E8D8C8]/80 shadow-sm'
            : 'bg-gradient-to-b from-[#1A0E08]/65 via-[#1A0E08]/25 to-transparent'
        }`}
      >
        <div className="max-w-2xl mx-auto px-3 py-3 flex items-center justify-between gap-2">
          {/* Left: Back Button */}
          <button
            type="button"
            onClick={() => navigate('/menu')}
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition active:scale-95 ${
              headerScrolled
                ? 'bg-white border border-[#E8D8C8] text-[#2C1A11] shadow-sm'
                : 'bg-[#1F120B]/45 backdrop-blur-md border border-white/25 text-white'
            }`}
            aria-label="Back to menu"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* Center: Category Pill Bar with Previous & Next Hints (zero overlap) */}
          <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 px-0.5">
            {prevGroup ? (
              <button
                type="button"
                onClick={() => switchToCategory(prevGroup, -1)}
                className={`flex-1 min-w-0 text-right truncate text-[10px] sm:text-[11px] font-medium py-1 transition ${
                  headerScrolled
                    ? 'text-[#7D6657]/80 hover:text-[#2C1A11]'
                    : 'text-white/70 hover:text-white'
                }`}
                title={prevGroup.name}
                aria-label={`Previous: ${prevGroup.name}`}
              >
                {prevGroup.name}
              </button>
            ) : (
              <span className="flex-1" />
            )}

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeGroup.slug}
                initial={
                  reduceMotion
                    ? false
                    : { opacity: 0, x: swipeDirection * 18, scale: 0.96 }
                }
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0, x: -swipeDirection * 18 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold truncate max-w-[152px] sm:max-w-[210px] shadow-sm shrink-0 ${
                  headerScrolled
                    ? 'bg-[#2C1A11] text-white'
                    : 'bg-white/95 text-[#2C1A11] border border-white/50'
                }`}
              >
                {activeGroup.name}
              </motion.div>
            </AnimatePresence>

            {nextGroup ? (
              <button
                type="button"
                onClick={() => switchToCategory(nextGroup, 1)}
                className={`flex-1 min-w-0 text-left truncate text-[10px] sm:text-[11px] font-medium py-1 transition ${
                  headerScrolled
                    ? 'text-[#7D6657]/80 hover:text-[#2C1A11]'
                    : 'text-white/70 hover:text-white'
                }`}
                title={nextGroup.name}
                aria-label={`Next: ${nextGroup.name}`}
              >
                {nextGroup.name}
              </button>
            ) : (
              <span className="flex-1" />
            )}
          </div>

          {/* Right: Orders Button */}
          <button
            type="button"
            onClick={() => {
              setOrdersDrawerOpen(true);
              syncSavedOrders();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#56321F] hover:bg-[#432617] text-white px-3 py-1.5 text-xs font-semibold shadow-sm transition shrink-0"
          >
            <ReceiptText className="w-3.5 h-3.5 text-[#EED7C5]" />
            <span className="hidden sm:inline">
              {activeOrders.length > 0
                ? `Orders · ${activeOrders.length}`
                : recentOrders.length > 0
                ? `Orders (${recentOrders.length})`
                : 'Orders'}
            </span>
            <span className="sm:hidden">
              {activeOrders.length > 0 ? activeOrders.length : 'Orders'}
            </span>
            {activeOrders.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot" />
            )}
          </button>
        </div>
      </header>

      {/* FIXED FULL-BLEED CATEGORY BACKGROUND IMAGE (~50% viewport, blurs as items scroll over) */}
      <div
        className="fixed top-0 left-0 right-0 h-[54svh] z-0 overflow-hidden bg-[#2C1A11]"
        aria-hidden="true"
      >
        <AnimatePresence mode="popLayout" custom={swipeDirection}>
          <motion.div
            key={activeGroup.slug}
            custom={swipeDirection}
            variants={{
              enter: (dir: 1 | -1) =>
                reduceMotion
                  ? { opacity: 1, x: 0, scale: 1 }
                  : { opacity: 0.35, x: dir * 56, scale: 1.1 },
              center: {
                opacity: 1,
                x: dragOffsetX * 0.45,
                scale: 1,
              },
              exit: (dir: 1 | -1) =>
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0.25, x: -dir * 48, scale: 0.98 },
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 will-change-transform"
          >
            <img
              src={heroPhotoUrl}
              alt={activeGroup.name}
              className="w-full h-full object-cover transition-[filter] duration-75"
              style={{
                filter: `blur(${bgBlurPx.toFixed(1)}px)`,
                transform: `scale(${bgScale.toFixed(3)})`,
              }}
            />
          </motion.div>
        </AnimatePresence>

        {/* Warm editorial gradient scrim for legibility (no cards or boxes) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(to bottom, rgba(24,13,8,${(0.42 + blurProgress * 0.18).toFixed(
              2
            )}) 0%, rgba(24,13,8,${(0.14 + blurProgress * 0.25).toFixed(
              2
            )}) 46%, rgba(24,13,8,${(0.72 + blurProgress * 0.16).toFixed(2)}) 100%)`,
          }}
        />

        {/* Category Title & Tagline Overlay (re-animates on every swipe/load, fades on scroll) */}
        <div
          className="absolute bottom-[10svh] left-0 right-0 px-5 max-w-2xl mx-auto pointer-events-none"
          style={{ opacity: heroTextOpacity }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeGroup.slug}
              initial={reduceMotion ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-1.5"
            >
              <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#EED7C5]">
                {activeGroup.indexLabel} / {String(totalCats).padStart(2, '0')} ·{' '}
                {String(activeGroup.items.length).padStart(2, '0')} ITEMS
              </span>
              <h1 className="font-display font-bold text-[32px] sm:text-[40px] leading-[1.04] tracking-[-0.025em] text-white drop-shadow-sm">
                {activeGroup.name}
              </h1>
              <p className="text-xs sm:text-sm text-[#F4E9DC]/90 leading-relaxed max-w-md">
                {activeGroup.tagline}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* VERTICAL SCROLLING ITEMS SHEET (Glides up over the pinned, blurring background image) */}
      <main
        className="relative z-10 mt-[47svh] rounded-t-[28px] bg-[#FAF3EC] min-h-[65svh] shadow-[0_-20px_44px_-14px_rgba(31,18,11,0.32)] pt-3 pb-36 px-4"
        style={{
          transform: dragOffsetX ? `translate3d(${dragOffsetX}px, 0, 0)` : undefined,
          transition: dragOffsetX === 0 ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
        }}
      >
        <div className="max-w-2xl mx-auto">
          {/* Subtle Sheet Handle + Swipe Hint */}
          <div className="flex flex-col items-center pb-4">
            <span className="w-10 h-1 rounded-full bg-[#D8C4B0] mb-3" aria-hidden="true" />
            <div className="w-full flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.14em] text-[#7D6657]">
              <span>All {activeGroup.items.length} Items</span>
              {totalCats > 1 && <span>Swipe ← / → categories</span>}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeGroup.slug}
              initial={reduceMotion ? false : { opacity: 0, x: swipeDirection * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, x: -swipeDirection * 24 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <ProductGrid
                items={activeGroup.items}
                reduceMotion={reduceMotion}
                highlightedProductId={highlightedProductId}
                cart={cart}
                customizations={itemCustomizations}
                onOpenDetail={openItemDetailSheet}
                onAdd={addItem}
                onRemove={removeItem}
              />
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* SAME FLOATING DIRECT CATEGORY NAVIGATION, GLOBAL SEARCH & CART AS /menu */}
      <CategoryNavigation
        categories={categoryGroups}
        activeCategoryId={activeGroup.id}
        hasCartItems={totalItems > 0}
        reduceMotion={reduceMotion}
        onSelectCategory={(cat) => {
          const targetIdx = categoryGroups.findIndex((g) => g.id === cat.id);
          const dir: 1 | -1 = targetIdx >= activeIndex ? 1 : -1;
          switchToCategory(cat, dir);
        }}
        onSelectProduct={handleJumpToProduct}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <GlobalSearchModal
        isOpen={searchOpen}
        items={menuItems}
        cart={cart}
        onClose={() => setSearchOpen(false)}
        onSelectProduct={handleJumpToProduct}
        onQuickAdd={addItem}
      />

      <FloatingCartBar />
    </div>
  );
}

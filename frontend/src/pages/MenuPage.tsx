import { useState, useMemo, useRef } from 'react';
import { slugifyCategory } from '../data/menuData';
import { useScrollProgress } from '../hooks/useScrollProgress';
import { useActiveCategory } from '../hooks/useActiveCategory';
import { useMenuStore } from '../context/MenuStoreContext';
import { MenuLoadingState } from '../components/MenuLoadingState';
import { WelcomeHero } from '../components/WelcomeHero/WelcomeHero';
import { CategoryContainer } from '../components/CategorySection/CategoryContainer';
import { CategoryNavigation } from '../components/CategoryNavigation/CategoryNavigation';
import { GlobalSearchModal } from '../components/Search/GlobalSearchModal';
import { FloatingCartBar } from '../components/Cart/FloatingCartBar';
import { FloatingBean3D, CounterSealStamp } from '../components/CafeArtwork';
import type { MenuItem } from '../types/menu';

export default function MenuPage() {
  const {
    menuItems,
    categoryGroups,
    cafe,
    eta,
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
    primaryActiveOrder,
    syncSavedOrders,
    handleOpenOrderPass,
    completedOrder,
  } = useMenuStore();

  const [highlightedProductId, setHighlightedProductId] = useState<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const { scrollY, reduceMotion } = useScrollProgress();
  const categoryIds = useMemo(() => categoryGroups.map((g) => g.id), [categoryGroups]);

  const { activeId: activeCategoryId, setActiveManually } = useActiveCategory(
    categoryIds,
    !loading && !completedOrder
  );

  const handleJumpToProduct = (item: MenuItem) => {
    const catId = `cat-${slugifyCategory(item.category || 'Signature')}`;
    setActiveManually(catId);
    setHighlightedProductId(item.id);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedProductId(null);
    }, 2400);

    window.requestAnimationFrame(() => {
      const targetEl =
        document.getElementById(`product-${item.id}`) || document.getElementById(catId);
      targetEl?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    });
  };

  if (loading) {
    return <MenuLoadingState />;
  }

  if (error && menuItems.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF3EC] flex items-center justify-center p-6">
        <div className="bg-white rounded-[28px] p-8 text-center max-w-sm shadow-crevio border border-[#E8D8C8]">
          <p className="text-red-600 text-sm font-medium mb-4">{error}</p>
          <button
            onClick={fetchMenu}
            className="px-6 py-3 bg-[#9E532E] hover:bg-[#864423] text-white rounded-full font-semibold text-sm transition"
          >
            Reload Menu
          </button>
        </div>
      </div>
    );
  }

  const motionOffset = reduceMotion ? 0 : scrollY;

  return (
    <div className="min-h-screen bg-[#FAF3EC] text-[#2C1A11] pb-36 overflow-x-hidden relative">
      {/* Subtle Ambient Coffee Beans in Depth along Page Gutters */}
      <div
        className="pointer-events-none fixed right-2 top-[56vh] z-0 opacity-65 hidden sm:block"
        style={{ transform: `translate3d(0, ${-motionOffset * 0.06}px, 0)` }}
      >
        <FloatingBean3D className="w-5 h-7 bean-drift-c" rotation={20} blur />
      </div>
      <div
        className="pointer-events-none fixed left-2 top-[72vh] z-0 opacity-55 hidden sm:block"
        style={{ transform: `translate3d(0, ${-motionOffset * 0.04}px, 0)` }}
      >
        <FloatingBean3D className="w-5 h-6 bean-drift-a" rotation={-26} blur />
      </div>

      {/* SECTION 1: MINIMAL WELCOME SECTION WITH ROTATING CAFE LOGO */}
      <WelcomeHero
        cafeName={cafe.cafe_name}
        estimatedMinutes={eta.estimatedMinutes}
        activeOrdersCount={activeOrders.length}
        totalOrdersCount={recentOrders.length}
        primaryActiveOrder={primaryActiveOrder}
        reduceMotion={reduceMotion}
        scrollY={scrollY}
        onOpenOrders={() => {
          setOrdersDrawerOpen(true);
          syncSavedOrders();
        }}
        onOpenOrderPass={handleOpenOrderPass}
        onExploreClick={() =>
          menuContainerRef.current?.scrollIntoView({
            behavior: reduceMotion ? 'auto' : 'smooth',
            block: 'start',
          })
        }
      />

      {/* SECTION 2: CINEMATIC SCROLL-TRIGGERED CATEGORY SECTIONS + COMPACT PRODUCT LISTS */}
      <main ref={menuContainerRef} className="relative z-10">
        <CategoryContainer
          groups={categoryGroups}
          reduceMotion={reduceMotion}
          highlightedProductId={highlightedProductId}
          cart={cart}
          customizations={itemCustomizations}
          onOpenDetail={openItemDetailSheet}
          onAdd={addItem}
          onRemove={removeItem}
        />

        {/* Editorial Counter Seal Footer */}
        <footer className="max-w-2xl mx-auto px-5 pt-10 pb-8 flex items-center justify-between gap-4 border-t border-[#E8D8C8]/80">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#7D6657]">
              Counter Pickup · Live Tokens
            </span>
            <p className="font-display font-bold text-lg text-[#2C1A11] mt-0.5">
              See you for coffee.
            </p>
          </div>
          <div className="shrink-0">
            <CounterSealStamp className="w-24 h-24" iconClassName="w-11 h-11" />
          </div>
        </footer>
      </main>

      {/* EXPANDABLE FLOATING CATEGORY & PRODUCT NAVIGATION + GLOBAL SEARCH */}
      <CategoryNavigation
        categories={categoryGroups}
        activeCategoryId={activeCategoryId}
        hasCartItems={totalItems > 0}
        reduceMotion={reduceMotion}
        onSelectCategory={(cat) => setActiveManually(cat.id)}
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

      {/* FLOATING ESPRESSO CART BAR */}
      <FloatingCartBar />
    </div>
  );
}

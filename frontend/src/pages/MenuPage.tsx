import { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShoppingBag,
  Sparkles,
  Plus,
  Minus,
  X,
  Search,
  MessageCircle,
  User,
  ArrowRight,
  Check,
  ChefHat,
  ReceiptText,
  BellRing,
  CheckCircle2,
  RotateCcw,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { getMenu, getCartUpsells, createCheckout, getOrderStatus } from '../services/api';
import { subscribeRoom } from '../services/realtime';
import { unlockAudio, playSoundForOrderStatus } from '../services/sound';
import { getOrderHistory, saveOrderToHistory } from '../services/orderHistory';
import { buildCategoryGroups } from '../data/menuData';
import { useScrollProgress } from '../hooks/useScrollProgress';
import { useActiveCategory } from '../hooks/useActiveCategory';
import PaymentModal from '../components/PaymentModal';
import TokenTrackerCard from '../components/TokenTrackerCard';
import { MenuLoadingState } from '../components/MenuLoadingState';
import { WelcomeHero } from '../components/WelcomeHero/WelcomeHero';
import { CategoryContainer } from '../components/CategorySection/CategoryContainer';
import { CategoryNavigation } from '../components/CategoryNavigation/CategoryNavigation';
import {
  CafeItemPhoto,
  FloatingBean3D,
  CounterSealStamp,
  getItemCustomOptions,
} from '../components/CafeArtwork';
import type { ItemCustomization, MenuItem } from '../types/menu';

const CUSTOMER_STORAGE_KEY = 'garix_counter_customer';

function formatDisplayPhone(raw = '') {
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91 ${digits}`;
  return `+${digits}`;
}

export default function MenuPage() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [cafe, setCafe] = useState({
    cafe_name: 'Garix Brew & Bite',
    tagline: 'Scan · Pay · Pick Up at Counter',
    ai_upsells_enabled: true,
  });
  const [eta, setEta] = useState({
    estimatedMinutes: 4,
    ordersAhead: 0,
    loadLabel: 'Fast Counter',
  });
  const [cart, setCart] = useState<Record<number, MenuItem & { qty: number }>>({});
  const [itemCustomizations, setItemCustomizations] = useState<Record<number, ItemCustomization>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dish detail & customization sheet
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [customChoicePrimary, setCustomChoicePrimary] = useState('');
  const [customChoiceSecondary, setCustomChoiceSecondary] = useState('');

  // Checkout drawer & customer fields
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [upsells, setUpsells] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Active payment & post-payment token state + local order history
  const [checkoutSession, setCheckoutSession] = useState<any>(null);
  const [completedOrder, setCompletedOrder] = useState<any>(null);
  const [recentOrders, setRecentOrders] = useState<any[]>(() => getOrderHistory());
  const [ordersDrawerOpen, setOrdersDrawerOpen] = useState(false);
  const [refreshingOrders, setRefreshingOrders] = useState(false);
  const [ordersWsLive, setOrdersWsLive] = useState(false);
  const lastKnownStatusesRef = useRef<Record<number, string>>({});
  const syncOrdersInFlightRef = useRef(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const { scrollY, reduceMotion } = useScrollProgress();

  const syncSavedOrders = async (ordersList = getOrderHistory()) => {
    if (!ordersList || ordersList.length === 0) {
      setRecentOrders([]);
      return;
    }
    if (syncOrdersInFlightRef.current) return;
    syncOrdersInFlightRef.current = true;
    try {
      setRefreshingOrders(true);
      const targets = ordersList.slice(0, 8);
      const results = await Promise.allSettled(targets.map((o: any) => getOrderStatus(o.id)));
      let updatedList = ordersList;
      let changedStatus: string | null = null;
      results.forEach((res) => {
        if (res.status === 'fulfilled' && res.value?.order) {
          const fresh = res.value.order;
          const prevStatus = lastKnownStatusesRef.current[fresh.id];
          if (fresh.status && prevStatus && fresh.status !== prevStatus) {
            changedStatus = fresh.status;
          }
          lastKnownStatusesRef.current[fresh.id] = fresh.status;
          updatedList = saveOrderToHistory(fresh);
        }
      });
      if (changedStatus) {
        playSoundForOrderStatus(changedStatus);
      }
      setRecentOrders(updatedList);
    } finally {
      syncOrdersInFlightRef.current = false;
      setRefreshingOrders(false);
    }
  };

  const fetchMenu = async () => {
    try {
      setLoading(true);
      const data = await getMenu();
      setMenuItems(data.items || []);
      if (data.eta) setEta(data.eta);
      if (data.cafe) setCafe(data.cafe);
      setError(null);
    } catch (err) {
      setError('Failed to load menu. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOMER_STORAGE_KEY) || 'null');
      if (saved?.name) setCustomerName(saved.name);
      if (saved?.whatsapp) setWhatsappNumber(saved.whatsapp);
    } catch {
      // Ignore storage errors
    }
    const stored = getOrderHistory();
    stored.forEach((o: any) => {
      lastKnownStatusesRef.current[o.id] = o.status;
    });
    setRecentOrders(stored);
    fetchMenu();
    if (stored.length > 0) {
      syncSavedOrders(stored);
    }
  }, []);

  const cartItems = useMemo(() => Object.values(cart), [cart]);
  const totalAmount = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.price) * item.qty, 0),
    [cartItems]
  );
  const totalItems = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty, 0),
    [cartItems]
  );

  const activeOrders = useMemo(
    () => recentOrders.filter((o) => o.status !== 'completed'),
    [recentOrders]
  );

  // Filter items by search query while grouping dynamically into categories
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q)
    );
  }, [menuItems, searchQuery]);

  const categoryGroups = useMemo(() => buildCategoryGroups(filteredItems), [filteredItems]);
  const categoryIds = useMemo(() => categoryGroups.map((g) => g.id), [categoryGroups]);

  const { activeId: activeCategoryId, setActiveManually } = useActiveCategory(
    categoryIds,
    !loading && !completedOrder
  );

  // Scroll to first category automatically if customer searches on hero
  const prevSearchRef = useRef('');
  useEffect(() => {
    if (!prevSearchRef.current && searchQuery.trim().length > 0) {
      menuContainerRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
    prevSearchRef.current = searchQuery.trim();
  }, [searchQuery, reduceMotion]);

  // Real-time status sync for active orders while browsing /menu
  const activeOrderIdsKey = activeOrders.map((o) => o.id).join(',');
  useEffect(() => {
    if (!activeOrderIdsKey || completedOrder) {
      setOrdersWsLive(false);
      return;
    }
    const ids = activeOrderIdsKey.split(',').filter(Boolean);
    const connectedRooms = new Set<string>();
    const unsubs = ids.map((id) =>
      subscribeRoom(`order:${id}`, {
        onConnect: () => {
          connectedRooms.add(id);
          setOrdersWsLive(true);
          syncSavedOrders();
        },
        onDisconnect: () => {
          connectedRooms.delete(id);
          if (connectedRooms.size === 0) setOrdersWsLive(false);
        },
        onSyncNeeded: () => syncSavedOrders(),
        events: {
          'order-updated': (updated: any) => {
            if (!updated || !updated.id) return;
            const prevStatus = lastKnownStatusesRef.current[updated.id];
            if (updated.status && updated.status !== prevStatus) {
              lastKnownStatusesRef.current[updated.id] = updated.status;
              playSoundForOrderStatus(updated.status);
            }
            setRecentOrders(saveOrderToHistory(updated));
          },
          'whatsapp-dispatched': (log: any) => {
            if (!log || !log.order_id) return;
            setRecentOrders((prev) =>
              prev.map((o) => {
                if (String(o.id) !== String(log.order_id)) return o;
                const nextOrder = {
                  ...o,
                  whatsappLogs: [...(o.whatsappLogs || []).filter((l: any) => l.id !== log.id), log],
                };
                saveOrderToHistory(nextOrder);
                return nextOrder;
              })
            );
          },
        },
      })
    );
    return () => {
      unsubs.forEach((fn) => typeof fn === 'function' && fn());
    };
  }, [activeOrderIdsKey, Boolean(completedOrder)]);

  useEffect(() => {
    if (!activeOrderIdsKey || completedOrder) return;
    const intervalMs = ordersWsLive ? 15000 : 5000;
    const timer = setInterval(() => {
      syncSavedOrders();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [activeOrderIdsKey, Boolean(completedOrder), ordersWsLive]);

  useEffect(() => {
    if (!checkoutOpen || cartItems.length === 0) {
      setUpsells([]);
      return;
    }
    const ids = cartItems.map((i) => i.id);
    getCartUpsells(ids)
      .then((res) => setUpsells(res.suggestions || []))
      .catch(() => setUpsells([]));
  }, [checkoutOpen, cartItems]);

  const addItem = (item: MenuItem) => {
    setCart((prev) => ({
      ...prev,
      [item.id]: {
        ...item,
        qty: (prev[item.id]?.qty || 0) + 1,
      },
    }));
  };

  const removeItem = (item: MenuItem) => {
    setCart((prev) => {
      const currentQty = prev[item.id]?.qty || 0;
      if (currentQty <= 1) {
        const { [item.id]: _, ...rest } = prev;
        setItemCustomizations((prevCustom) => {
          const { [item.id]: __, ...restCustom } = prevCustom;
          return restCustom;
        });
        return rest;
      }
      return {
        ...prev,
        [item.id]: {
          ...item,
          qty: currentQty - 1,
        },
      };
    });
  };

  const openItemDetailSheet = (item: MenuItem) => {
    const opts = getItemCustomOptions(item);
    const existing = itemCustomizations[item.id];
    setDetailItem(item);
    setCustomChoicePrimary(existing?.primary || opts.primaryChoices[0]);
    setCustomChoiceSecondary(existing?.secondary || opts.secondaryChoices[0]);
  };

  const saveCustomizationAndAdd = () => {
    if (!detailItem) return;
    const opts = getItemCustomOptions(detailItem);
    setItemCustomizations((prev) => ({
      ...prev,
      [detailItem.id]: {
        primaryLabel: opts.primaryLabel,
        primary: customChoicePrimary,
        secondaryLabel: opts.secondaryLabel,
        secondary: customChoiceSecondary,
      },
    }));
    if ((cart[detailItem.id]?.qty || 0) === 0) {
      addItem(detailItem);
    }
    setDetailItem(null);
  };

  const combinedNotes = useMemo(() => {
    const customStrings = cartItems
      .map((item) => {
        const pref = itemCustomizations[item.id];
        if (!pref) return null;
        return `${item.name}: ${pref.primary}, ${pref.secondary}`;
      })
      .filter(Boolean);
    const userNote = notes.trim();
    if (customStrings.length === 0) return userNote;
    if (!userNote) return customStrings.join(' | ');
    return `${customStrings.join(' | ')} · ${userNote}`;
  }, [cartItems, itemCustomizations, notes]);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setCheckoutError(null);

    if (customerName.trim().length < 2) {
      setCheckoutError('Please enter your name for pickup callout.');
      return;
    }
    const digits = whatsappNumber.replace(/\D/g, '');
    if (digits.length < 10) {
      setCheckoutError('Please enter a valid 10-digit WhatsApp number.');
      return;
    }

    try {
      localStorage.setItem(
        CUSTOMER_STORAGE_KEY,
        JSON.stringify({ name: customerName.trim(), whatsapp: whatsappNumber.trim() })
      );
    } catch {
      // Ignore storage error
    }

    try {
      setSubmitting(true);
      const session = await createCheckout({
        customer_name: customerName.trim(),
        whatsapp_number: whatsappNumber.trim(),
        notes: combinedNotes,
        items: cartItems.map((item) => ({
          menu_item_id: item.id,
          qty: item.qty,
        })),
      });
      setCheckoutSession(session);
    } catch (err: any) {
      setCheckoutError(err.response?.data?.error || 'Could not start payment. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaymentSuccess = ({ order }: { order: any }) => {
    setCheckoutSession(null);
    setCheckoutOpen(false);
    setCart({});
    setItemCustomizations({});
    setNotes('');
    if (order?.id) {
      lastKnownStatusesRef.current[order.id] = order.status;
      setRecentOrders(saveOrderToHistory(order));
    }
    setCompletedOrder(order);
  };

  const handleNewOrder = () => {
    setCompletedOrder(null);
    const stored = getOrderHistory();
    setRecentOrders(stored);
    fetchMenu();
    if (stored.length > 0) {
      syncSavedOrders(stored);
    }
  };

  const handleOpenOrderPass = async (order: any) => {
    setOrdersDrawerOpen(false);
    setCompletedOrder(order);
    try {
      const fresh = await getOrderStatus(order.id);
      if (fresh?.order) {
        setRecentOrders(saveOrderToHistory(fresh.order));
        setCompletedOrder(fresh.order);
      }
    } catch {
      // Keep cached order view if offline
    }
  };

  const handleReorderItems = (order: any) => {
    if (!order?.items?.length) return;
    setCart((prev) => {
      const next = { ...prev };
      order.items.forEach((orderedItem: any) => {
        const menuMatch = menuItems.find(
          (m) =>
            String(m.id) === String(orderedItem.menu_item_id) ||
            m.name.toLowerCase() === (orderedItem.name || '').toLowerCase()
        );
        if (menuMatch && menuMatch.active !== false) {
          next[menuMatch.id] = {
            ...menuMatch,
            qty: (next[menuMatch.id]?.qty || 0) + (orderedItem.qty || 1),
          };
        }
      });
      return next;
    });
    setOrdersDrawerOpen(false);
  };

  if (completedOrder) {
    return (
      <TokenTrackerCard
        initialOrder={completedOrder}
        cafeName={cafe.cafe_name}
        onNewOrder={handleNewOrder}
      />
    );
  }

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

  const detailOpts = detailItem ? getItemCustomOptions(detailItem) : null;
  const primaryActiveOrder = activeOrders[0] || null;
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

      {/* SECTION 1: 2/3RD SCREEN WELCOME SECTION WITH CAFE LOGO */}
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
      />

      {/* SECTION 2: MENU SECTION APPEARS IMMEDIATELY BELOW */}
      <main
        ref={menuContainerRef}
        className="max-w-2xl mx-auto px-4 pt-2 pb-8 space-y-6 relative z-10 scroll-mt-4"
      >
        <div className="relative">
          <Search className="w-4 h-4 text-[#7D6657] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search coffee, dosa, snacks…"
            className="w-full bg-white border border-[#E8D8C8] text-[#2C1A11] placeholder:text-[#9E8A7B] rounded-full pl-10 pr-10 py-3 text-sm font-medium shadow-sm focus:outline-none focus:border-[#9E532E] transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-7 h-7 rounded-full hover:bg-[#EFE2D5] text-[#7D6657] flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <CategoryContainer
          groups={categoryGroups}
          reduceMotion={reduceMotion}
          cart={cart}
          customizations={itemCustomizations}
          searchQuery={searchQuery}
          onClearSearch={() => setSearchQuery('')}
          onOpenDetail={openItemDetailSheet}
          onAdd={addItem}
          onRemove={removeItem}
        />

        {/* Editorial Footer with Rotating Counter Seal */}
        <footer className="pt-6 pb-4 border-t border-[#E8D8C8] flex items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#7D6657]">
              Counter Pickup · Live Tokens
            </span>
            <p className="font-display font-bold text-lg text-[#2C1A11] mt-0.5">
              See you for coffee.
            </p>
          </div>
          <div
            style={{ transform: `rotate(${motionOffset * 0.1}deg)` }}
            className="transition-transform duration-100 ease-out"
          >
            <CounterSealStamp className="shrink-0" />
          </div>
        </footer>
      </main>

      {/* EXPANDABLE FLOATING CATEGORY SIDEBAR */}
      <CategoryNavigation
        categories={categoryGroups}
        activeCategoryId={activeCategoryId}
        hasCartItems={totalItems > 0}
        reduceMotion={reduceMotion}
        onSelectCategory={(cat) => setActiveManually(cat.id)}
      />

      {/* FLOATING ESPRESSO CART BAR */}
      {totalItems > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-30 max-w-2xl mx-auto animate-cart-rise">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="w-full bg-[#2C1A11] hover:bg-[#3A2217] text-white rounded-full p-2.5 pl-3.5 shadow-pill flex items-center justify-between transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#EED7C5] text-[#2C1A11] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div className="text-left">
                <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#EED7C5]">
                  {totalItems} {totalItems === 1 ? 'Item' : 'Items'} · ~{eta.estimatedMinutes}m wait
                </p>
                <p className="font-mono font-bold text-base text-white font-tabular">
                  ₹{totalAmount.toFixed(0)}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 bg-[#9E532E] text-white px-5 py-2.5 rounded-full font-sans font-bold text-xs sm:text-sm">
              Checkout
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      )}

      {/* ITEM DETAIL & CUSTOMIZATION SHEET */}
      {detailItem && detailOpts && (
        <div
          className="fixed inset-0 z-40 bg-black/55 animate-fade-overlay flex items-end sm:items-center justify-center"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="animate-sheet-up bg-[#FAF3EC] w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-[#56321F] pt-4 pb-8 px-6">
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#2C1A11] flex items-center justify-center ml-auto mb-3 shadow-sm transition"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="w-full h-48 rounded-3xl overflow-hidden border-4 border-[#FAF3EC]/90 shadow-xl">
                <CafeItemPhoto item={detailItem} />
              </div>
            </div>

            <div className="-mt-4 relative z-10 bg-[#FAF3EC] rounded-t-[28px] px-6 pt-5 pb-6 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E] font-semibold">
                    {detailItem.category} · ~{detailItem.prep_minutes}m prep
                  </span>
                  <span className="font-mono font-bold text-lg text-[#2C1A11] font-tabular">
                    ₹{Number(detailItem.price).toFixed(0)}
                  </span>
                </div>
                <h3 className="font-display font-bold text-xl text-[#2C1A11] mt-1">
                  {detailItem.name}
                </h3>
                {detailItem.description && (
                  <p className="text-xs text-[#7D6657] mt-1 leading-relaxed">
                    {detailItem.description}
                  </p>
                )}
              </div>

              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7D6657] mb-2">
                  {detailOpts.primaryLabel}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {detailOpts.primaryChoices.map((choice) => {
                    const active = customChoicePrimary === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setCustomChoicePrimary(choice)}
                        className={`py-2.5 px-2 rounded-2xl text-xs font-semibold border transition ${
                          active
                            ? 'bg-[#2C1A11] border-[#2C1A11] text-white'
                            : 'bg-white border-[#E8D8C8] text-[#56321F] hover:border-[#9E532E]'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7D6657] mb-2">
                  {detailOpts.secondaryLabel}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {detailOpts.secondaryChoices.map((choice) => {
                    const active = customChoiceSecondary === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setCustomChoiceSecondary(choice)}
                        className={`py-2.5 px-2 rounded-2xl text-xs font-semibold border transition ${
                          active
                            ? 'bg-[#2C1A11] border-[#2C1A11] text-white'
                            : 'bg-white border-[#E8D8C8] text-[#56321F] hover:border-[#9E532E]'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={saveCustomizationAndAdd}
                className="w-full py-3.5 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white font-sans font-bold text-sm shadow-pill flex items-center justify-center gap-2 transition"
              >
                <span>
                  {(cart[detailItem.id]?.qty || 0) > 0
                    ? 'Update Preference'
                    : `Add to Bag · ₹${Number(detailItem.price).toFixed(0)}`}
                </span>
                <Check className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPRESS CHECKOUT BOTTOM SHEET */}
      {checkoutOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 animate-fade-overlay flex items-end sm:items-center justify-center"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="animate-sheet-up bg-[#FAF3EC] w-full sm:max-w-lg max-h-[92vh] overflow-y-auto hide-scrollbar rounded-t-[32px] sm:rounded-[32px] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-[#FAF3EC]/95 backdrop-blur border-b border-[#E8D8C8] px-6 py-4 flex items-center justify-between z-10">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E]">
                  Express Counter Checkout
                </span>
                <h2 className="font-display font-bold text-lg text-[#2C1A11]">
                  Confirm Order &amp; WhatsApp
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="w-9 h-9 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] flex items-center justify-center text-[#2C1A11]"
                aria-label="Close checkout"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="p-6 space-y-5">
              <div className="bg-white rounded-3xl p-4 space-y-2.5 border border-[#E8D8C8]">
                {cartItems.map((item) => {
                  const pref = itemCustomizations[item.id];
                  return (
                    <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#EFE2D5] shrink-0">
                          <CafeItemPhoto item={item} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[#2C1A11] font-semibold truncate">{item.name}</p>
                          {pref && (
                            <p className="text-[11px] text-[#9E532E] truncate">
                              {pref.primary} · {pref.secondary}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="flex items-center gap-1 bg-[#FAF3EC] border border-[#E8D8C8] rounded-full px-1.5 py-0.5">
                          <button
                            type="button"
                            onClick={() => removeItem(item)}
                            className="w-5 h-5 flex items-center justify-center text-[#56321F]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs font-bold w-4 text-center font-tabular">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => addItem(item)}
                            className="w-5 h-5 flex items-center justify-center text-[#56321F]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="font-mono font-bold text-[#2C1A11] w-11 text-right font-tabular">
                          ₹{(Number(item.price) * item.qty).toFixed(0)}
                        </span>
                      </div>
                    </div>
                  );
                })}
                <div className="pt-2.5 border-t border-[#EFE3D7] flex justify-between items-center font-bold text-[#2C1A11]">
                  <span>Total Payable</span>
                  <span className="font-mono text-lg text-[#9E532E] font-tabular">
                    ₹{totalAmount.toFixed(0)}
                  </span>
                </div>
              </div>

              {upsells.length > 0 && (
                <div className="bg-[#EFE2D5] border border-[#E3CCB6] rounded-3xl p-4">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] font-bold text-[#56321F] mb-2.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#9E532E]" />
                    Pairs Best With Your Bag
                  </div>
                  <div className="space-y-2">
                    {upsells.map((u) => (
                      <div
                        key={u.id}
                        className="bg-white rounded-2xl p-2.5 border border-[#E8D8C8] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-xl bg-[#EFE2D5] shrink-0 overflow-hidden">
                            <CafeItemPhoto item={u} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="font-semibold text-[#2C1A11] truncate">{u.name}</span>
                              <span className="font-mono font-bold text-[#9E532E] shrink-0 font-tabular">
                                ₹{Number(u.price).toFixed(0)}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#7D6657] truncate">{u.pitch}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => addItem(u)}
                          className="px-3 py-1.5 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold shrink-0 flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3.5">
                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#56321F] mb-1.5">
                    Your Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#7D6657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g., Aarav"
                      className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border border-[#E8D8C8] focus:outline-none focus:border-[#9E532E] text-sm font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#56321F] mb-1.5">
                    WhatsApp Number *{' '}
                    <span className="font-sans font-normal normal-case tracking-normal text-[#7D6657]">
                      (for Token # &amp; ready alert)
                    </span>
                  </label>
                  <div className="relative">
                    <MessageCircle className="w-4 h-4 text-emerald-700 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="10-digit WhatsApp number"
                      className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border border-[#E8D8C8] focus:outline-none focus:border-emerald-700 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#56321F] mb-1.5">
                    Kitchen Note{' '}
                    <span className="font-sans font-normal normal-case tracking-normal text-[#7D6657]">
                      (optional)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g., Extra hot, side of coconut chutney"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white border border-[#E8D8C8] focus:outline-none focus:border-[#9E532E] text-sm"
                  />
                </div>
              </div>

              {checkoutError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-2xl p-3 font-medium">
                  {checkoutError}
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-[#7D6657]">
                <ChefHat className="w-4 h-4 text-[#9E532E] shrink-0" />
                <span>
                  Kitchen starts immediately after payment · Est. pickup{' '}
                  <strong className="text-[#2C1A11]">~{eta.estimatedMinutes} mins</strong>
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting || totalItems === 0}
                className="w-full py-4 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white font-sans font-bold text-sm sm:text-base shadow-pill transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <span>
                  {submitting
                    ? 'Creating Payment Session…'
                    : `Pay ₹${totalAmount.toFixed(0)} & Get Token`}
                </span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MY ORDERS & LIVE STATUS DRAWER */}
      {ordersDrawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 animate-fade-overlay flex items-end sm:items-center justify-center"
          onClick={() => setOrdersDrawerOpen(false)}
        >
          <div
            className="animate-sheet-up bg-[#FAF3EC] w-full sm:max-w-lg max-h-[88vh] overflow-y-auto hide-scrollbar rounded-t-[32px] sm:rounded-[32px] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-[#FAF3EC]/95 backdrop-blur border-b border-[#E8D8C8] px-6 py-4 flex items-center justify-between z-10">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E]">
                  Live Token History
                </span>
                <h2 className="font-display font-bold text-lg text-[#2C1A11]">
                  Your Counter Orders
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => syncSavedOrders()}
                  disabled={refreshingOrders}
                  className="w-9 h-9 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] flex items-center justify-center text-[#2C1A11]"
                  aria-label="Refresh order statuses"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshingOrders ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setOrdersDrawerOpen(false)}
                  className="w-9 h-9 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] flex items-center justify-center text-[#2C1A11]"
                  aria-label="Close orders drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-3">
              {recentOrders.length === 0 ? (
                <div className="rounded-3xl bg-white border border-[#E8D8C8] p-8 text-center space-y-2">
                  <ReceiptText className="w-8 h-8 text-[#9E532E] mx-auto" />
                  <p className="font-display font-bold text-base text-[#2C1A11]">
                    No orders on this phone yet
                  </p>
                  <p className="text-xs text-[#7D6657]">
                    Once you pay for an order, your live Token # and past receipts stay right here
                    even when starting a new order.
                  </p>
                </div>
              ) : (
                recentOrders.map((ord) => {
                  const isReady = ord.status === 'ready';
                  const isPreparing = ord.status === 'preparing';
                  const isCompleted = ord.status === 'completed';
                  const orderTime = ord.paid_at || ord.created_at;
                  const timeLabel = orderTime
                    ? new Date(orderTime).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';

                  return (
                    <div
                      key={ord.id}
                      className={`rounded-3xl border p-4 space-y-3 transition ${
                        isReady
                          ? 'bg-[#EEFBF3] border-[#A7DFBE]'
                          : 'bg-white border-[#E8D8C8] shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-xl text-[#2C1A11] font-tabular">
                              #{ord.token_no || ord.id}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] px-2.5 py-0.5 rounded-full font-bold ${
                                isReady
                                  ? 'bg-emerald-600 text-white'
                                  : isPreparing
                                  ? 'bg-amber-300 text-[#2C1A11]'
                                  : isCompleted
                                  ? 'bg-[#EFE2D5] text-[#56321F]'
                                  : 'bg-[#56321F] text-[#EED7C5]'
                              }`}
                            >
                              {isReady ? (
                                <BellRing className="w-3 h-3" />
                              ) : isPreparing ? (
                                <ChefHat className="w-3 h-3" />
                              ) : isCompleted ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              {isReady
                                ? 'Ready at Counter'
                                : isPreparing
                                ? 'Being Crafted'
                                : isCompleted
                                ? 'Collected'
                                : 'Paid & Queued'}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-[#7D6657] mt-1">
                            {ord.customer_name} {timeLabel ? `· ${timeLabel}` : ''}{' '}
                            {ord.whatsapp_number ? `· ${formatDisplayPhone(ord.whatsapp_number)}` : ''}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-base text-[#2C1A11] font-tabular">
                          ₹{Number(ord.total_amount || 0).toFixed(0)}
                        </span>
                      </div>

                      <div className="text-xs text-[#56321F] space-y-1">
                        {(ord.items || []).map((item: any, idx: number) => (
                          <div key={idx} className="flex justify-between gap-2">
                            <span className="truncate">
                              <strong className="font-mono text-[#9E532E] mr-1">
                                {item.qty}×
                              </strong>
                              {item.name}
                            </span>
                            <span className="font-mono text-[#7D6657] shrink-0 font-tabular">
                              ₹{(Number(item.price || 0) * item.qty).toFixed(0)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenOrderPass(ord)}
                          className="flex-1 py-2.5 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                        >
                          <span>{isCompleted ? 'View Receipt' : 'View Live Pass'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReorderItems(ord)}
                          className="px-4 py-2.5 rounded-full bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E8D8C8] text-[#2C1A11] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-[#9E532E]" />
                          <span>Reorder</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      <PaymentModal
        checkoutData={checkoutSession}
        onSuccess={handlePaymentSuccess}
        onClose={() => setCheckoutSession(null)}
        onError={(msg: string) => {
          setCheckoutSession(null);
          setCheckoutError(msg);
        }}
      />
    </div>
  );
}

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Clock,
  ShoppingBag,
  Sparkles,
  Search,
  Plus,
  Minus,
  X,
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
} from 'lucide-react';
import { getMenu, getCartUpsells, createCheckout, getOrderStatus } from '../services/api';
import { subscribeRoom } from '../services/realtime';
import { unlockAudio, playSoundForOrderStatus } from '../services/sound';
import { getOrderHistory, saveOrderToHistory } from '../services/orderHistory';
import PaymentModal from '../components/PaymentModal';
import TokenTrackerCard from '../components/TokenTrackerCard';
import {
  CafeItemPhoto,
  FloatingBean3D,
  CaramelBrushUnderline,
  CounterSealStamp,
  getCategoryIcon,
  getItemCustomOptions,
} from '../components/CafeArtwork';

const CUSTOMER_STORAGE_KEY = 'garix_counter_customer';

function getTimeGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good Morning';
  if (hr < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatDisplayPhone(raw = '') {
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91 ${digits}`;
  return `+${digits}`;
}

function Menu() {
  const [menuItems, setMenuItems] = useState([]);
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
  const [cart, setCart] = useState({});
  const [itemCustomizations, setItemCustomizations] = useState({});
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Dish detail & customization sheet
  const [detailItem, setDetailItem] = useState(null);
  const [customChoicePrimary, setCustomChoicePrimary] = useState('');
  const [customChoiceSecondary, setCustomChoiceSecondary] = useState('');

  // Checkout drawer & customer fields
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [upsells, setUpsells] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);

  // Active payment & post-payment token state + local order history
  const [checkoutSession, setCheckoutSession] = useState(null);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [recentOrders, setRecentOrders] = useState(() => getOrderHistory());
  const [ordersDrawerOpen, setOrdersDrawerOpen] = useState(false);
  const [refreshingOrders, setRefreshingOrders] = useState(false);
  const lastKnownStatusesRef = useRef({});
  const syncOrdersInFlightRef = useRef(false);
  const [ordersWsLive, setOrdersWsLive] = useState(false);
  const menuSectionRef = useRef(null);
  const [scrollY, setScrollY] = useState(0);
  const [activeDeckIdx, setActiveDeckIdx] = useState(1);
  const [reduceMotion, setReduceMotion] = useState(false);

  // Swipe support for signature 3D carousel
  const touchStartXRef = useRef(null);
  const touchStartYRef = useRef(null);
  const mouseStartXRef = useRef(null);

  const handleDeckTouchStart = (e) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleDeckTouchEnd = (e) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0].clientX;
    const endY = e.changedTouches[0].clientY;
    const diffX = endX - touchStartXRef.current;
    const diffY = endY - touchStartYRef.current;
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 24) {
      if (diffX < 0) {
        setActiveDeckIdx((prev) => (prev + 1) % 3);
      } else {
        setActiveDeckIdx((prev) => (prev - 1 + 3) % 3);
      }
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  const handleDeckMouseDown = (e) => {
    mouseStartXRef.current = e.clientX;
  };

  const handleDeckMouseUp = (e) => {
    if (mouseStartXRef.current === null) return;
    const diffX = e.clientX - mouseStartXRef.current;
    if (Math.abs(diffX) > 35) {
      if (diffX < 0) {
        setActiveDeckIdx((prev) => (prev + 1) % 3);
      } else {
        setActiveDeckIdx((prev) => (prev - 1 + 3) % 3);
      }
    }
    mouseStartXRef.current = null;
  };

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) {
      setReduceMotion(true);
      return;
    }
    let rafId = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        setScrollY(window.scrollY || 0);
        rafId = null;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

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
      const results = await Promise.allSettled(targets.map((o) => getOrderStatus(o.id)));
      let updatedList = ordersList;
      let changedStatus = null;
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

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOMER_STORAGE_KEY) || 'null');
      if (saved?.name) setCustomerName(saved.name);
      if (saved?.whatsapp) setWhatsappNumber(saved.whatsapp);
    } catch {
      // Ignore storage errors
    }
    const stored = getOrderHistory();
    stored.forEach((o) => {
      lastKnownStatusesRef.current[o.id] = o.status;
    });
    setRecentOrders(stored);
    fetchMenu();
    if (stored.length > 0) {
      syncSavedOrders(stored);
    }
  }, []);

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

  // Curated 3 signature dishes for the Nomad-inspired 3D fanned card deck
  const showcaseItems = useMemo(() => {
    if (menuItems.length < 3) return menuItems;
    const picks = [
      menuItems.find((m) => m.name.toLowerCase().includes('filter')),
      menuItems.find((m) => m.name.toLowerCase().includes('vietnamese')),
      menuItems.find((m) => m.name.toLowerCase().includes('dosa')),
    ].filter(Boolean);
    if (picks.length === 3) return picks;
    return menuItems.slice(0, 3);
  }, [menuItems]);

  // Real-time status sync for active orders while browsing /menu
  const activeOrderIdsKey = activeOrders.map((o) => o.id).join(',');
  useEffect(() => {
    if (!activeOrderIdsKey || completedOrder) {
      setOrdersWsLive(false);
      return;
    }
    const ids = activeOrderIdsKey.split(',').filter(Boolean);
    const connectedRooms = new Set();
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
          'order-updated': (updated) => {
            if (!updated || !updated.id) return;
            const prevStatus = lastKnownStatusesRef.current[updated.id];
            if (updated.status && updated.status !== prevStatus) {
              lastKnownStatusesRef.current[updated.id] = updated.status;
              playSoundForOrderStatus(updated.status);
            }
            setRecentOrders(saveOrderToHistory(updated));
          },
          'whatsapp-dispatched': (log) => {
            if (!log || !log.order_id) return;
            setRecentOrders((prev) =>
              prev.map((o) => {
                if (String(o.id) !== String(log.order_id)) return o;
                const nextOrder = {
                  ...o,
                  whatsappLogs: [...(o.whatsappLogs || []).filter((l) => l.id !== log.id), log],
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

  // Low-connectivity adaptive background sync for active orders on /menu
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

  const categories = useMemo(() => {
    const cats = new Set(menuItems.map((m) => m.category || 'Signature'));
    return ['All', ...Array.from(cats)];
  }, [menuItems]);

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      const catOk = selectedCategory === 'All' || item.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const queryOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const addItem = (item) => {
    setCart((prev) => ({
      ...prev,
      [item.id]: {
        ...item,
        qty: (prev[item.id]?.qty || 0) + 1,
      },
    }));
  };

  const removeItem = (item) => {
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

  const openItemDetailSheet = (item) => {
    const opts = getItemCustomOptions(item);
    const existing = itemCustomizations[item.id];
    setDetailItem(item);
    setCustomChoicePrimary(existing?.primary || opts.primaryChoices[0]);
    setCustomChoiceSecondary(existing?.secondary || opts.secondaryChoices[0]);
  };

  const saveCustomizationAndAdd = () => {
    if (!detailItem) return;
    setItemCustomizations((prev) => ({
      ...prev,
      [detailItem.id]: {
        primary: customChoicePrimary,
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

  const handleCheckoutSubmit = async (e) => {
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
    } catch (err) {
      setCheckoutError(err.response?.data?.error || 'Could not start payment. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaymentSuccess = ({ order }) => {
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

  const handleOpenOrderPass = async (order) => {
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

  const handleReorderItems = (order) => {
    if (!order?.items?.length) return;
    setCart((prev) => {
      const next = { ...prev };
      order.items.forEach((orderedItem) => {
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
    return (
      <div className="min-h-screen bg-[#FAF3EC] flex items-center justify-center p-6">
        <div className="text-center">
          <div className="w-11 h-11 rounded-full border-[3px] border-[#9E532E] border-t-transparent animate-spin mx-auto mb-3.5" />
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#7D6657]">
            Brewing Menu…
          </p>
        </div>
      </div>
    );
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
  const cupLift = -Math.min(motionOffset, 240) * 0.045;
  const cupTiltX = Math.min(motionOffset * 0.032, 7.5);
  const cupTiltZ = Math.min(motionOffset * 0.014, 3);

  return (
    <div className="min-h-screen bg-[#FAF3EC] text-[#2C1A11] pb-32 overflow-x-hidden">
      {/* TOP CREAM HEADER + FLOATING 3D BEANS + HOVERING COFFEE CUP */}
      <header className="relative pt-4 pb-2">
        {/* Soft warm organic backdrop blob */}
        <div
          className="pointer-events-none absolute -top-12 -left-12 w-48 h-48 rounded-full bg-[#EED7C5]/75 blur-[1px]"
          aria-hidden="true"
        />

        <div className="max-w-2xl mx-auto px-4 relative z-10">
          {/* Restrained Floating 3D Depth Coffee Beans around Hero */}
          <div
            className="pointer-events-none absolute right-1 top-14 z-0"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.08}px, 0)` }}
          >
            <FloatingBean3D className="w-6 h-7 sm:w-7 sm:h-9 bean-drift-a" rotation={28} blur />
          </div>
          <div
            className="pointer-events-none absolute right-28 sm:right-48 top-20 z-20"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.14}px, 0)` }}
          >
            <FloatingBean3D className="w-6 h-8 sm:w-8 sm:h-10 bean-drift-b" rotation={-32} />
          </div>
          <div
            className="pointer-events-none absolute -left-1 top-64 sm:top-72 z-20"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.1}px, 0)` }}
          >
            <FloatingBean3D className="w-5 h-6 bean-drift-a" rotation={42} blur />
          </div>

          {/* Additional Floating 3D Coffee Beans down the page */}
          <div
            className="pointer-events-none absolute -right-3 sm:right-2 top-[340px] z-0 opacity-80"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.11}px, 0)` }}
          >
            <FloatingBean3D className="w-5 h-7 sm:w-6 sm:h-8 bean-drift-c" rotation={18} />
          </div>
          <div
            className="pointer-events-none absolute -left-2 sm:left-1 top-[420px] z-0 opacity-65"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.07}px, 0)` }}
          >
            <FloatingBean3D className="w-4 h-6 bean-drift-a" rotation={-25} blur />
          </div>
          <div
            className="pointer-events-none absolute -right-2 sm:right-4 top-[680px] z-0 opacity-80"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.13}px, 0)` }}
          >
            <FloatingBean3D className="w-6 h-8 bean-drift-b" rotation={34} />
          </div>
          <div
            className="pointer-events-none absolute -left-2 sm:left-2 top-[760px] z-0 opacity-65"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.09}px, 0)` }}
          >
            <FloatingBean3D className="w-4 h-6 bean-drift-c" rotation={-15} blur />
          </div>
          <div
            className="pointer-events-none absolute -right-2 sm:right-3 top-[1080px] z-0 opacity-75"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.12}px, 0)` }}
          >
            <FloatingBean3D className="w-5 h-7 bean-drift-a" rotation={22} />
          </div>
          <div
            className="pointer-events-none absolute -left-2 sm:left-3 top-[1340px] z-0 opacity-60"
            style={{ transform: `translate3d(0, ${-motionOffset * 0.08}px, 0)` }}
          >
            <FloatingBean3D className="w-5 h-7 bean-drift-b" rotation={-38} blur />
          </div>

          {/* Compact Top Greeting & Orders / Queue Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#7D6657] truncate">
                {getTimeGreeting()}
                {customerName ? `, ${customerName}` : ''}
              </p>
              <p className="font-display font-bold text-base text-[#2C1A11] truncate">
                {cafe.cafe_name}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E8D8C8] px-3 py-1.5 text-xs font-semibold text-[#2C1A11] shadow-sm font-tabular">
                <Clock className="w-3.5 h-3.5 text-[#9E532E]" />
                <span>~{eta.estimatedMinutes}m</span>
              </span>

              <button
                type="button"
                onClick={() => {
                  setOrdersDrawerOpen(true);
                  syncSavedOrders();
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#56321F] hover:bg-[#432617] text-white px-3.5 py-1.5 text-xs font-semibold shadow-sm transition"
              >
                <ReceiptText className="w-3.5 h-3.5 text-[#EED7C5]" />
                <span>
                  {activeOrders.length > 0
                    ? `Orders · ${activeOrders.length}`
                    : recentOrders.length > 0
                    ? `Orders (${recentOrders.length})`
                    : 'Orders'}
                </span>
                {activeOrders.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot" />
                )}
              </button>
            </div>
          </div>

          {/* Editorial Headline with Nomad-style Hand-Drawn Underline */}
          <div className="mt-5 pr-28 sm:pr-40 relative z-10">
            <h1 className="font-display font-bold text-[34px] sm:text-[42px] leading-[1.03] tracking-[-0.025em] text-[#2C1A11]">
              Good coffee
              <span className="block text-[#9E532E] relative w-fit">
                good mood
                <CaramelBrushUnderline className="w-full h-2.5 -mt-0.5" />
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-[#7D6657] mt-2 leading-relaxed max-w-[230px] sm:max-w-xs">
              Crafted to brighten your day — quick counter pickup with zero lines.
            </p>
          </div>

          {/* CURVED ESPRESSO WELCOME DASHBOARD WITH SCROLL-RESPONSIVE 3D HOVERING COFFEE CUP */}
          <div className="mt-10 sm:mt-12 relative rounded-[30px] bg-[#56321F] text-white p-5 sm:p-6 shadow-crevio">
            <div
              className="absolute -top-20 sm:-top-24 right-3 sm:right-5 w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden border-[5px] border-[#FAF3EC] shadow-[0_22px_40px_-10px_rgba(44,26,17,0.48)] bg-[#F7EFE7] transition-transform duration-150 will-change-transform"
              style={{
                transform: `perspective(900px) translate3d(0, ${cupLift}px, 0) rotateX(${cupTiltX}deg) rotateZ(${cupTiltZ}deg)`,
              }}
            >
              <img
                src="/images/hero-latte.jpg"
                alt="Freshly poured specialty latte"
                className="w-full h-full object-cover scale-110"
              />
            </div>

            <div className="pr-36 sm:pr-44 space-y-3">
              {primaryActiveOrder ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[#EED7C5] bg-white/10 px-2.5 py-1 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 pulse-dot" />
                    Token #{primaryActiveOrder.token_no || primaryActiveOrder.id} Live
                  </span>
                  <p className="font-display font-semibold text-base sm:text-lg leading-snug">
                    {primaryActiveOrder.status === 'ready'
                      ? 'Your order is ready at the counter!'
                      : 'Your order is in the kitchen queue.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleOpenOrderPass(primaryActiveOrder)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#9E532E] hover:bg-[#B26037] text-white px-4 py-2 text-xs font-semibold shadow-sm transition"
                  >
                    <span>View Live Pass</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <p className="font-display font-semibold text-base sm:text-xl leading-snug text-[#FAF3EC]">
                    Welcome to your{' '}
                    <span className="italic text-[#EED7C5]">favorite</span> coffee spot.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      menuSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#9E532E] hover:bg-[#B26037] text-white px-4 py-2 text-xs font-semibold shadow-sm transition"
                  >
                    <span>Explore Menu</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* MAIN MENU SECTION */}
      <div ref={menuSectionRef} className="max-w-2xl mx-auto px-4 pt-4 space-y-5">
        {/* Live Active Orders Strip (whenever multiple orders are open) */}
        {activeOrders.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E] font-semibold">
                Active Orders ({activeOrders.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setOrdersDrawerOpen(true);
                  syncSavedOrders();
                }}
                className="text-xs font-semibold text-[#56321F] underline underline-offset-2"
              >
                All Orders ({recentOrders.length})
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto hide-scrollbar pb-0.5">
              {activeOrders.map((ord) => {
                const isReady = ord.status === 'ready';
                const isPreparing = ord.status === 'preparing';
                return (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => handleOpenOrderPass(ord)}
                    className={`shrink-0 min-w-[230px] flex-1 rounded-2xl p-3 border text-left transition flex items-center justify-between gap-3 shadow-sm ${
                      isReady
                        ? 'bg-[#E5F7EC] border-[#A7DFBE] text-[#0E2E1C]'
                        : 'bg-white border-[#E8D8C8] text-[#2C1A11]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isReady ? 'bg-emerald-600 text-white' : 'bg-[#9E532E] text-white'
                        }`}
                      >
                        {isReady ? (
                          <BellRing className="w-4 h-4" />
                        ) : isPreparing ? (
                          <ChefHat className="w-4 h-4" />
                        ) : (
                          <Clock className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-sm">
                            #{ord.token_no || ord.id}
                          </span>
                          <span className="text-[11px] font-bold uppercase tracking-wide truncate">
                            {isReady
                              ? 'Ready for Pickup'
                              : isPreparing
                              ? 'Being Crafted'
                              : 'Queued'}
                          </span>
                        </div>
                        <p className="text-[11px] opacity-80 truncate">
                          {(ord.items || []).map((i) => `${i.qty}× ${i.name}`).join(', ') ||
                            `₹${Number(ord.total_amount || 0).toFixed(0)}`}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0 opacity-70" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* NOMAD-INSPIRED 3D FANNED SIGNATURE DECK */}
        {showcaseItems.length === 3 && (
          <section className="pt-2 pb-3 relative">
            <div
              className="text-center mb-3.5 transition-transform duration-200"
              style={{ transform: `translate3d(0, ${-Math.min(motionOffset * 0.02, 6)}px, 0)` }}
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#7D6657]">
                Daily Rituals
              </span>
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#2C1A11] mt-0.5">
                Come for coffee,{' '}
                <span className="relative inline-block text-[#9E532E]">
                  stay for more.
                  <CaramelBrushUnderline className="w-full h-2 -mt-0.5" />
                </span>
              </h2>
            </div>

            <div
              className="relative h-[252px] sm:h-[274px] flex items-center justify-center perspective-stage overflow-visible touch-pan-y cursor-grab active:cursor-grabbing select-none"
              onTouchStart={handleDeckTouchStart}
              onTouchEnd={handleDeckTouchEnd}
              onMouseDown={handleDeckMouseDown}
              onMouseUp={handleDeckMouseUp}
            >
              {showcaseItems.map((item, idx) => {
                const count = showcaseItems.length;
                let offset = idx - activeDeckIdx;
                if (offset > 1) offset -= count;
                if (offset < -1) offset += count;
                const isCenter = offset === 0;

                const transform = isCenter
                  ? 'translate3d(0%, 0px, 34px) rotateY(0deg) rotateZ(0deg) scale(1)'
                  : offset < 0
                  ? 'translate3d(-54%, 12px, -45px) rotateY(16deg) rotateZ(-6deg) scale(0.88)'
                  : 'translate3d(54%, 12px, -45px) rotateY(-16deg) rotateZ(6deg) scale(0.88)';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isCenter) {
                        openItemDetailSheet(item);
                      } else {
                        setActiveDeckIdx(idx);
                      }
                    }}
                    className={`preserve-3d absolute w-[184px] sm:w-[212px] h-[230px] sm:h-[252px] rounded-[26px] overflow-hidden border-2 text-left transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isCenter
                        ? 'z-20 border-white shadow-[0_24px_45px_-14px_rgba(44,26,17,0.38)] brightness-100 hover:scale-[1.02] active:scale-[0.98]'
                        : 'z-10 border-[#E8D8C8] shadow-md brightness-[0.85] hover:brightness-95'
                    }`}
                    style={{ transform }}
                  >
                    <CafeItemPhoto item={item} />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#170D07]/95 via-[#170D07]/50 to-transparent" />
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                      <span className="rounded-full bg-white/90 backdrop-blur px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#2C1A11]">
                        {isCenter ? 'Spotlight' : item.category?.split(' ')[0]}
                      </span>
                      <span className="rounded-full bg-[#2C1A11]/85 text-[#EED7C5] px-2 py-0.5 font-mono text-[10px] font-bold font-tabular">
                        ₹{Number(item.price).toFixed(0)}
                      </span>
                    </div>
                    <div className="absolute bottom-3.5 left-3.5 right-3.5 text-white">
                      <p className="font-display font-bold text-base leading-tight line-clamp-1">
                        {item.name}
                      </p>
                      {isCenter && (
                        <p className="text-[11px] font-mono text-[#EED7C5] mt-1 flex items-center gap-1 font-medium">
                          Tap to customize <span>→</span>
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Clean Dash & Dot Pagination */}
            <div className="flex items-center justify-center gap-2 mt-2">
              {showcaseItems.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveDeckIdx(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === activeDeckIdx
                      ? 'w-7 bg-[#9E532E]'
                      : 'w-2 bg-[#D8C6B4] hover:bg-[#B89F89]'
                  }`}
                  aria-label={`Highlight ${item.name}`}
                />
              ))}
            </div>
          </section>
        )}

        {/* Search + Warm Category Filters */}
        <div className="space-y-3">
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

          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-0.5">
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              const CatIcon = getCategoryIcon(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all border ${
                    active
                      ? 'bg-[#9E532E] text-white border-[#9E532E] shadow-sm'
                      : 'bg-white text-[#56321F] border-[#E8D8C8] hover:bg-[#EFE2D5]'
                  }`}
                >
                  <CatIcon className={`w-3.5 h-3.5 ${active ? 'text-[#EED7C5]' : 'text-[#9E532E]'}`} />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section Heading */}
        <div className="flex items-end justify-between gap-2">
          <h2 className="font-display font-bold text-xl text-[#2C1A11]">
            Fresh from the bar
          </h2>
          <span className="font-mono text-[11px] font-semibold text-[#7D6657]">
            {filteredItems.length} items
          </span>
        </div>

        {/* 2-COLUMN PHOTO MENU GRID (Simple, Fast & Visual) */}
        <main className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {filteredItems.map((item) => {
            const qty = cart[item.id]?.qty || 0;
            const pref = itemCustomizations[item.id];
            return (
              <article
                key={item.id}
                className="bg-white rounded-[24px] p-2.5 border border-[#EFE3D7] shadow-card flex flex-col justify-between group transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_36px_-14px_rgba(44,26,17,0.18)] hover:border-[#9E532E]/40 active:scale-[0.985]"
              >
                <div>
                  {/* Real Stock Photograph Thumbnail */}
                  <button
                    type="button"
                    onClick={() => openItemDetailSheet(item)}
                    className="w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#EFE2D5] relative block text-left"
                  >
                    <CafeItemPhoto
                      item={item}
                      className="transition-transform duration-300 group-hover:scale-105"
                    />
                    <span
                      className="absolute top-2 left-2 w-5 h-5 rounded-md bg-white/95 backdrop-blur flex items-center justify-center shadow-sm"
                      title={item.is_veg ? 'Veg' : 'Non-Veg'}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          item.is_veg ? 'bg-emerald-600' : 'bg-red-600'
                        }`}
                      />
                    </span>
                    <span className="absolute top-2 right-2 rounded-full bg-white/95 backdrop-blur px-2 py-0.5 font-mono text-[10px] font-semibold text-[#2C1A11] shadow-sm">
                      {item.prep_minutes}m
                    </span>
                  </button>

                  {/* Title & 1-Line Flavor Description */}
                  <div
                    onClick={() => openItemDetailSheet(item)}
                    className="px-1 pt-2.5 cursor-pointer"
                  >
                    <h3 className="font-display font-bold text-[14px] sm:text-[15px] text-[#2C1A11] leading-snug line-clamp-1">
                      {item.name}
                    </h3>
                    <p className="text-[11px] text-[#7D6657] line-clamp-1 mt-0.5">
                      {pref ? `${pref.primary} · ${pref.secondary}` : item.description || item.category}
                    </p>
                  </div>
                </div>

                {/* Price + 1-Tap Add or Stepper */}
                <div className="px-1 pt-2.5 pb-0.5 flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-sm text-[#2C1A11] font-tabular">
                    ₹{Number(item.price).toFixed(0)}
                  </span>

                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => addItem(item)}
                      className="w-8 h-8 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white flex items-center justify-center shadow-sm transition active:scale-75 duration-150"
                      aria-label={`Add ${item.name}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="h-8 flex items-center bg-[#2C1A11] text-white rounded-full px-1 shadow-sm">
                      <button
                        type="button"
                        onClick={() => removeItem(item)}
                        className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/15 transition active:scale-75 duration-150"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center font-mono font-bold text-xs font-tabular">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => addItem(item)}
                        className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/15 transition active:scale-75 duration-150"
                        aria-label={`Add more ${item.name}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </main>

        {filteredItems.length === 0 && (
          <div className="text-center py-12 rounded-3xl bg-white border border-[#E8D8C8]">
            <p className="text-sm font-medium text-[#7D6657]">
              No items match "{searchQuery}".
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="mt-3 px-5 py-2 rounded-full bg-[#9E532E] text-white text-xs font-semibold"
            >
              Show All Items
            </button>
          </div>
        )}

        {/* Editorial Footer with Architectural Rotating Counter Seal */}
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
            style={{ transform: `rotate(${scrollY * 0.12}deg)` }}
            className="transition-transform duration-100 ease-out"
          >
            <CounterSealStamp className="shrink-0" />
          </div>
        </footer>
      </div>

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

      {/* ITEM DETAIL & SIMPLE CUSTOMIZATION SHEET (Reference Image 1 Right / Image 2 Right) */}
      {detailItem && detailOpts && (
        <div
          className="fixed inset-0 z-40 bg-black/55 animate-fade-overlay flex items-end sm:items-center justify-center"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="animate-sheet-up bg-[#FAF3EC] w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Warm Espresso Photo Stage */}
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

            {/* White Rounded Sheet */}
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
              {/* Cart Recap */}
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

              {/* AI Smart Cart Upsells */}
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

              {/* Customer Name & WhatsApp Number */}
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
                        {(ord.items || []).map((item, idx) => (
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
        onError={(msg) => {
          setCheckoutSession(null);
          setCheckoutError(msg);
        }}
      />
    </div>
  );
}

export default Menu;

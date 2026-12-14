import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ArrowRight,
  Check,
  ChefHat,
  MessageCircle,
  Minus,
  Plus,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { createCheckout, getCartUpsells, getMenu, getOrderStatus } from '../services/api';
import { subscribeRoom } from '../services/realtime';
import { playSoundForOrderStatus, unlockAudio } from '../services/sound';
import { getOrderHistory, saveOrderToHistory } from '../services/orderHistory';
import { buildCategoryGroups } from '../data/menuData';
import PaymentModal from '../components/PaymentModal';
import TokenTrackerCard from '../components/TokenTrackerCard';
import { CafeItemPhoto, getItemCustomOptions } from '../components/CafeArtwork';
import type { CategoryGroup, ItemCustomization, MenuItem } from '../types/menu';

export type DockTab = 'orders' | 'ai' | 'categories' | null;

const CUSTOMER_STORAGE_KEY = 'garix_counter_customer';
const CART_STORAGE_KEY = 'garix_counter_cart_v1';
const CUSTOM_STORAGE_KEY = 'garix_counter_custom_v1';
const TABLE_STORAGE_KEY = 'garix_counter_table_v1';

function readInitialTableNo(): number | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('table');
    if (raw !== null) {
      const normalized = raw.trim().toLowerCase();
      if (!normalized || normalized === 'counter' || normalized === '0' || normalized === 'none') {
        sessionStorage.removeItem(TABLE_STORAGE_KEY);
        return null;
      }
      const parsed = Number(normalized);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 200) {
        sessionStorage.setItem(TABLE_STORAGE_KEY, String(parsed));
        return parsed;
      }
    }
    const saved = sessionStorage.getItem(TABLE_STORAGE_KEY);
    if (saved) {
      const parsed = Number(saved);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 200) return parsed;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function formatDisplayPhone(raw = '') {
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91 ${digits}`;
  return `+${digits}`;
}

interface MenuStoreContextValue {
  menuItems: MenuItem[];
  categoryGroups: CategoryGroup[];
  cafe: {
    cafe_name: string;
    tagline: string;
    ai_upsells_enabled: boolean;
  };
  eta: {
    estimatedMinutes: number;
    ordersAhead: number;
    loadLabel: string;
  };
  loading: boolean;
  error: string | null;
  fetchMenu: () => Promise<void>;
  cart: Record<number, MenuItem & { qty: number }>;
  cartItems: Array<MenuItem & { qty: number }>;
  itemCustomizations: Record<number, ItemCustomization>;
  totalAmount: number;
  totalItems: number;
  addItem: (
    item: MenuItem,
    customOverride?: { primary?: string; secondary?: string }
  ) => void;
  removeItem: (item: MenuItem) => void;
  openItemDetailSheet: (item: MenuItem) => void;
  activeDockTab: DockTab;
  setActiveDockTab: (tab: DockTab) => void;
  pendingAiQuery: string | null;
  openAiWithQuery: (query?: string) => void;
  clearPendingAiQuery: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  checkoutOpen: boolean;
  setCheckoutOpen: (open: boolean) => void;
  ordersDrawerOpen: boolean;
  setOrdersDrawerOpen: (open: boolean) => void;
  recentOrders: any[];
  activeOrders: any[];
  primaryActiveOrder: any;
  refreshingOrders: boolean;
  syncSavedOrders: (ordersList?: any[]) => Promise<void>;
  handleOpenOrderPass: (order: any) => Promise<void>;
  handleReorderItems: (order: any) => void;
  completedOrder: any;
  handleNewOrder: () => void;
  tableNo: number | null;
  setTableNo: (table: number | null) => void;
}

const MenuStoreContext = createContext<MenuStoreContextValue | null>(null);

export function useMenuStore() {
  const ctx = useContext(MenuStoreContext);
  if (!ctx) {
    throw new Error('useMenuStore must be used inside MenuStoreProvider');
  }
  return ctx;
}

export function MenuStoreProvider({ children }: { children: ReactNode }) {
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
  const [cart, setCart] = useState<Record<number, MenuItem & { qty: number }>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(CART_STORAGE_KEY) || '{}') || {};
    } catch {
      return {};
    }
  });
  const [itemCustomizations, setItemCustomizations] = useState<Record<number, ItemCustomization>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(CUSTOM_STORAGE_KEY) || '{}') || {};
    } catch {
      return {};
    }
  });

  const [activeDockTab, setActiveDockTab] = useState<DockTab>(null);
  const [pendingAiQuery, setPendingAiQuery] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableNo, setTableNoState] = useState<number | null>(readInitialTableNo);

  const setTableNo = (next: number | null) => {
    const valid =
      next !== null && Number.isInteger(Number(next)) && Number(next) >= 1 && Number(next) <= 200
        ? Number(next)
        : null;
    setTableNoState(valid);
    try {
      if (valid) sessionStorage.setItem(TABLE_STORAGE_KEY, String(valid));
      else sessionStorage.removeItem(TABLE_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const searchOpen = activeDockTab === 'ai';
  const setSearchOpen = (open: boolean) => setActiveDockTab(open ? 'ai' : null);
  const ordersDrawerOpen = activeDockTab === 'orders';
  const setOrdersDrawerOpen = (open: boolean) => setActiveDockTab(open ? 'orders' : null);

  const openAiWithQuery = (query?: string) => {
    const clean = String(query || '').trim();
    if (clean) {
      setPendingAiQuery(clean);
    }
    setActiveDockTab('ai');
  };

  const clearPendingAiQuery = () => setPendingAiQuery(null);

  // Dish detail & customization sheet
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [customChoicePrimary, setCustomChoicePrimary] = useState('');
  const [customChoiceSecondary, setCustomChoiceSecondary] = useState('');

  // Checkout drawer & customer fields
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cash' | 'split'>('online');
  const [splitOnlineAmount, setSplitOnlineAmount] = useState<string>('');
  const [upsells, setUpsells] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Active payment & post-payment token state + local order history
  const [checkoutSession, setCheckoutSession] = useState<any>(null);
  const [completedOrder, setCompletedOrder] = useState<any>(null);
  const [recentOrders, setRecentOrders] = useState<any[]>(() => getOrderHistory());
  const [refreshingOrders, setRefreshingOrders] = useState(false);
  const [ordersWsLive, setOrdersWsLive] = useState(false);
  const lastKnownStatusesRef = useRef<Record<number, string>>({});
  const syncOrdersInFlightRef = useRef(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      sessionStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(itemCustomizations));
    } catch {
      // Ignore storage errors
    }
  }, [itemCustomizations]);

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

  const primaryActiveOrder = useMemo(
    () =>
      activeOrders.find((o) => o.status === 'ready') ||
      activeOrders.find((o) => o.status === 'preparing') ||
      activeOrders[0] ||
      null,
    [activeOrders]
  );

  const categoryGroups = useMemo(() => buildCategoryGroups(menuItems), [menuItems]);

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

  const cartItemIdsKey = useMemo(
    () =>
      cartItems
        .map((i) => i.id)
        .sort((a, b) => a - b)
        .join(','),
    [cartItems]
  );

  useEffect(() => {
    if (!checkoutOpen || !cartItemIdsKey) {
      setUpsells([]);
      return;
    }
    let cancelled = false;
    const ids = cartItemIdsKey.split(',').map(Number).filter(Boolean);
    getCartUpsells(ids)
      .then((res) => {
        if (!cancelled) setUpsells(res.suggestions || []);
      })
      .catch(() => {
        if (!cancelled) setUpsells([]);
      });
    return () => {
      cancelled = true;
    };
  }, [checkoutOpen, cartItemIdsKey]);

  const addItem = (
    item: MenuItem,
    customOverride?: { primary?: string; secondary?: string }
  ) => {
    setCart((prev) => ({
      ...prev,
      [item.id]: {
        ...item,
        qty: (prev[item.id]?.qty || 0) + 1,
      },
    }));
    if (customOverride && (customOverride.primary || customOverride.secondary)) {
      const opts = getItemCustomOptions(item);
      setItemCustomizations((prev) => ({
        ...prev,
        [item.id]: {
          primaryLabel: opts.primaryLabel,
          primary: customOverride.primary || prev[item.id]?.primary || opts.primaryChoices[0],
          secondaryLabel: opts.secondaryLabel,
          secondary: customOverride.secondary || prev[item.id]?.secondary || opts.secondaryChoices[0],
        },
      }));
    }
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

    const parsedOnlineAmount = Number(splitOnlineAmount);
    if (paymentMethod === 'split') {
      if (!Number.isFinite(parsedOnlineAmount) || parsedOnlineAmount <= 0 || parsedOnlineAmount >= totalAmount) {
        setCheckoutError(
          `Enter an online amount between ₹1 and ₹${Math.max(1, Math.floor(totalAmount) - 1)} for custom split.`
        );
        return;
      }
    }

    try {
      setSubmitting(true);
      const session = await createCheckout({
        customer_name: customerName.trim(),
        whatsapp_number: whatsappNumber.trim(),
        notes: combinedNotes,
        table_no: tableNo,
        payment_method: paymentMethod,
        online_amount: paymentMethod === 'split' ? parsedOnlineAmount : undefined,
        items: cartItems.map((item) => ({
          menu_item_id: item.id,
          qty: item.qty,
        })),
      });
      if (session?.instantCash && session?.order) {
        handlePaymentSuccess({ order: session.order });
      } else {
        setCheckoutSession(session);
      }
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
          (m) => m.id === orderedItem.menu_item_id || m.name === orderedItem.name
        );
        if (menuMatch) {
          next[menuMatch.id] = {
            ...menuMatch,
            qty: (next[menuMatch.id]?.qty || 0) + (orderedItem.qty || 1),
          };
        }
      });
      return next;
    });
    setOrdersDrawerOpen(false);
    setActiveDockTab(null);
    setCheckoutOpen(true);
  };

  const handleSetCheckoutOpen = (open: boolean) => {
    if (open) setActiveDockTab(null);
    setCheckoutOpen(open);
  };

  const detailOpts = detailItem ? getItemCustomOptions(detailItem) : null;

  const value: MenuStoreContextValue = {
    menuItems,
    categoryGroups,
    cafe,
    eta,
    loading,
    error,
    fetchMenu,
    cart,
    cartItems,
    itemCustomizations,
    totalAmount,
    totalItems,
    addItem,
    removeItem,
    openItemDetailSheet,
    activeDockTab,
    setActiveDockTab,
    pendingAiQuery,
    openAiWithQuery,
    clearPendingAiQuery,
    searchOpen,
    setSearchOpen,
    checkoutOpen,
    setCheckoutOpen: handleSetCheckoutOpen,
    ordersDrawerOpen,
    setOrdersDrawerOpen,
    recentOrders,
    activeOrders,
    primaryActiveOrder,
    refreshingOrders,
    syncSavedOrders,
    handleOpenOrderPass,
    handleReorderItems,
    completedOrder,
    handleNewOrder,
    tableNo,
    setTableNo,
  };

  return (
    <MenuStoreContext.Provider value={value}>
      {completedOrder ? (
        <TokenTrackerCard
          initialOrder={completedOrder}
          cafeName={cafe.cafe_name}
          onNewOrder={handleNewOrder}
        />
      ) : (
        children
      )}

      {/* ITEM DETAIL & CUSTOMIZATION SHEET */}
      {!completedOrder && detailItem && detailOpts && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 animate-fade-overlay flex items-end sm:items-center justify-center"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="animate-sheet-up bg-[#FAF3EC] w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative w-full h-60 sm:h-64 bg-[#EFE2D5] overflow-hidden">
              <CafeItemPhoto item={detailItem} />
              <div
                className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/15 pointer-events-none"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="w-9 h-9 rounded-full bg-white/95 hover:bg-white text-[#2C1A11] flex items-center justify-center absolute top-4 right-4 shadow-md transition"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="-mt-5 relative z-10 bg-[#FAF3EC] rounded-t-[28px] px-6 pt-5 pb-6 space-y-4">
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
      {!completedOrder && checkoutOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 animate-fade-overlay flex items-end sm:items-center justify-center"
          onClick={() => setCheckoutOpen(false)}
        >
          <div
            className="animate-sheet-up bg-[#FAF3EC] w-full sm:max-w-lg max-h-[92vh] overflow-y-auto hide-scrollbar rounded-t-[32px] sm:rounded-[32px] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-[#FAF3EC]/95 backdrop-blur border-b border-[#E8D8C8] px-6 py-4 flex items-center justify-between z-10">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E]">
                  {tableNo ? `Table #${tableNo} Order` : 'Express Counter Checkout'}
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
                <div className="ai-glare-card border border-[#DFB995] rounded-3xl p-4">
                  <div className="relative z-10">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] font-bold text-[#56321F] mb-2.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#9E532E]" />
                      Pairs Best With Your Bag · Garix AI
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

                {/* Payment Method: Online, Cash, or Custom Split */}
                <div className="bg-white rounded-2xl border border-[#E8D8C8] p-3.5 space-y-3">
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#56321F]">
                    Payment Option
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'online', label: 'Online', sub: 'Full UPI / Card' },
                      { id: 'cash', label: 'Cash', sub: 'Pay at counter' },
                      { id: 'split', label: 'Custom', sub: 'Online + Cash' },
                    ].map((opt) => {
                      const active = paymentMethod === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(opt.id as 'online' | 'cash' | 'split');
                            setCheckoutError(null);
                            if (opt.id === 'split' && !splitOnlineAmount && totalAmount > 1) {
                              setSplitOnlineAmount(String(Math.floor(totalAmount / 2)));
                            }
                          }}
                          className={`px-2.5 py-2 rounded-xl border text-left transition ${
                            active
                              ? 'border-[#9E532E] bg-[#FAF3EC] ring-1 ring-[#9E532E]'
                              : 'border-[#E8D8C8] hover:border-[#9E532E]/40 bg-white'
                          }`}
                        >
                          <p className="text-xs font-bold text-[#2C1A11]">{opt.label}</p>
                          <p className="text-[10px] text-[#7D6657] truncate">{opt.sub}</p>
                        </button>
                      );
                    })}
                  </div>

                  {paymentMethod === 'cash' && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-medium">
                      Order enters kitchen immediately · Pay <strong>₹{totalAmount.toFixed(0)}</strong> cash at counter.
                    </p>
                  )}

                  {paymentMethod === 'split' && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#56321F]">
                          Enter Online Amount (₹)
                        </span>
                        <button
                          type="button"
                          onClick={() => setSplitOnlineAmount(String(Math.floor(totalAmount / 2)))}
                          className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#FAF3EC] text-[#9E532E] border border-[#E8D8C8] hover:bg-[#F1E2D3]"
                        >
                          50 / 50 Split
                        </button>
                      </div>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, Math.floor(totalAmount) - 1)}
                        step="1"
                        value={splitOnlineAmount}
                        onChange={(e) => setSplitOnlineAmount(e.target.value)}
                        placeholder={`1 – ${Math.max(1, Math.floor(totalAmount) - 1)}`}
                        className="w-full px-3.5 py-2 rounded-xl bg-[#FAF3EC]/60 border border-[#E8D8C8] focus:outline-none focus:border-[#9E532E] text-sm font-mono font-bold text-[#2C1A11]"
                      />
                      <div className="flex items-center justify-between text-[11px] font-mono bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 text-amber-900">
                        <span>Online Now: ₹{Number(splitOnlineAmount || 0).toFixed(0)}</span>
                        <span>
                          Cash at Counter: ₹
                          {Math.max(0, totalAmount - Number(splitOnlineAmount || 0)).toFixed(0)}
                        </span>
                      </div>
                    </div>
                  )}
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
                  Kitchen starts immediately after payment ·{' '}
                  {tableNo ? `Serve to Table #${tableNo}` : 'Est. pickup'}{' '}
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
                    ? paymentMethod === 'cash'
                      ? 'Sending Order to Kitchen…'
                      : 'Creating Payment Session…'
                    : paymentMethod === 'cash'
                    ? `Place Cash Order · ₹${totalAmount.toFixed(0)} Due`
                    : paymentMethod === 'split'
                    ? `Pay ₹${Number(splitOnlineAmount || 0).toFixed(0)} Online · ₹${Math.max(
                        0,
                        totalAmount - Number(splitOnlineAmount || 0)
                      ).toFixed(0)} Cash`
                    : tableNo
                    ? `Pay ₹${totalAmount.toFixed(0)} · Serve Table #${tableNo}`
                    : `Pay ₹${totalAmount.toFixed(0)} & Get Token`}
                </span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {!completedOrder && (
        <PaymentModal
          checkoutData={checkoutSession}
          onSuccess={handlePaymentSuccess}
          onClose={() => setCheckoutSession(null)}
          onError={(msg: string) => {
            setCheckoutSession(null);
            setCheckoutError(msg);
          }}
        />
      )}
    </MenuStoreContext.Provider>
  );
}

import { useState, useEffect, useMemo } from 'react';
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
} from 'lucide-react';
import { getMenu, getCartUpsells, createCheckout } from '../services/api';
import { unlockAudio } from '../services/sound';
import PaymentModal from '../components/PaymentModal';
import TokenTrackerCard from '../components/TokenTrackerCard';

const CUSTOMER_STORAGE_KEY = 'garix_counter_customer';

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
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Checkout drawer & customer fields
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [upsells, setUpsells] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);

  // Active payment & post-payment token state
  const [checkoutSession, setCheckoutSession] = useState(null);
  const [completedOrder, setCompletedOrder] = useState(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOMER_STORAGE_KEY) || 'null');
      if (saved?.name) setCustomerName(saved.name);
      if (saved?.whatsapp) setWhatsappNumber(saved.whatsapp);
    } catch {
      // Ignore storage errors
    }
    fetchMenu();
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

  // Fetch AI-paired cart upsells whenever cart changes & checkout is open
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
        notes: notes.trim(),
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
    setNotes('');
    setCompletedOrder(order);
  };

  const handleNewOrder = () => {
    setCompletedOrder(null);
    fetchMenu();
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
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-stone-500 font-medium">Loading counter menu…</p>
        </div>
      </div>
    );
  }

  if (error && menuItems.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 text-center max-w-sm shadow-sm border border-stone-200">
          <p className="text-red-600 text-sm mb-4">{error}</p>
          <button
            onClick={fetchMenu}
            className="px-6 py-3 bg-orange-500 text-white rounded-2xl font-semibold text-sm"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-32">
      {/* Sticky Dark Espresso Header */}
      <header className="bg-[#141519] text-white sticky top-0 z-20 shadow-lg">
        <div className="max-w-2xl mx-auto px-4 pt-4 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-orange-400">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-400 pulse-dot" />
                Counter Pickup · Single QR
              </div>
              <h1 className="font-display font-bold text-xl sm:text-2xl tracking-tight mt-0.5">
                {cafe.cafe_name}
              </h1>
              <p className="text-xs text-stone-400">{cafe.tagline}</p>
            </div>

            {/* Live AI Queue ETA Pill */}
            <div className="bg-white/10 border border-white/10 rounded-2xl px-3 py-2 text-right shrink-0">
              <div className="flex items-center justify-end gap-1 text-orange-400 font-mono text-xs font-bold">
                <Clock className="w-3.5 h-3.5" />
                ~{eta.estimatedMinutes} min
              </div>
              <p className="text-[10px] text-stone-300 mt-0.5">
                {eta.ordersAhead === 0 ? 'No wait · Open' : `${eta.ordersAhead} ahead · ${eta.loadLabel}`}
              </p>
            </div>
          </div>

          {/* Search Bar */}
          <div className="mt-3 relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search coffee, dosa, snacks…"
              className="w-full bg-white/10 border border-white/10 text-white placeholder:text-stone-400 rounded-xl pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/60"
            />
          </div>

          {/* Category Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar mt-3 pb-1">
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-orange-500 text-white shadow-sm'
                      : 'bg-white/10 text-stone-300 hover:bg-white/15'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Menu Cards */}
      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-3">
        {filteredItems.map((item) => {
          const qty = cart[item.id]?.qty || 0;
          return (
            <div
              key={item.id}
              className="bg-white rounded-2xl p-4 border border-stone-200/75 shadow-sm flex items-center justify-between gap-4 transition hover:border-orange-200"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0 ${
                      item.is_veg ? 'border-emerald-600' : 'border-red-600'
                    }`}
                    title={item.is_veg ? 'Veg' : 'Non-Veg'}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        item.is_veg ? 'bg-emerald-600' : 'bg-red-600'
                      }`}
                    />
                  </span>
                  <span className="text-[11px] font-medium text-stone-400 uppercase tracking-wide">
                    {item.category}
                  </span>
                  <span className="text-[11px] text-stone-400">· ~{item.prep_minutes}m</span>
                </div>

                <h3 className="font-display font-semibold text-base text-stone-900 mt-1">
                  {item.name}
                </h3>
                {item.description && (
                  <p className="text-xs text-stone-500 mt-0.5 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                )}
                <p className="font-mono font-bold text-base text-orange-600 mt-2">
                  ₹{Number(item.price).toFixed(0)}
                </p>
              </div>

              {/* Quantity Stepper */}
              <div className="shrink-0">
                {qty === 0 ? (
                  <button
                    onClick={() => addItem(item)}
                    className="px-4 py-2.5 rounded-xl bg-orange-50 hover:bg-orange-500 text-orange-600 hover:text-white border border-orange-200 hover:border-orange-500 font-semibold text-sm transition-all flex items-center gap-1 active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                ) : (
                  <div className="flex items-center bg-orange-500 text-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => removeItem(item)}
                      className="w-9 h-10 flex items-center justify-center hover:bg-orange-600 active:bg-orange-700"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-7 text-center font-mono font-bold text-sm">{qty}</span>
                    <button
                      onClick={() => addItem(item)}
                      className="w-9 h-10 flex items-center justify-center hover:bg-orange-600 active:bg-orange-700"
                      aria-label={`Add more ${item.name}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="text-center py-12 text-stone-400 text-sm">
            No menu items match your filter.
          </div>
        )}
      </main>

      {/* Floating Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-30 max-w-2xl mx-auto">
          <button
            onClick={() => setCheckoutOpen(true)}
            className="w-full bg-[#141519] hover:bg-[#1e2027] text-white rounded-2xl p-4 shadow-2xl border border-white/10 flex items-center justify-between transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div className="text-left">
                <p className="text-xs text-stone-400 font-medium">
                  {totalItems} {totalItems === 1 ? 'item' : 'items'} · Est. ~{eta.estimatedMinutes}m
                </p>
                <p className="font-mono font-bold text-lg text-white">
                  ₹{totalAmount.toFixed(0)}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 bg-orange-500 px-4 py-2.5 rounded-xl font-display font-bold text-sm text-white">
              Checkout &amp; Pay
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      )}

      {/* Checkout Bottom Sheet */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl">
            <div className="sticky top-0 bg-white/95 backdrop-blur border-b border-stone-100 px-5 py-4 flex items-center justify-between z-10">
              <div>
                <h2 className="font-display font-bold text-lg text-stone-900">
                  Complete Counter Order
                </h2>
                <p className="text-xs text-stone-500">
                  Your token &amp; receipt will arrive on WhatsApp after payment
                </p>
              </div>
              <button
                onClick={() => setCheckoutOpen(false)}
                className="w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="p-5 space-y-5">
              {/* Cart Recap */}
              <div className="bg-stone-50 rounded-2xl p-4 space-y-2.5 border border-stone-200/70">
                {cartItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-sm">
                    <span className="text-stone-800 font-medium">{item.name}</span>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => removeItem(item)}
                          className="text-stone-500 hover:text-orange-600 px-1"
                        >
                          -
                        </button>
                        <span className="font-mono text-xs font-bold w-4 text-center">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => addItem(item)}
                          className="text-stone-500 hover:text-orange-600 px-1"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-mono font-semibold text-stone-900 w-12 text-right">
                        ₹{(Number(item.price) * item.qty).toFixed(0)}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="pt-2 border-t border-stone-200 flex justify-between items-center font-bold text-stone-900">
                  <span>Total Payable</span>
                  <span className="font-mono text-lg text-orange-600">
                    ₹{totalAmount.toFixed(0)}
                  </span>
                </div>
              </div>

              {/* AI Smart Cart Upsells */}
              {upsells.length > 0 && (
                <div className="bg-gradient-to-br from-orange-50 to-amber-50/70 border border-orange-200/80 rounded-2xl p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-orange-700 mb-2.5">
                    <Sparkles className="w-4 h-4" />
                    AI Pairing Suggestions · Add in 1 Tap
                  </div>
                  <div className="space-y-2">
                    {upsells.map((u) => (
                      <div
                        key={u.id}
                        className="bg-white rounded-xl p-2.5 border border-orange-100 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-xs text-stone-900 truncate">
                            {u.name} ·{' '}
                            <span className="font-mono text-orange-600">
                              ₹{Number(u.price).toFixed(0)}
                            </span>
                          </p>
                          <p className="text-[11px] text-stone-500 truncate">{u.pitch}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => addItem(u)}
                          className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold shrink-0 flex items-center gap-1"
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
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Your Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g., Aarav"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    WhatsApp Number *{' '}
                    <span className="font-normal text-stone-400">
                      (for Token # &amp; ready alert)
                    </span>
                  </label>
                  <div className="relative">
                    <MessageCircle className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="10-digit WhatsApp number (e.g. 9876543210)"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Kitchen Note <span className="font-normal text-stone-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g., Less sugar in coffee, extra chutney"
                    className="w-full px-4 py-2.5 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                  />
                </div>
              </div>

              {checkoutError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3">
                  {checkoutError}
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-stone-500">
                <ChefHat className="w-4 h-4 text-orange-500 shrink-0" />
                <span>
                  Kitchen starts immediately after payment · Est. ready in{' '}
                  <strong>~{eta.estimatedMinutes} mins</strong>
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting || totalItems === 0}
                className="w-full py-4 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-display font-bold text-base shadow-lg shadow-orange-500/25 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {submitting ? 'Creating Payment Session…' : `Pay ₹${totalAmount.toFixed(0)} & Get Token`}
                {!submitting && <Check className="w-5 h-5" />}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal (Razorpay or Interactive UPI Demo) */}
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

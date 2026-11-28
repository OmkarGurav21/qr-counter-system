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
  SlidersHorizontal,
} from 'lucide-react';
import { getMenu, getCartUpsells, createCheckout } from '../services/api';
import { unlockAudio } from '../services/sound';
import PaymentModal from '../components/PaymentModal';
import TokenTrackerCard from '../components/TokenTrackerCard';
import {
  CafeItemArtwork,
  getCategoryIcon,
  getItemCustomOptions,
} from '../components/CafeArtwork';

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
  const [itemCustomizations, setItemCustomizations] = useState({});
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Crevio customization modal state
  const [customizingItem, setCustomizingItem] = useState(null);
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

  // Featured hero item inside the Crevio studio arch
  const heroItem = useMemo(() => {
    if (menuItems.length === 0) return null;
    return (
      menuItems.find((i) => i.name.toLowerCase().includes('vietnamese')) ||
      menuItems.find((i) => i.name.toLowerCase().includes('filter coffee')) ||
      menuItems[0]
    );
  }, [menuItems]);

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

  const openCustomizeSheet = (item) => {
    const opts = getItemCustomOptions(item);
    const existing = itemCustomizations[item.id];
    setCustomizingItem(item);
    setCustomChoicePrimary(existing?.primary || opts.primaryChoices[0]);
    setCustomChoiceSecondary(existing?.secondary || opts.secondaryChoices[0]);
  };

  const saveCustomization = () => {
    if (!customizingItem) return;
    setItemCustomizations((prev) => ({
      ...prev,
      [customizingItem.id]: {
        primary: customChoicePrimary,
        secondary: customChoiceSecondary,
      },
    }));
    if ((cart[customizingItem.id]?.qty || 0) === 0) {
      addItem(customizingItem);
    }
    setCustomizingItem(null);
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
      <div className="min-h-screen bg-gradient-to-b from-[#DFEAFA] via-[#F4ECE3] to-[#FAF7F2] flex items-center justify-center p-6">
        <div className="text-center">
          <div className="w-11 h-11 rounded-full border-[3px] border-[#17171A] border-t-transparent animate-spin mx-auto mb-3.5" />
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#6B6F76]">
            Preparing Counter Menu…
          </p>
        </div>
      </div>
    );
  }

  if (error && menuItems.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
        <div className="bg-white rounded-[28px] p-8 text-center max-w-sm shadow-crevio border border-[#EAE5DC]">
          <p className="text-red-600 text-sm font-medium mb-4">{error}</p>
          <button
            onClick={fetchMenu}
            className="px-6 py-3 bg-[#17171A] hover:bg-[#2A2A30] text-white rounded-full font-semibold text-sm transition"
          >
            Reload Menu
          </button>
        </div>
      </div>
    );
  }

  const customizeOpts = customizingItem ? getItemCustomOptions(customizingItem) : null;

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#17171A] pb-32">
      {/* CREVIO STUDIO ARCH HERO STAGE */}
      <header className="relative overflow-hidden bg-gradient-to-b from-[#DCE7F4] via-[#F2E6DA] to-[#F7DEC4] pt-5 pb-12">
        {/* Subtle editorial geometric background rings */}
        <svg
          className="pointer-events-none absolute -top-24 -right-20 w-[420px] h-[420px] opacity-40"
          viewBox="0 0 400 400"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="200" cy="200" r="190" stroke="#FFFFFF" strokeWidth="1.2" />
          <circle cx="200" cy="200" r="140" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="200" cy="200" r="90" stroke="#FFFFFF" strokeWidth="1" />
        </svg>

        <div className="max-w-2xl mx-auto px-4 relative z-10">
          {/* Top Brand & Live Queue ETA Axis */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5E5247] whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 pulse-dot shrink-0" />
                <span>Counter · Single QR</span>
              </div>
              <h1 className="font-display font-extrabold text-[22px] sm:text-[30px] leading-[1.14] tracking-[-0.03em] text-[#17171A] mt-1">
                {cafe.cafe_name}
              </h1>
              <p className="text-xs font-medium text-[#5E5247] mt-0.5">{cafe.tagline}</p>
            </div>

            <div className="shrink-0 bg-white/85 backdrop-blur-md border border-white rounded-2xl px-3.5 py-2 shadow-sm text-right">
              <div className="inline-flex items-center justify-end gap-1.5 font-mono text-xs font-bold text-[#17171A] font-tabular">
                <Clock className="w-3.5 h-3.5 text-[#8D5B32]" />
                <span>~{eta.estimatedMinutes} min</span>
              </div>
              <p className="text-[11px] font-medium text-[#6B6F76] mt-0.5">
                {eta.ordersAhead === 0
                  ? 'Ready now · No wait'
                  : `${eta.ordersAhead} ahead · ${eta.loadLabel}`}
              </p>
            </div>
          </div>

          {/* Signature Crevio Arched Drink Highlight */}
          {heroItem && (
            <div className="mt-5 relative rounded-[28px] bg-white/45 backdrop-blur-md border border-white/75 px-5 py-4 flex items-center justify-between gap-4 shadow-sm overflow-hidden">
              {/* Oversized watermark typography behind artwork */}
              <span
                className="pointer-events-none select-none font-display font-extrabold text-[44px] sm:text-[54px] tracking-[-0.04em] text-white/55 leading-none absolute right-2 -bottom-2 uppercase"
                aria-hidden="true"
              >
                {heroItem.category?.split(' ')[0] || 'BREW'}
              </span>

              <div className="min-w-0 flex-1 relative z-10">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#7A512E] bg-[#F7DEC4] px-2.5 py-1 rounded-full font-semibold">
                  <Sparkles className="w-3 h-3" />
                  Counter Signature
                </span>
                <h2 className="font-display font-bold text-xl sm:text-2xl tracking-[-0.025em] text-[#17171A] mt-2 leading-tight">
                  {heroItem.name.split(' ').slice(0, -1).join(' ')}{' '}
                  <span className="font-serif italic font-semibold text-[#7A512E]">
                    {heroItem.name.split(' ').slice(-1)[0]}
                  </span>
                </h2>
                <p className="text-xs text-[#5E5247] mt-1 line-clamp-1">
                  {heroItem.description}
                </p>
                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-base text-[#17171A] font-tabular">
                    ₹{Number(heroItem.price).toFixed(0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openCustomizeSheet(heroItem)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-[#17171A] border border-[#E5DDD1] text-xs font-semibold transition"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#7A512E]" />
                    Customize
                  </button>
                  <button
                    type="button"
                    onClick={() => addItem(heroItem)}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#17171A] hover:bg-[#2B2B31] text-white text-xs font-semibold shadow-sm transition active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Quick Add{cart[heroItem.id]?.qty ? ` (${cart[heroItem.id].qty})` : ''}
                  </button>
                </div>
              </div>

              {/* Studio Arch Backdrop for Signature Illustration */}
              <div className="shrink-0 w-24 h-28 sm:w-28 sm:h-32 rounded-t-full rounded-b-2xl bg-gradient-to-b from-[#FFFFFF]/80 to-[#F7DEC4]/90 border border-white flex items-center justify-center relative z-10 shadow-inner">
                <CafeItemArtwork item={heroItem} size="drawer" className="float-gentle" />
              </div>
            </div>
          )}
        </div>
      </header>

      {/* OVERLAPPING CRISP WHITE STUDIO SHEET */}
      <div className="relative z-10 -mt-6 rounded-t-[32px] bg-[#FFFFFF] border-t border-white shadow-sheet min-h-[60vh]">
        <div className="max-w-2xl mx-auto px-4 pt-5 pb-6 space-y-5">
          {/* Returning Guest Quick Welcome Pill (Crevio "Welcome back" rhythm) */}
          {customerName && (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF7F2] border border-[#EAE5DC] px-4 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#F7DEC4] text-[#7A512E] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#17171A] truncate">
                    Welcome back, {customerName}
                  </p>
                  <p className="text-[11px] font-mono text-[#7B7E87] truncate">
                    WhatsApp alerts ready {whatsappNumber ? `· +${whatsappNumber}` : ''}
                  </p>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] px-2.5 py-1 rounded-full bg-[#EFECE3] text-[#5E5247] font-semibold">
                Express
              </span>
            </div>
          )}

          {/* Unified Search + Icon Category Filters */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7B7E87] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search coffee, dosa, snacks…"
                className="w-full bg-[#F6F5F1] border border-[#E8E3DA] text-[#17171A] placeholder:text-[#8E9299] rounded-2xl pl-10 pr-10 py-3 text-sm font-medium focus:outline-none focus:bg-white focus:border-[#17171A] transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="w-7 h-7 rounded-full hover:bg-[#EAE5DC] text-[#6B6F76] flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2"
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
                        ? 'bg-[#17171A] text-white border-[#17171A] shadow-sm'
                        : 'bg-[#F6F5F1] text-[#555861] border-[#EAE5DC] hover:bg-[#EFECE3] hover:text-[#17171A]'
                    }`}
                  >
                    <CatIcon className={`w-3.5 h-3.5 ${active ? 'text-[#F7DEC4]' : 'text-[#7A512E]'}`} />
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Two-Tone Editorial Section Header */}
          <div className="flex items-end justify-between gap-2 pt-1">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E9299]">
                — Counter Menu —
              </span>
              <h2 className="font-display font-bold text-xl tracking-[-0.025em] text-[#17171A] mt-0.5">
                Made fresh,{' '}
                <span className="text-[#8E9299] font-semibold">ready at the bar.</span>
              </h2>
            </div>
            <span className="font-mono text-[11px] font-semibold text-[#6B6F76] bg-[#FAF7F2] border border-[#EAE5DC] px-2.5 py-1 rounded-full shrink-0 font-tabular">
              {String(filteredItems.length).padStart(2, '0')} ITEMS
            </span>
          </div>

          {/* Menu Items Stack */}
          <main className="space-y-3.5">
            {filteredItems.map((item) => {
              const qty = cart[item.id]?.qty || 0;
              const pref = itemCustomizations[item.id];
              return (
                <article
                  key={item.id}
                  className="bg-white rounded-3xl p-4 border border-[#EAE5DC] shadow-sm hover:shadow-crevio hover:border-[#DEC9B3] transition-all flex items-center justify-between gap-4"
                >
                  {/* Left: Strictly Aligned Metadata, Heading, Description, Price & Customize */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-3.5 h-3.5 rounded-[4px] border-[1.5px] flex items-center justify-center shrink-0 ${
                          item.is_veg ? 'border-emerald-600' : 'border-red-600'
                        }`}
                        title={item.is_veg ? 'Vegetarian' : 'Non-Vegetarian'}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.is_veg ? 'bg-emerald-600' : 'bg-red-600'
                          }`}
                        />
                      </span>
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7B7E87] truncate">
                        {item.category}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-[#8D5B32] shrink-0">
                        <Clock className="w-3 h-3" />
                        {item.prep_minutes}m
                      </span>
                    </div>

                    <h3 className="font-display font-bold text-[16px] sm:text-[17px] leading-snug tracking-[-0.015em] text-[#17171A] mt-1.5">
                      {item.name}
                    </h3>

                    {item.description && (
                      <p className="text-[13px] text-[#6E717A] mt-1 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-3 flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono font-bold text-[15px] text-[#17171A] font-tabular">
                        ₹{Number(item.price).toFixed(0)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCustomizeSheet(item)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF7F2] hover:bg-[#EFECE3] border border-[#E7E1D6] text-[11px] font-semibold text-[#4B4D54] transition"
                      >
                        <SlidersHorizontal className="w-3 h-3 text-[#8D5B32]" />
                        <span>{pref ? 'Customized' : 'Customize'}</span>
                      </button>
                    </div>

                    {pref && (
                      <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#7A512E] bg-[#FCF1E4] px-2.5 py-0.5 rounded-full">
                        {pref.primary} · {pref.secondary}
                      </p>
                    )}
                  </div>

                  {/* Right: Crevio Warm Arch Artwork Tile + Anchored Stepper Pill */}
                  <div className="w-[106px] shrink-0 flex flex-col items-center">
                    <div className="w-[104px] h-[90px] rounded-2xl bg-gradient-to-b from-[#FAF5EE] to-[#F7DEC4]/55 border border-[#EFE3D4] flex items-center justify-center p-1.5 overflow-hidden">
                      <CafeItemArtwork item={item} size="card" />
                    </div>

                    <div className="-mt-4 relative z-10">
                      {qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => addItem(item)}
                          className="h-8 px-4 rounded-full bg-white hover:bg-[#17171A] text-[#17171A] hover:text-white border border-[#DCD4C8] hover:border-[#17171A] font-display font-bold text-xs shadow-sm transition-all flex items-center gap-1 active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add
                        </button>
                      ) : (
                        <div className="h-8 flex items-center bg-[#17171A] text-white rounded-full px-1 shadow-pill">
                          <button
                            type="button"
                            onClick={() => removeItem(item)}
                            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 transition"
                            aria-label={`Remove ${item.name}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono font-bold text-xs font-tabular">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => addItem(item)}
                            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/15 transition"
                            aria-label={`Add more ${item.name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}

            {filteredItems.length === 0 && (
              <div className="text-center py-14 rounded-3xl bg-[#FAF7F2] border border-[#EAE5DC]">
                <p className="text-sm font-medium text-[#6E717A]">
                  No items match "{searchQuery}" in this category.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSearchQuery('');
                  }}
                  className="mt-3 px-4 py-2 rounded-full bg-[#17171A] text-white text-xs font-semibold"
                >
                  Show All Items
                </button>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* FLOATING CREVIO MONOCHROME BAG BAR */}
      {totalItems > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-30 max-w-2xl mx-auto">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="w-full bg-[#17171A] hover:bg-[#242429] text-white rounded-full p-2.5 pl-3.5 shadow-pill border border-white/10 flex items-center justify-between transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#F7DEC4] text-[#17171A] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div className="text-left">
                <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-stone-300">
                  {totalItems} {totalItems === 1 ? 'Item' : 'Items'} · ~{eta.estimatedMinutes}m wait
                </p>
                <p className="font-mono font-bold text-base text-white font-tabular">
                  ₹{totalAmount.toFixed(0)}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 bg-[#F7DEC4] text-[#17171A] px-5 py-2.5 rounded-full font-display font-bold text-xs sm:text-sm">
              Checkout
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      )}

      {/* CREVIO ARCH CUSTOMIZE DRAWER */}
      {customizingItem && customizeOpts && (
        <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] overflow-hidden shadow-2xl">
            {/* Upper Peach Arch Stage with Watermark & Illustration */}
            <div className="relative bg-gradient-to-b from-[#F7DEC4] to-[#F3CFAF] pt-5 pb-10 px-6 text-center overflow-hidden">
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                className="w-9 h-9 rounded-full bg-white/75 hover:bg-white text-[#17171A] flex items-center justify-center absolute right-4 top-4 z-20 transition"
                aria-label="Close customization"
              >
                <X className="w-4 h-4" />
              </button>

              <span
                className="pointer-events-none select-none font-display font-extrabold text-[44px] leading-none tracking-[-0.04em] text-white/50 uppercase block"
                aria-hidden="true"
              >
                {customizingItem.category?.split(' ')[0] || 'CRAFT'}
              </span>

              <div className="-mt-4 flex justify-center relative z-10">
                <CafeItemArtwork item={customizingItem} size="hero" />
              </div>
            </div>

            {/* White Rounded Overlapping Sheet */}
            <div className="-mt-6 relative z-20 bg-white rounded-t-[30px] px-6 pt-6 pb-6 space-y-5">
              <div className="text-center">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8D5B32]">
                  {customizingItem.category} · ~{customizingItem.prep_minutes}m
                </span>
                <h3 className="font-display font-bold text-xl text-[#17171A] mt-1">
                  Customize {customizingItem.name}
                </h3>
              </div>

              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7B7E87] mb-2">
                  {customizeOpts.primaryLabel}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {customizeOpts.primaryChoices.map((choice) => {
                    const active = customChoicePrimary === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setCustomChoicePrimary(choice)}
                        className={`py-2.5 px-2 rounded-full text-xs font-semibold border transition ${
                          active
                            ? 'bg-[#EFECE3] border-[#D6CBB8] text-[#17171A]'
                            : 'bg-white border-[#E5E7EB] text-[#6B6F76] hover:border-[#17171A]/30'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7B7E87] mb-2">
                  {customizeOpts.secondaryLabel}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {customizeOpts.secondaryChoices.map((choice) => {
                    const active = customChoiceSecondary === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setCustomChoiceSecondary(choice)}
                        className={`py-2.5 px-2 rounded-full text-xs font-semibold border transition ${
                          active
                            ? 'bg-[#EFECE3] border-[#D6CBB8] text-[#17171A]'
                            : 'bg-white border-[#E5E7EB] text-[#6B6F76] hover:border-[#17171A]/30'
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
                onClick={saveCustomization}
                className="w-full py-3.5 rounded-full bg-[#17171A] hover:bg-[#2A2A30] text-white font-display font-bold text-sm shadow-pill flex items-center justify-center gap-2 transition"
              >
                <span>
                  {(cart[customizingItem.id]?.qty || 0) > 0
                    ? 'Save Preference'
                    : `Add to Order · ₹${Number(customizingItem.price).toFixed(0)}`}
                </span>
                <Check className="w-4 h-4 text-[#F7DEC4]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHECKOUT BOTTOM SHEET */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center">
          <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto hide-scrollbar rounded-t-[32px] sm:rounded-[32px] shadow-2xl">
            <div className="sticky top-0 bg-white/95 backdrop-blur border-b border-[#EAE5DC] px-6 py-4 flex items-center justify-between z-10">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8D5B32]">
                  Counter Express Checkout
                </span>
                <h2 className="font-display font-bold text-lg text-[#17171A]">
                  Confirm Order &amp; WhatsApp
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="w-9 h-9 rounded-full bg-[#F6F5F1] hover:bg-[#EFECE3] flex items-center justify-center text-[#17171A]"
                aria-label="Close checkout"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="p-6 space-y-5">
              {/* Cart Recap */}
              <div className="bg-[#FAF7F2] rounded-2xl p-4 space-y-2.5 border border-[#EAE5DC]">
                {cartItems.map((item) => {
                  const pref = itemCustomizations[item.id];
                  return (
                    <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="text-[#17171A] font-semibold">{item.name}</p>
                        {pref && (
                          <p className="text-[11px] text-[#7A512E]">
                            {pref.primary} · {pref.secondary}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center gap-1 bg-white border border-[#E5DEC9] rounded-full px-1.5 py-0.5">
                          <button
                            type="button"
                            onClick={() => removeItem(item)}
                            className="w-5 h-5 flex items-center justify-center text-[#5E5247] hover:text-[#17171A]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs font-bold w-4 text-center font-tabular">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => addItem(item)}
                            className="w-5 h-5 flex items-center justify-center text-[#5E5247] hover:text-[#17171A]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="font-mono font-bold text-[#17171A] w-12 text-right font-tabular">
                          ₹{(Number(item.price) * item.qty).toFixed(0)}
                        </span>
                      </div>
                    </div>
                  );
                })}
                <div className="pt-2.5 border-t border-[#E5DEC9] flex justify-between items-center font-bold text-[#17171A]">
                  <span>Total Payable</span>
                  <span className="font-mono text-lg text-[#17171A] font-tabular">
                    ₹{totalAmount.toFixed(0)}
                  </span>
                </div>
              </div>

              {/* AI Smart Cart Upsells */}
              {upsells.length > 0 && (
                <div className="bg-[#FCF1E4] border border-[#F2D8BC] rounded-2xl p-4">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] font-bold text-[#7A512E] mb-2.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Pairs Best With Your Bag
                  </div>
                  <div className="space-y-2">
                    {upsells.map((u) => (
                      <div
                        key={u.id}
                        className="bg-white rounded-2xl p-2.5 border border-[#F2E0CE] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#FAF7F2] flex items-center justify-center shrink-0 overflow-hidden">
                            <CafeItemArtwork item={u} size="card" className="w-9 h-9" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="font-semibold text-[#17171A] truncate">{u.name}</span>
                              <span className="font-mono font-bold text-[#8D5B32] shrink-0 font-tabular">
                                ₹{Number(u.price).toFixed(0)}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#6E717A] truncate">{u.pitch}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => addItem(u)}
                          className="px-3 py-1.5 rounded-full bg-[#17171A] hover:bg-[#2A2A30] text-white text-xs font-semibold shrink-0 flex items-center gap-1"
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
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#555861] mb-1.5">
                    Your Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#7B7E87] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g., Aarav"
                      className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#F6F5F1] border border-[#E8E3DA] focus:bg-white focus:outline-none focus:border-[#17171A] text-sm font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#555861] mb-1.5">
                    WhatsApp Number *{' '}
                    <span className="font-sans font-normal normal-case tracking-normal text-[#8E9299]">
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
                      className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#F6F5F1] border border-[#E8E3DA] focus:bg-white focus:outline-none focus:border-emerald-700 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#555861] mb-1.5">
                    Kitchen Note{' '}
                    <span className="font-sans font-normal normal-case tracking-normal text-[#8E9299]">
                      (optional)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g., Extra hot, side of coconut chutney"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F6F5F1] border border-[#E8E3DA] focus:bg-white focus:outline-none focus:border-[#17171A] text-sm"
                  />
                </div>
              </div>

              {checkoutError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-2xl p-3 font-medium">
                  {checkoutError}
                </div>
              )}

              <div className="flex items-center gap-2 text-xs text-[#6E717A]">
                <ChefHat className="w-4 h-4 text-[#8D5B32] shrink-0" />
                <span>
                  Kitchen starts immediately after payment · Est. pickup{' '}
                  <strong className="text-[#17171A]">~{eta.estimatedMinutes} mins</strong>
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting || totalItems === 0}
                className="w-full py-4 rounded-full bg-[#17171A] hover:bg-[#2A2A30] text-white font-display font-bold text-sm sm:text-base shadow-pill transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <span>
                  {submitting
                    ? 'Creating Payment Session…'
                    : `Pay ₹${totalAmount.toFixed(0)} & Get Token`}
                </span>
                {!submitting && <ArrowRight className="w-4 h-4 text-[#F7DEC4]" />}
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

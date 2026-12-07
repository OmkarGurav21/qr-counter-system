import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  LayoutGrid,
  Loader2,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  SendHorizontal,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { CAFE_EASE } from '../../animations/motionVariants';
import { getTimeAwareMoodChips } from '../../data/menuData';
import { aiRecommendMenu } from '../../services/api';
import { formatDisplayPhone, useMenuStore, type DockTab } from '../../context/MenuStoreContext';
import { CafeItemPhoto, GarixAiMark, getCategoryIcon, getItemPhotoUrl } from '../CafeArtwork';
import type { CategoryGroup, MenuItem } from '../../types/menu';

interface BottomDockNavProps {
  activeCategoryId?: string;
  reduceMotion: boolean;
  onSelectProduct: (item: MenuItem) => void;
}

interface AiPick {
  item: MenuItem;
  reason: string;
  suggested_custom?: { primary?: string; secondary?: string };
}

const CHAT_SESSION_KEY = 'garix_ai_session_chat_v1';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  picks?: AiPick[];
  quickReplies?: string[];
}

export function BottomDockNav({
  activeCategoryId,
  reduceMotion,
  onSelectProduct,
}: BottomDockNavProps) {
  const navigate = useNavigate();
  const {
    menuItems,
    categoryGroups,
    cart,
    totalItems,
    totalAmount,
    addItem,
    activeDockTab,
    setActiveDockTab,
    pendingAiQuery,
    clearPendingAiQuery,
    setCheckoutOpen,
    recentOrders,
    activeOrders,
    refreshingOrders,
    syncSavedOrders,
    handleOpenOrderPass,
    handleReorderItems,
  } = useMenuStore();

  // Multi-turn AI chat internal state (persisted per browser session only)
  const [query, setQuery] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(CHAT_SESSION_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const aiInputRef = useRef<HTMLInputElement>(null);
  const chatFeedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(CHAT_SESSION_KEY, JSON.stringify(chatMessages.slice(-20)));
    } catch {
      // Ignore storage errors
    }
  }, [chatMessages]);

  useEffect(() => {
    if (activeDockTab === 'ai' && chatFeedRef.current) {
      chatFeedRef.current.scrollTo({
        top: chatFeedRef.current.scrollHeight,
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    }
  }, [chatMessages.length, aiLoading, activeDockTab, reduceMotion]);

  const moodChips = useMemo(() => getTimeAwareMoodChips(), []);

  const activeCategory = useMemo(
    () => categoryGroups.find((c) => c.id === activeCategoryId) || categoryGroups[0] || null,
    [categoryGroups, activeCategoryId]
  );

  const toggleTab = (tab: Exclude<DockTab, null>) => {
    if (activeDockTab === tab) {
      setActiveDockTab(null);
      return;
    }
    if (tab === 'orders') {
      syncSavedOrders();
    }
    setActiveDockTab(tab);
  };

  const handleAskAi = async (customPrompt?: string) => {
    const text = (customPrompt ?? query).trim();
    if (!text) return;

    const historyForRequest = chatMessages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setQuery('');
    setAiLoading(true);
    setAiError(null);
    try {
      const cartItemIds = Object.keys(cart).map((id) => Number(id));
      const res = await aiRecommendMenu({
        query: text,
        cartItemIds,
        history: historyForRequest,
      });
      const resolved: AiPick[] = (res?.recommendations || [])
        .map((rec: { item_id: number; reason: string; suggested_custom?: { primary?: string; secondary?: string } }) => {
          const matchedItem = menuItems.find((m) => Number(m.id) === Number(rec.item_id));
          if (!matchedItem) return null;
          return {
            item: matchedItem,
            reason: rec.reason,
            ...(rec.suggested_custom ? { suggested_custom: rec.suggested_custom } : {}),
          };
        })
        .filter(Boolean) as AiPick[];

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res?.reply || 'Tell me a bit more about what sounds good right now!',
        picks: resolved,
        quickReplies: Array.isArray(res?.follow_up_chips)
          ? res.follow_up_chips.map(String).filter(Boolean).slice(0, 4)
          : [],
      };
      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setAiError('Could not reach Garix AI right now. Try typing an item name.');
    } finally {
      setAiLoading(false);
    }
  };

  // Auto-submit prompt sent from the Welcome Board input box
  useEffect(() => {
    if (activeDockTab === 'ai' && pendingAiQuery) {
      const incoming = pendingAiQuery;
      clearPendingAiQuery();
      handleAskAi(incoming);
    }
  }, [activeDockTab, pendingAiQuery]);

  // Focus input when AI tab opens without a pending query
  useEffect(() => {
    if (activeDockTab === 'ai' && !pendingAiQuery) {
      const t = window.setTimeout(() => aiInputRef.current?.focus(), 120);
      return () => window.clearTimeout(t);
    }
  }, [activeDockTab, pendingAiQuery]);

  // Escape key closes active dock panel
  useEffect(() => {
    if (!activeDockTab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveDockTab(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [activeDockTab, setActiveDockTab]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return menuItems
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [menuItems, query]);

  const clearAiState = () => {
    setChatMessages([]);
    setAiError(null);
    try {
      sessionStorage.removeItem(CHAT_SESSION_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const trimmedQuery = query.trim();
  const showingAiView = chatMessages.length > 0 || aiLoading || Boolean(aiError);

  const handleSelectCategoryCard = (cat: CategoryGroup) => {
    setActiveDockTab(null);
    navigate(`/menu/category/${cat.slug}`);
  };

  // Dynamic flex ratios so the clicked tab smoothly takes more space on the navbar
  const ordersFlex =
    activeDockTab === 'orders' ? 2.25 : activeDockTab === null ? 1 : 0.72;
  const aiFlex =
    activeDockTab === 'ai' ? 2.45 : activeDockTab === null ? 1.65 : 0.95;
  const catsFlex =
    activeDockTab === 'categories' ? 2.25 : activeDockTab === null ? 1 : 0.72;

  const ActiveCatIcon = getCategoryIcon(activeCategory?.name || '');

  return (
    <>
      {/* Backdrop behind panel & navbar */}
      <AnimatePresence>
        {activeDockTab && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setActiveDockTab(null)}
            className="fixed inset-0 z-40 bg-[#2C1A11]/45 backdrop-blur-[3px]"
          />
        )}
      </AnimatePresence>

      {/* Fixed Bottom Stack: Open Function Panel (Directly Above) + Persistent Sticky 3-Button Navbar */}
      <div className="fixed bottom-3 left-3 right-3 z-50 max-w-2xl mx-auto flex flex-col gap-2.5 pointer-events-none">
        {/* OPEN PANEL ABOVE NAVBAR */}
        <AnimatePresence mode="wait">
          {activeDockTab === 'orders' && (
            <motion.section
              key="panel-orders"
              aria-label="Counter orders history"
              initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: 14, scale: 0.98 }}
              transition={{ duration: 0.24, ease: CAFE_EASE }}
              className="pointer-events-auto bg-[#FAF3EC] w-full max-h-[68svh] rounded-[28px] border border-[#DFCEBC] shadow-[0_24px_52px_-14px_rgba(44,26,17,0.4)] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E8D8C8] bg-white/85 flex items-center justify-between shrink-0">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E]">
                    Live Token History
                  </span>
                  <h2 className="font-display font-bold text-base sm:text-lg text-[#2C1A11]">
                    Your Counter Orders
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => syncSavedOrders()}
                    disabled={refreshingOrders}
                    className="w-8 h-8 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] flex items-center justify-center text-[#2C1A11]"
                    aria-label="Refresh order statuses"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingOrders ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveDockTab(null)}
                    className="w-8 h-8 rounded-full bg-[#EFE2D5] hover:bg-[#E4D1BE] flex items-center justify-center text-[#56321F]"
                    aria-label="Close orders panel"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto hide-scrollbar p-4 space-y-3">
                {recentOrders.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-[#E8D8C8] p-7 text-center space-y-2">
                    <ReceiptText className="w-8 h-8 text-[#9E532E] mx-auto" />
                    <p className="font-display font-bold text-base text-[#2C1A11]">
                      No orders on this phone yet
                    </p>
                    <p className="text-xs text-[#7D6657]">
                      Once you pay for an order, your live Token # and past receipts stay right here.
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
                              {ord.whatsapp_number
                                ? `· ${formatDisplayPhone(ord.whatsapp_number)}`
                                : ''}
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
            </motion.section>
          )}

          {activeDockTab === 'ai' && (
            <motion.section
              key="panel-ai"
              aria-label="Garix AI chat"
              initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: 14, scale: 0.98 }}
              transition={{ duration: 0.24, ease: CAFE_EASE }}
              className="pointer-events-auto bg-[#FAF3EC] w-full h-[68svh] rounded-[28px] border border-[#DFCEBC] shadow-[0_24px_52px_-14px_rgba(44,26,17,0.4)] flex flex-col overflow-hidden"
            >
              {/* AI Header */}
              <div className="px-4 py-3 border-b border-[#E8D8C8] bg-white/90 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#FBF2E8] border border-[#E5D3C0] text-[#2C1A11] flex items-center justify-center shrink-0">
                    <GarixAiMark className="w-5 h-5" sparkleClassName="w-2.5 h-2.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display font-bold text-base text-[#2C1A11] truncate">
                        Garix AI
                      </h2>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FBF2E8] border border-[#E5D3C0] text-[#9E532E] font-mono text-[9px] uppercase tracking-[0.12em] font-bold">
                        Concierge
                      </span>
                    </div>
                    <p className="text-[11px] text-[#7D6657] truncate">
                      Ask by mood, craving, or search any item
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {chatMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAiState}
                      className="px-2.5 py-1 rounded-full bg-[#FAF3EC] hover:bg-[#EFE2D5] border border-[#E5D3C0] text-[10px] font-mono uppercase tracking-[0.1em] text-[#56321F] transition"
                    >
                      New chat
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveDockTab(null)}
                    className="w-8 h-8 rounded-full bg-[#EFE2D5] hover:bg-[#E4D1BE] text-[#56321F] flex items-center justify-center transition"
                    aria-label="Close Garix AI chat"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Chat Feed / Matches */}
              <div ref={chatFeedRef} className="flex-1 overflow-y-auto hide-scrollbar p-4 space-y-3">
                {!trimmedQuery && !showingAiView ? (
                  <div className="space-y-4 py-1">
                    <div className="flex items-start gap-2.5 max-w-[92%]">
                      <span className="w-7 h-7 rounded-full bg-white border border-[#E5D3C0] text-[#2C1A11] flex items-center justify-center shrink-0 mt-0.5">
                        <GarixAiMark className="w-4 h-4" sparkleClassName="w-2 h-2" />
                      </span>
                      <div className="rounded-2xl rounded-tl-sm bg-white border border-[#E8D8C8] px-3.5 py-2.5 shadow-sm">
                        <p className="text-xs sm:text-sm text-[#2C1A11] leading-relaxed">
                          Hey! Are you in the mood for a warm sip, something iced &amp; refreshing, or a bite to eat?
                        </p>
                      </div>
                    </div>

                    <div className="pl-9 space-y-2">
                      <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#7D6657]">
                        Try a quick mood
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {moodChips.map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() => handleAskAi(chip.prompt)}
                            className="px-3 py-1.5 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E8D8C8] text-xs font-medium text-[#56321F] shadow-sm transition active:scale-95"
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : !trimmedQuery && showingAiView ? (
                  /* Multi-Turn Conversation Thread View (session-persisted) */
                  <div className="space-y-3">
                    {chatMessages.map((msg, msgIdx) =>
                      msg.role === 'user' ? (
                        <div key={msg.id} className="flex justify-end">
                          <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#2C1A11] text-white px-3.5 py-2.5 text-xs sm:text-sm shadow-sm">
                            {msg.text}
                          </div>
                        </div>
                      ) : (
                        <div key={msg.id} className="space-y-2">
                          <div className="flex items-start gap-2.5">
                            <span className="w-7 h-7 rounded-full bg-white border border-[#E5D3C0] text-[#2C1A11] flex items-center justify-center shrink-0 mt-0.5">
                              <GarixAiMark className="w-4 h-4" sparkleClassName="w-2 h-2" />
                            </span>
                            <div className="flex-1 rounded-2xl rounded-tl-sm bg-[#EFE2D5] border border-[#E3CCB6] px-3.5 py-2.5">
                              <p className="text-xs sm:text-sm font-medium text-[#2C1A11] leading-relaxed">
                                {msg.text}
                              </p>
                            </div>
                          </div>

                          {msgIdx === chatMessages.length - 1 &&
                            !aiLoading &&
                            msg.quickReplies &&
                            msg.quickReplies.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pl-9">
                                {msg.quickReplies.map((chip) => (
                                  <button
                                    key={chip}
                                    type="button"
                                    onClick={() => handleAskAi(chip)}
                                    className="px-3 py-1.5 rounded-full bg-white hover:bg-[#EFE2D5] border border-[#E3CCB6] text-xs font-medium text-[#56321F] shadow-sm transition active:scale-95"
                                  >
                                    {chip}
                                  </button>
                                ))}
                              </div>
                            )}

                          {msg.picks && msg.picks.length > 0 && (
                            <div className="space-y-2 pl-1">
                              {msg.picks.map(({ item, reason, suggested_custom }) => {
                                const qty = cart[item.id]?.qty || 0;
                                const customBadge = [suggested_custom?.primary, suggested_custom?.secondary]
                                  .filter(Boolean)
                                  .join(' · ');
                                return (
                                  <div
                                    key={item.id}
                                    className="rounded-2xl bg-white border border-[#E8D8C8] p-2.5 flex items-center justify-between gap-3 shadow-sm"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveDockTab(null);
                                        onSelectProduct(item);
                                      }}
                                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                                    >
                                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#EFE2D5] shrink-0">
                                        <CafeItemPhoto item={item} />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="font-display font-bold text-sm text-[#2C1A11] truncate flex items-center gap-1">
                                          <span className="truncate">{item.name}</span>
                                          <ArrowUpRight className="w-3.5 h-3.5 text-[#9E532E] shrink-0" />
                                        </p>
                                        <p className="text-[11px] text-[#9E532E] font-medium line-clamp-1 mt-0.5">
                                          {reason}
                                        </p>
                                        {customBadge && (
                                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-[#FBF2E8] border border-[#E5D3C0] text-[10px] font-mono text-[#56321F]">
                                            Auto-pref: {customBadge}
                                          </span>
                                        )}
                                        <p className="text-[11px] font-mono text-[#7D6657] mt-0.5">
                                          {item.category} · ₹{Number(item.price).toFixed(0)}
                                        </p>
                                      </div>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => addItem(item, suggested_custom)}
                                      className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition active:scale-90 ${
                                        qty > 0
                                          ? 'bg-[#2C1A11] text-white'
                                          : 'bg-[#9E532E] hover:bg-[#864423] text-white'
                                      }`}
                                      aria-label={`Add ${item.name} to bag`}
                                    >
                                      {qty > 0 ? (
                                        <Check className="w-3.5 h-3.5" />
                                      ) : (
                                        <Plus className="w-3.5 h-3.5" />
                                      )}
                                      <span>{qty > 0 ? `In Bag (${qty})` : 'Add'}</span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )
                    )}

                    {aiLoading && (
                      <div className="flex items-start gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-white border border-[#E5D3C0] text-[#9E532E] flex items-center justify-center shrink-0">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        </span>
                        <div className="rounded-2xl rounded-tl-sm bg-[#EFE2D5] border border-[#E3CCB6] px-3.5 py-2.5 text-xs text-[#2C1A11]">
                          Garix is thinking…
                        </div>
                      </div>
                    )}

                    {aiError && (
                      <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-center space-y-1">
                        <p className="text-xs font-medium text-red-700">{aiError}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {matches.length === 0 ? (
                      <div className="py-8 text-center space-y-1.5">
                        <p className="font-display font-bold text-sm text-[#2C1A11]">
                          No exact menu match for &ldquo;{trimmedQuery}&rdquo;
                        </p>
                        <p className="text-xs text-[#7D6657]">
                          Tap <span className="font-semibold text-[#9E532E]">Send</span> below to ask
                          Garix AI.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="px-1 flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7D6657]">
                            {matches.length} {matches.length === 1 ? 'Match' : 'Matches'}
                          </span>
                          <span className="font-mono text-[10px] text-[#9E8A7B]">
                            Tap item or hit Send for AI
                          </span>
                        </div>

                        {matches.map((item) => {
                          const qty = cart[item.id]?.qty || 0;
                          return (
                            <div
                              key={item.id}
                              className="rounded-2xl bg-white hover:bg-[#EFE2D5]/55 border border-[#EFE3D7] p-2.5 flex items-center justify-between gap-3 transition"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDockTab(null);
                                  onSelectProduct(item);
                                }}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left"
                              >
                                <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#EFE2D5] shrink-0">
                                  <CafeItemPhoto item={item} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="font-display font-bold text-sm text-[#2C1A11] truncate flex items-center gap-1">
                                    <span className="truncate">{item.name}</span>
                                    <ArrowUpRight className="w-3.5 h-3.5 text-[#9E532E] shrink-0" />
                                  </p>
                                  <p className="text-[11px] font-mono text-[#7D6657] truncate">
                                    {item.category} · ₹{Number(item.price).toFixed(0)}
                                  </p>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => addItem(item)}
                                className="h-8 px-3 rounded-full bg-[#9E532E] hover:bg-[#864423] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition active:scale-90"
                                aria-label={`Add ${item.name} to bag`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{qty > 0 ? qty : 'Add'}</span>
                              </button>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Inline Checkout Bar inside AI Chat when items > 0 */}
              <AnimatePresence>
                {totalItems > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 14 }}
                    transition={{ duration: 0.2, ease: CAFE_EASE }}
                    className="px-3 pt-2 pb-1 bg-white/95 border-t border-[#E8D8C8] shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => setCheckoutOpen(true)}
                      className="w-full bg-[#2C1A11] hover:bg-[#3A2217] text-white rounded-full p-2 pl-3 shadow-md flex items-center justify-between transition active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-[#EED7C5] text-[#2C1A11] flex items-center justify-center shrink-0">
                          <ShoppingBag className="w-3.5 h-3.5" />
                        </span>
                        <div className="text-left leading-tight">
                          <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#EED7C5]">
                            {totalItems} {totalItems === 1 ? 'Item' : 'Items'} in Bag
                          </p>
                          <p className="font-mono font-bold text-sm text-white font-tabular">
                            ₹{totalAmount.toFixed(0)}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 bg-[#9E532E] text-white px-4 py-1.5 rounded-full font-sans font-bold text-xs">
                        Checkout
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Bottom Chat Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (trimmedQuery) handleAskAi();
                }}
                className="p-3 border-t border-[#E8D8C8] bg-white/95 flex items-center gap-2 shrink-0"
              >
                <div className="flex-1 flex items-center gap-2 rounded-full bg-[#FAF3EC] border border-[#E2D0BE] focus-within:border-[#9E532E] px-3.5 py-2 transition">
                  <input
                    ref={aiInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ask Garix: “something warm & cozy”…"
                    className="flex-1 bg-transparent text-xs sm:text-sm font-medium text-[#2C1A11] placeholder:text-[#9E8A7B] focus:outline-none"
                    aria-label="Message Garix AI or search menu"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="w-6 h-6 rounded-full hover:bg-[#EFE2D5] text-[#7D6657] flex items-center justify-center shrink-0"
                      aria-label="Clear message"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!trimmedQuery || aiLoading}
                  className="w-10 h-10 rounded-full bg-[#9E532E] hover:bg-[#864423] disabled:opacity-45 text-white flex items-center justify-center shrink-0 shadow-sm transition active:scale-95"
                  aria-label="Send to Garix AI"
                >
                  {aiLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <SendHorizontal className="w-4 h-4" />
                  )}
                </button>
              </form>
            </motion.section>
          )}

          {activeDockTab === 'categories' && (
            <motion.section
              key="panel-categories"
              aria-label="Browse categories"
              initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: 14, scale: 0.98 }}
              transition={{ duration: 0.24, ease: CAFE_EASE }}
              className="pointer-events-auto bg-[#FAF3EC] w-full max-h-[68svh] rounded-[28px] border border-[#DFCEBC] shadow-[0_24px_52px_-14px_rgba(44,26,17,0.4)] flex flex-col overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E8D8C8] bg-white/85 flex items-center justify-between shrink-0">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9E532E]">
                    Explore Menu · {categoryGroups.length} Categories
                  </span>
                  <h2 className="font-display font-bold text-base sm:text-lg text-[#2C1A11]">
                    Jump to a Category
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDockTab(null)}
                  className="w-8 h-8 rounded-full bg-[#EFE2D5] hover:bg-[#E4D1BE] flex items-center justify-center text-[#56321F]"
                  aria-label="Close categories panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Full-Bleed Visual Category Cards (no sublists) */}
              <div className="flex-1 overflow-y-auto hide-scrollbar p-3.5 space-y-2.5">
                {categoryGroups.map((cat) => {
                  const isActive = cat.id === activeCategoryId;
                  const Icon = getCategoryIcon(cat.name);
                  const photoUrl = getItemPhotoUrl(cat.spotlightItem);

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategoryCard(cat)}
                      className={`group relative w-full h-32 sm:h-36 rounded-2xl overflow-hidden text-left border transition active:scale-[0.99] ${
                        isActive
                          ? 'border-[#9E532E] ring-2 ring-[#9E532E]/35 shadow-md'
                          : 'border-[#DFCEBC] shadow-sm'
                      }`}
                    >
                      <img
                        src={photoUrl}
                        alt={cat.name}
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-r from-[#1A0E08]/95 via-[#1A0E08]/75 to-[#1A0E08]/25"
                        aria-hidden="true"
                      />

                      <div className="relative z-10 h-full px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#EED7C5] drop-shadow-sm">
                              <Icon className="w-3 h-3 text-[#EED7C5]" />
                              {cat.indexLabel} · {String(cat.items.length).padStart(2, '0')} ITEMS
                            </span>
                            {isActive && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/95 text-white font-mono text-[9px] font-bold uppercase tracking-[0.08em] shadow-sm">
                                Current
                              </span>
                            )}
                          </div>

                          <h3 className="font-display font-bold text-xl sm:text-2xl text-white leading-tight truncate drop-shadow-sm">
                            {cat.name}
                          </h3>
                        </div>

                        <span className="w-9 h-9 rounded-full bg-white/90 group-hover:bg-white text-[#2C1A11] flex items-center justify-center shrink-0 shadow-md transition-transform group-hover:translate-x-0.5">
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* STICKY 3-BUTTON EXPANDING BOTTOM NAVBAR */}
        <nav
          aria-label="Primary menu navigation"
          className="pointer-events-auto rounded-[28px] bg-[#FAF3EC]/95 backdrop-blur-xl border border-[#DFCEBC] p-1.5 shadow-[0_18px_42px_-12px_rgba(44,26,17,0.34)] flex items-center gap-1.5"
        >
          {/* Left: Orders History */}
          <motion.button
            layout
            type="button"
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={() => toggleTab('orders')}
            style={{ flexGrow: ordersFlex, flexBasis: 0 }}
            aria-label="Orders history"
            className={`h-12 min-w-0 rounded-[22px] px-3 flex items-center justify-center gap-2 transition-colors ${
              activeDockTab === 'orders'
                ? 'bg-[#2C1A11] text-white shadow-sm'
                : 'bg-white/70 hover:bg-white text-[#2C1A11] border border-[#E8D8C8]/70'
            }`}
          >
            <span className="relative shrink-0">
              <ReceiptText
                className={`w-4 h-4 ${
                  activeDockTab === 'orders' ? 'text-[#EED7C5]' : 'text-[#9E532E]'
                }`}
              />
              {activeOrders.length > 0 && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 pulse-dot ring-2 ring-white" />
              )}
            </span>

            {activeDockTab === 'orders' ? (
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-semibold truncate">
                  {activeOrders.length > 0 ? `Orders (${activeOrders.length})` : 'Orders'}
                </span>
                <X className="w-3.5 h-3.5 text-[#EED7C5] shrink-0" />
              </span>
            ) : activeDockTab === null ? (
              <span className="text-xs font-semibold truncate">
                {activeOrders.length > 0 ? `Orders · ${activeOrders.length}` : 'Orders'}
              </span>
            ) : null}
          </motion.button>

          {/* Center (Prominent): Garix AI — Clear Idle (Porcelain + Copper Glow) vs Active (Espresso + Amber Inner Glow) */}
          <motion.button
            layout
            type="button"
            data-ai-spotlight="dock-button"
            aria-pressed={activeDockTab === 'ai'}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={() => toggleTab('ai')}
            style={{ flexGrow: aiFlex, flexBasis: 0 }}
            aria-label={activeDockTab === 'ai' ? 'Close Garix AI chat' : 'Open Garix AI chat'}
            className={`relative overflow-hidden h-12 min-w-0 rounded-[22px] px-3.5 flex items-center justify-center gap-2 transition-all ${
              activeDockTab === 'ai'
                ? 'bg-gradient-to-b from-[#6B3B22] via-[#56321F] to-[#3B1F11] border border-[#E2A878]/55 text-[#FAF3EC] shadow-[inset_0_0_24px_rgba(232,168,116,0.5),inset_0_1px_1px_rgba(255,232,209,0.35),0_10px_24px_-6px_rgba(86,50,31,0.48)]'
                : 'bg-gradient-to-b from-white via-[#FFF9F2] to-[#F6E4D3] hover:to-[#F3DAC3] border border-[#D4A17A]/45 text-[#2C1A11] shadow-[inset_0_0_18px_rgba(181,106,63,0.28),inset_0_1px_1px_rgba(255,255,255,0.95),0_8px_20px_-8px_rgba(158,83,46,0.25)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-[22px] ${
                activeDockTab === 'ai'
                  ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(247,203,164,0.34),transparent_68%)]'
                  : 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.85),transparent_68%)]'
              }`}
            />
            <span className="relative z-10 flex items-center justify-center gap-2 min-w-0">
              <GarixAiMark
                className={`w-6 h-6 ${activeDockTab === 'ai' ? 'text-[#FAF3EC]' : 'text-[#2C1A11]'}`}
                sparkleClassName={
                  activeDockTab === 'ai'
                    ? 'w-2.5 h-2.5 text-[#F6C89F] fill-[#F6C89F]'
                    : 'w-2.5 h-2.5 text-[#9E532E] fill-[#9E532E]'
                }
                strokeWidth={4.1}
              />

              {activeDockTab === 'ai' ? (
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 pulse-dot shrink-0" />
                  <span className="text-xs sm:text-sm font-display font-bold text-[#FAF3EC] truncate">
                    Garix AI
                  </span>
                  <X className="w-3.5 h-3.5 text-[#F4DFC8] shrink-0" />
                </span>
              ) : activeDockTab === null ? (
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs sm:text-sm font-display font-bold text-[#2C1A11] truncate">
                    Garix AI
                  </span>
                  <Sparkles className="w-3.5 h-3.5 text-[#9E532E] shrink-0" />
                </span>
              ) : null}
            </span>
          </motion.button>

          {/* Right: Categories Sidebar */}
          <motion.button
            layout
            type="button"
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={() => toggleTab('categories')}
            style={{ flexGrow: catsFlex, flexBasis: 0 }}
            aria-label="Browse categories"
            className={`h-12 min-w-0 rounded-[22px] px-3 flex items-center justify-center gap-2 transition-colors ${
              activeDockTab === 'categories'
                ? 'bg-[#2C1A11] text-white shadow-sm'
                : 'bg-white/70 hover:bg-white text-[#2C1A11] border border-[#E8D8C8]/70'
            }`}
          >
            {activeDockTab === 'categories' ? (
              <>
                <LayoutGrid className="w-4 h-4 text-[#EED7C5] shrink-0" />
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold truncate">Categories</span>
                  <X className="w-3.5 h-3.5 text-[#EED7C5] shrink-0" />
                </span>
              </>
            ) : (
              <>
                <ActiveCatIcon className="w-4 h-4 text-[#9E532E] shrink-0" />
                {activeDockTab === null && (
                  <span className="text-xs font-semibold truncate">Menu</span>
                )}
              </>
            )}
          </motion.button>
        </nav>
      </div>
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, ArrowUpRight, Sparkles, Loader2, Check, SendHorizontal, ShoppingBag, ArrowRight } from 'lucide-react';
import { CafeItemPhoto, CatCoffeeLogo } from '../CafeArtwork';
import { CAFE_EASE } from '../../animations/motionVariants';
import { aiRecommendMenu } from '../../services/api';
import { useMenuStore } from '../../context/MenuStoreContext';
import type { MenuItem } from '../../types/menu';

interface GlobalSearchModalProps {
  isOpen: boolean;
  items: MenuItem[];
  cart: Record<number, { qty: number }>;
  onClose: () => void;
  onSelectProduct: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

interface AiPick {
  item: MenuItem;
  reason: string;
}

const MOOD_CHIPS = [
  {
    label: 'Warm & comforting',
    prompt: 'My mood is to eat or drink something warm and comforting',
  },
  {
    label: 'Iced caffeine',
    prompt: 'Strong iced coffee to wake me up',
  },
  {
    label: 'Sweet mood lift',
    prompt: 'Something sweet and chocolatey to lift my mood',
  },
  {
    label: 'Hungry & savory',
    prompt: 'Hungry for a warm savory sandwich or bite',
  },
];

export function GlobalSearchModal({
  isOpen,
  items,
  cart,
  onClose,
  onSelectProduct,
  onQuickAdd,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [submittedPrompt, setSubmittedPrompt] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiPicks, setAiPicks] = useState<AiPick[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const { totalItems, totalAmount, setCheckoutOpen } = useMenuStore();

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return items
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [items, query]);

  const clearAiState = () => {
    setSubmittedPrompt(null);
    setAiReply(null);
    setAiPicks([]);
    setAiError(null);
  };

  const handleAskAi = async (customPrompt?: string) => {
    const text = (customPrompt ?? query).trim();
    if (!text) return;

    setSubmittedPrompt(text);
    setQuery('');
    setAiLoading(true);
    setAiError(null);
    try {
      const cartItemIds = Object.keys(cart).map((id) => Number(id));
      const res = await aiRecommendMenu({ query: text, cartItemIds });
      const resolved: AiPick[] = (res?.recommendations || [])
        .map((rec: { item_id: number; reason: string }) => {
          const matchedItem = items.find((m) => Number(m.id) === Number(rec.item_id));
          if (!matchedItem) return null;
          return { item: matchedItem, reason: rec.reason };
        })
        .filter(Boolean) as AiPick[];

      setAiReply(res?.reply || 'Picked just for your mood.');
      setAiPicks(resolved);
    } catch {
      setAiError('Could not reach Garix AI right now. Try typing an item name.');
    } finally {
      setAiLoading(false);
    }
  };

  const trimmedQuery = query.trim();
  const showingAiView = Boolean(aiReply || aiLoading || aiError);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-[#2C1A11]/55 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.24, ease: CAFE_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-[82svh] sm:h-[76vh] bg-[#FAF3EC] rounded-t-[30px] sm:rounded-[28px] shadow-2xl border border-[#DFCEBC] flex flex-col overflow-hidden"
          >
            {/* Top Chat Header */}
            <div className="px-4 py-3.5 border-b border-[#E8D8C8] bg-white/85 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[#56321F] text-[#FAF3EC] flex items-center justify-center shrink-0 shadow-sm">
                  <CatCoffeeLogo className="w-5 h-5" strokeWidth={4.2} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display font-bold text-base text-[#2C1A11] truncate">
                      Garix AI
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFE2D5] text-[#9E532E] font-mono text-[9px] uppercase tracking-[0.12em] font-bold">
                      <Sparkles className="w-2.5 h-2.5" />
                      Concierge
                    </span>
                  </div>
                  <p className="text-[11px] text-[#7D6657] truncate">
                    Ask by mood, craving, or search any item
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-full bg-[#EFE2D5] hover:bg-[#E4D1BE] text-[#56321F] text-xs font-semibold transition shrink-0"
              >
                Close
              </button>
            </div>

            {/* Middle Conversational Feed / Live Search Results */}
            <div className="flex-1 overflow-y-auto hide-scrollbar p-4 space-y-3">
              {!trimmedQuery && !showingAiView ? (
                /* Clean Conversational Welcome (No prefilled menu items) */
                <div className="space-y-4 py-2">
                  <div className="flex items-start gap-2.5 max-w-[90%]">
                    <span className="w-7 h-7 rounded-full bg-[#56321F] text-[#FAF3EC] flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                    <div className="rounded-2xl rounded-tl-sm bg-white border border-[#E8D8C8] px-3.5 py-2.5 shadow-sm">
                      <p className="text-xs sm:text-sm text-[#2C1A11] leading-relaxed">
                        Hey! Tell me your vibe or what you&rsquo;re craving — like{' '}
                        <span className="italic text-[#9E532E]">
                          &ldquo;something warm &amp; comforting after a busy day&rdquo;
                        </span>{' '}
                        — and I&rsquo;ll pick the best matches from our counter.
                      </p>
                    </div>
                  </div>

                  <div className="pl-9 space-y-2">
                    <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#7D6657]">
                      Try a quick mood
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {MOOD_CHIPS.map((chip) => (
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
              ) : showingAiView ? (
                /* Conversation Thread View */
                <div className="space-y-3">
                  {submittedPrompt && (
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#2C1A11] text-white px-3.5 py-2.5 text-xs sm:text-sm shadow-sm">
                        {submittedPrompt}
                      </div>
                    </div>
                  )}

                  {aiLoading ? (
                    <div className="flex items-start gap-2.5">
                      <span className="w-7 h-7 rounded-full bg-[#56321F] text-[#FAF3EC] flex items-center justify-center shrink-0">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      </span>
                      <div className="rounded-2xl rounded-tl-sm bg-[#EFE2D5] border border-[#E3CCB6] px-3.5 py-2.5 text-xs text-[#2C1A11]">
                        Garix is picking for your mood…
                      </div>
                    </div>
                  ) : aiError ? (
                    <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-center space-y-1">
                      <p className="text-xs font-medium text-red-700">{aiError}</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-[#56321F] text-[#FAF3EC] flex items-center justify-center shrink-0 mt-0.5">
                          <Sparkles className="w-3.5 h-3.5" />
                        </span>
                        <div className="flex-1 rounded-2xl rounded-tl-sm bg-[#EFE2D5] border border-[#E3CCB6] px-3.5 py-2.5 flex items-start justify-between gap-2">
                          <p className="text-xs sm:text-sm font-medium text-[#2C1A11] leading-relaxed">
                            {aiReply}
                          </p>
                          <button
                            type="button"
                            onClick={clearAiState}
                            className="text-[10px] font-mono uppercase tracking-[0.1em] text-[#7D6657] hover:text-[#2C1A11] shrink-0"
                          >
                            New chat
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 pl-1">
                        {aiPicks.map(({ item, reason }) => {
                          const qty = cart[item.id]?.qty || 0;
                          return (
                            <div
                              key={item.id}
                              className="rounded-2xl bg-white border border-[#E8D8C8] p-2.5 flex items-center justify-between gap-3 shadow-sm"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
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
                                  <p className="text-[11px] font-mono text-[#7D6657] mt-0.5">
                                    {item.category} · ₹{Number(item.price).toFixed(0)}
                                  </p>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => onQuickAdd(item)}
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
                    </>
                  )}
                </div>
              ) : (
                /* Live Typing Matches (single Send button at bottom sends to Garix AI) */
                <div className="space-y-2">
                  {matches.length === 0 ? (
                    <div className="py-8 text-center space-y-1.5">
                      <p className="font-display font-bold text-sm text-[#2C1A11]">
                        No exact menu match for &ldquo;{trimmedQuery}&rdquo;
                      </p>
                      <p className="text-xs text-[#7D6657]">
                        Tap the <span className="font-semibold text-[#9E532E]">Send</span> button below to ask Garix AI.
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
                                onClose();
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
                              onClick={() => onQuickAdd(item)}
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

            {/* Inline Checkout Bar (pops up smoothly when items are in bag without hiding AI chat) */}
            <AnimatePresence>
              {totalItems > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  transition={{ duration: 0.22, ease: CAFE_EASE }}
                  className="px-3 pt-2 pb-1 bg-white/95 border-t border-[#E8D8C8] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setCheckoutOpen(true);
                    }}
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

            {/* Bottom Pinned Chat Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (trimmedQuery) {
                  handleAskAi();
                }
              }}
              className="p-3 border-t border-[#E8D8C8] bg-white/95 flex items-center gap-2 shrink-0"
            >
              <div className="flex-1 flex items-center gap-2 rounded-full bg-[#FAF3EC] border border-[#E2D0BE] focus-within:border-[#9E532E] px-3.5 py-2 transition">
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                  }}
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

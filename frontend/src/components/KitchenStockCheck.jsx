import { useState, useEffect, useCallback, useMemo } from 'react';
import { CheckCheck, RefreshCw, AlertTriangle, PackageCheck } from 'lucide-react';
import { getInventorySummary, submitEodStockCheck } from '../services/api';
import { subscribeRoom } from '../services/realtime';
import { playSound } from '../services/sound';

const STATUS_BUTTONS = [
  {
    id: 'ok',
    label: 'OK',
    activeClass: 'bg-emerald-500 text-stone-950 border-emerald-400 shadow-sm',
    idleClass: 'bg-white/5 text-stone-300 border-white/10 hover:bg-white/10',
  },
  {
    id: 'low',
    label: 'Low',
    activeClass: 'bg-amber-400 text-stone-950 border-amber-300 shadow-sm',
    idleClass: 'bg-white/5 text-stone-300 border-white/10 hover:bg-white/10',
  },
  {
    id: 'out',
    label: 'Out',
    activeClass: 'bg-rose-500 text-white border-rose-400 shadow-sm',
    idleClass: 'bg-white/5 text-stone-300 border-white/10 hover:bg-white/10',
  },
];

export default function KitchenStockCheck({ onCountsChange }) {
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [checkedBy, setCheckedBy] = useState('Kitchen Staff');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  const loadStock = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getInventorySummary();
      const list = res.stockItems || [];
      setItems(list);
      const nextDrafts = {};
      for (const s of list) {
        nextDrafts[s.id] = { status: s.status || 'ok', current_qty: s.current_qty || '' };
      }
      setDrafts(nextDrafts);
      onCountsChange?.(res.counts);
    } catch (err) {
      console.error('Failed to load closing stock:', err);
    } finally {
      setLoading(false);
    }
  }, [onCountsChange]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  useEffect(() => {
    const unsubscribe = subscribeRoom('kitchen', {
      'inventory-updated': () => {
        loadStock();
      },
    });
    return () => unsubscribe();
  }, [loadStock]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      const cat = item.category || 'General';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(item);
    }
    return Array.from(map.entries());
  }, [items]);

  const liveCounts = useMemo(() => {
    let ok = 0;
    let low = 0;
    let out = 0;
    for (const item of items) {
      const st = drafts[item.id]?.status || item.status || 'ok';
      if (st === 'ok') ok += 1;
      else if (st === 'low') low += 1;
      else if (st === 'out') out += 1;
    }
    return { ok, low, out, total: items.length };
  }, [items, drafts]);

  function setItemStatus(id, status) {
    setSavedBanner(false);
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), status },
    }));
  }

  function setItemQty(id, current_qty) {
    setSavedBanner(false);
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { status: 'ok' }), current_qty },
    }));
  }

  async function handleSubmit() {
    if (items.length === 0) return;
    setSaving(true);
    try {
      const updates = items.map((item) => ({
        id: item.id,
        status: drafts[item.id]?.status || item.status || 'ok',
        current_qty: drafts[item.id]?.current_qty ?? item.current_qty ?? '',
      }));
      await submitEodStockCheck({ updates, checked_by: checkedBy });
      playSound('ready');
      setSavedBanner(true);
      await loadStock();
    } catch (err) {
      console.error('Failed to submit EOD stock check:', err);
    } finally {
      setSaving(false);
    }
  }

  if (loading && items.length === 0) {
    return (
      <div className="bg-[#171920] border border-white/10 rounded-[28px] h-72 flex items-center justify-center text-stone-400 text-sm">
        Loading closing stock checklist…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-[#171920] border border-[#F7DEC4]/30 rounded-[28px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#F7DEC4] font-bold">
            <PackageCheck className="w-3.5 h-3.5" />
            60-Second Closing Check
          </div>
          <h2 className="font-display font-bold text-xl text-white mt-0.5">
            Tap OK, Low, or Out for Each Shelf Item
          </h2>
          <p className="text-xs text-stone-400">
            No weighing required. Flagging <strong className="text-amber-300">Low</strong> or{' '}
            <strong className="text-rose-400">Out</strong> sends an instant morning restock list to the owner.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-xs font-mono bg-white/5 border border-white/10 rounded-full px-4 py-2">
            <span className="text-emerald-400 font-bold">{liveCounts.ok} OK</span>
            <span className="text-stone-600">·</span>
            <span className="text-amber-300 font-bold">{liveCounts.low} LOW</span>
            <span className="text-stone-600">·</span>
            <span className="text-rose-400 font-bold">{liveCounts.out} OUT</span>
          </div>

          <input
            type="text"
            value={checkedBy}
            onChange={(e) => setCheckedBy(e.target.value)}
            placeholder="Your name"
            className="px-3.5 py-2 rounded-full bg-white/5 border border-white/15 text-xs text-white placeholder:text-stone-500 w-36"
            aria-label="Staff name"
          />

          <button
            type="button"
            onClick={loadStock}
            className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-stone-300 transition"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || items.length === 0}
            className="px-5 py-2.5 rounded-full bg-[#F7DEC4] hover:bg-[#f2d0ac] text-[#17171A] text-xs font-bold flex items-center gap-2 transition disabled:opacity-50"
          >
            <CheckCheck className="w-4 h-4" />
            {saving ? 'Saving…' : 'Submit Closing Check'}
          </button>
        </div>
      </div>

      {savedBanner && (
        <div className="bg-emerald-950/70 border border-emerald-500/40 rounded-2xl px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            Closing check saved! Owner’s <strong>Stock &amp; Profit Pulse</strong> dashboard has been updated.
          </span>
        </div>
      )}

      {/* Category Groups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {grouped.map(([category, catItems]) => (
          <div
            key={category}
            className="bg-[#171920] border border-white/10 rounded-[28px] overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#F7DEC4]">{category}</h3>
              <span className="text-[11px] font-mono text-stone-400">{catItems.length} items</span>
            </div>

            <div className="divide-y divide-white/5">
              {catItems.map((item) => {
                const draft = drafts[item.id] || { status: item.status || 'ok', current_qty: '' };
                return (
                  <div
                    key={item.id}
                    className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                      draft.status === 'out'
                        ? 'bg-rose-950/25'
                        : draft.status === 'low'
                        ? 'bg-amber-950/20'
                        : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm text-white truncate">{item.name}</p>
                        {(draft.status === 'low' || draft.status === 'out') && (
                          <AlertTriangle
                            className={`w-3.5 h-3.5 shrink-0 ${
                              draft.status === 'out' ? 'text-rose-400' : 'text-amber-300'
                            }`}
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-stone-400 mt-0.5">
                        {item.par_level ? `Target: ${item.par_level}` : `Unit: ${item.unit}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="text"
                        placeholder="Qty (opt)"
                        value={draft.current_qty}
                        onChange={(e) => setItemQty(item.id, e.target.value)}
                        className="w-20 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-stone-200 placeholder:text-stone-500 font-mono"
                      />
                      <div className="flex items-center gap-1">
                        {STATUS_BUTTONS.map((btn) => {
                          const isActive = draft.status === btn.id;
                          return (
                            <button
                              key={btn.id}
                              type="button"
                              onClick={() => setItemStatus(item.id, btn.id)}
                              className={`px-3 py-2 rounded-xl border text-xs font-bold transition ${
                                isActive ? btn.activeClass : btn.idleClass
                              }`}
                            >
                              {btn.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

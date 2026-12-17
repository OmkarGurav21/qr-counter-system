import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Volume2,
  VolumeX,
  ChefHat,
  BellRing,
  CheckCheck,
  Clock,
  MessageCircle,
  Flame,
  Copy,
  Check,
  StickyNote,
  Printer,
  Banknote,
  ClipboardCheck,
} from 'lucide-react';
import KitchenStockCheck from '../components/KitchenStockCheck';
import {
  getKitchenOrders,
  updateOrderStatus,
  updateOrderNotes,
  completeTableOrders,
  collectCashPayment,
} from '../services/api';
import { subscribeRoom } from '../services/realtime';
import {
  installAutoUnlock,
  unlockAudio,
  playSound,
  playSoundForOrderStatus,
} from '../services/sound';

function getMinutesAgo(timestamp) {
  const diff = Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000);
  if (!Number.isFinite(diff) || diff < 0) return 0;
  return diff;
}

const SHORTHAND_PRESETS = ['RUSH', 'HOLD 2M', 'EXTRA HOT', 'LESS ICE', 'TAKEAWAY', 'EXTRA NAPKIN'];

/**
 * Condenses raw customization/notes ("Caffe Latte: Oat Milk, Less Sugar · Extra hot")
 * into crisp, high-contrast kitchen shorthand modifier tags.
 */
function parseKitchenNoteTags(rawNotes = '') {
  const text = String(rawNotes || '').trim();
  if (!text) return [];
  const tags = [];
  const seen = new Set();

  const segments = text.split(/[|·\n]+/).map((s) => s.trim()).filter(Boolean);
  for (const seg of segments) {
    const colonIdx = seg.indexOf(':');
    const body = colonIdx > 0 ? seg.slice(colonIdx + 1) : seg;
    const itemPrefix = colonIdx > 0 ? seg.slice(0, colonIdx).trim().split(' ').slice(0, 2).join(' ') : '';
    const parts = body.split(/[,;]+/).map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      const upper = part.toUpperCase();
      if (upper === 'STANDARD' || upper === 'REGULAR' || upper === 'CLASSIC BLEND' || upper === 'REGULAR ROAST') {
        continue;
      }
      const label = itemPrefix && parts.length <= 2 ? `${itemPrefix.toUpperCase()}: ${upper}` : upper;
      if (!seen.has(label)) {
        seen.add(label);
        tags.push(label);
      }
    }
  }
  return tags.slice(0, 8);
}

function buildKotCopyText(order) {
  const targetLabel = order.table_no ? `Table #${order.table_no}` : 'Counter Pickup';
  const lines = [
    `KOT TOKEN #${order.token_no || order.id} | ${targetLabel} | ${order.customer_name}`,
    `Time: ${new Date(order.paid_at || order.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} | Total: Rs.${Number(order.total_amount).toFixed(0)}`,
    '---',
    ...(order.items || []).map((i) => `${i.qty}x ${i.name} (GRX-${String(i.menu_item_id || i.id).padStart(3, '0')})`),
  ];
  if (order.notes) {
    lines.push('---', `NOTE: ${order.notes}`);
  }
  return lines.join('\n');
}

function buildTableBills(orders) {
  const byTable = new Map();
  for (const order of orders) {
    const tNo = Number(order.table_no);
    if (!Number.isInteger(tNo) || tNo <= 0) continue;

    if (!byTable.has(tNo)) {
      byTable.set(tNo, {
        table_no: tNo,
        orders: [],
        tokens: [],
        customers: new Set(),
        itemsMap: new Map(),
        grandTotal: 0,
        queuedCount: 0,
        preparingCount: 0,
        readyCount: 0,
        oldestCreatedAt: order.paid_at || order.created_at,
      });
    }
    const group = byTable.get(tNo);
    group.orders.push(order);
    group.tokens.push(`#${order.token_no || order.id}`);
    if (order.customer_name) group.customers.add(order.customer_name);
    group.grandTotal += Number(order.total_amount || 0);
    if (order.status === 'queued') group.queuedCount += 1;
    else if (order.status === 'preparing') group.preparingCount += 1;
    else if (order.status === 'ready') group.readyCount += 1;

    const ts = order.paid_at || order.created_at;
    if (new Date(ts).getTime() < new Date(group.oldestCreatedAt).getTime()) {
      group.oldestCreatedAt = ts;
    }

    for (const item of order.items || []) {
      const key = item.name;
      const existing = group.itemsMap.get(key) || {
        name: item.name,
        qty: 0,
        lineTotal: 0,
      };
      existing.qty += Number(item.qty || 1);
      existing.lineTotal += Number(item.price_at_order || item.price || 0) * Number(item.qty || 1);
      group.itemsMap.set(key, existing);
    }
  }

  return Array.from(byTable.values())
    .map((g) => ({
      table_no: g.table_no,
      orders: g.orders,
      tokens: g.tokens,
      customers: Array.from(g.customers),
      consolidatedItems: Array.from(g.itemsMap.values()),
      grandTotal: g.grandTotal,
      queuedCount: g.queuedCount,
      preparingCount: g.preparingCount,
      readyCount: g.readyCount,
      oldestCreatedAt: g.oldestCreatedAt,
    }))
    .sort((a, b) => a.table_no - b.table_no);
}

function buildTableBillCopyText(table) {
  return [
    `TABLE #${table.table_no} CONSOLIDATED BILL`,
    `Tokens: ${table.tokens.join(', ')} | Guests: ${table.customers.join(', ') || 'Guest'}`,
    '---',
    ...table.consolidatedItems.map(
      (i) => `${i.qty}x ${i.name}${i.lineTotal > 0 ? ` — Rs.${Math.round(i.lineTotal)}` : ''}`
    ),
    '---',
    `GRAND TOTAL: Rs.${Math.round(table.grandTotal)}`,
  ].join('\n');
}

function Kitchen() {
  const [orders, setOrders] = useState([]);
  const [connected, setConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioState, setAudioState] = useState('suspended');
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [busyTableNo, setBusyTableNo] = useState(null);
  const [copiedTableNo, setCopiedTableNo] = useState(null);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNoteId, setSavingNoteId] = useState(null);
  const [copiedKotId, setCopiedKotId] = useState(null);
  const [, setTick] = useState(0);
  const soundRef = useRef(soundEnabled);
  const knownStatusRef = useRef(new Map());
  const hasLoadedRef = useRef(false);
  const syncInFlightRef = useRef(false);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    return installAutoUnlock(setAudioState);
  }, []);

  // Refresh relative minute timers every 30s
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const syncKitchenOrders = async (allowSound = true) => {
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    try {
      const data = await getKitchenOrders();
      const prevMap = knownStatusRef.current;
      let sawNewOrder = false;
      let latestChangedStatus = null;

      if (hasLoadedRef.current && allowSound) {
        for (const o of data) {
          const prevStatus = prevMap.get(o.id);
          if (prevStatus === undefined) {
            sawNewOrder = true;
          } else if (prevStatus !== o.status) {
            latestChangedStatus = o.status;
          }
        }
      }

      const nextMap = new Map();
      data.forEach((o) => nextMap.set(o.id, o.status));
      knownStatusRef.current = nextMap;
      hasLoadedRef.current = true;
      setOrders(data);

      if (soundRef.current) {
        if (sawNewOrder) playSound('new_order');
        else if (latestChangedStatus) playSoundForOrderStatus(latestChangedStatus);
      }
    } catch (err) {
      console.error('Failed to fetch kitchen orders:', err);
    } finally {
      syncInFlightRef.current = false;
    }
  };

  useEffect(() => {
    syncKitchenOrders(false);

    return subscribeRoom('kitchen', {
      onConnect: () => {
        setConnected(true);
        syncKitchenOrders(true);
      },
      onDisconnect: () => setConnected(false),
      onSyncNeeded: () => syncKitchenOrders(true),
      events: {
        'new-order': (order) => {
          const isNew = !knownStatusRef.current.has(order.id);
          knownStatusRef.current.set(order.id, order.status);
          setOrders((prev) => {
            if (prev.some((o) => o.id === order.id)) return prev;
            return [...prev, order];
          });
          if (isNew && soundRef.current) {
            playSound('new_order');
          }
        },
        'order-updated': (updated) => {
          const prevStatus = knownStatusRef.current.get(updated.id);
          const statusChanged = prevStatus !== updated.status;
          knownStatusRef.current.set(updated.id, updated.status);

          setOrders((prev) => {
            if (updated.status === 'completed') {
              return prev.filter((o) => o.id !== updated.id);
            }
            const exists = prev.some((o) => o.id === updated.id);
            if (!exists) return [...prev, updated];
            return prev.map((o) => (o.id === updated.id ? updated : o));
          });

          if (statusChanged && soundRef.current) {
            playSoundForOrderStatus(updated.status);
          }
        },
        'table-completed': ({ table_no }) => {
          setOrders((prev) => prev.filter((o) => Number(o.table_no) !== Number(table_no)));
        },
      },
    });
  }, []);

  // Low-connectivity adaptive polling: fast (4s) when WS is down, gentle safety sync (15s) when live
  useEffect(() => {
    const intervalMs = connected ? 15000 : 4000;
    const id = setInterval(() => {
      syncKitchenOrders(true);
    }, intervalMs);
    return () => clearInterval(id);
  }, [connected]);

  const handleStatusChange = async (orderId, nextStatus) => {
    const prevStatus = knownStatusRef.current.get(orderId);
    knownStatusRef.current.set(orderId, nextStatus);
    await unlockAudio();
    setAudioState('running');
    if (soundRef.current) {
      playSoundForOrderStatus(nextStatus);
    }

    try {
      setBusyId(orderId);
      const updated = await updateOrderStatus(orderId, nextStatus);
      setOrders((prev) => {
        if (updated.status === 'completed') {
          return prev.filter((o) => o.id !== updated.id);
        }
        return prev.map((o) => (o.id === updated.id ? updated : o));
      });
    } catch (err) {
      if (prevStatus !== undefined) {
        knownStatusRef.current.set(orderId, prevStatus);
      }
      console.error('Status update failed:', err);
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    return {
      queued: orders.filter((o) => o.status === 'queued').length,
      preparing: orders.filter((o) => o.status === 'preparing').length,
      ready: orders.filter((o) => o.status === 'ready').length,
    };
  }, [orders]);

  const visibleOrders = useMemo(() => {
    if (filter === 'prep') {
      return orders.filter((o) => o.status === 'queued' || o.status === 'preparing');
    }
    if (filter === 'ready') {
      return orders.filter((o) => o.status === 'ready');
    }
    return orders;
  }, [orders, filter]);

  const tableBills = useMemo(() => buildTableBills(orders), [orders]);

  const handleSettleTable = async (tableNo) => {
    try {
      setBusyTableNo(tableNo);
      await completeTableOrders(tableNo);
      setOrders((prev) => prev.filter((o) => Number(o.table_no) !== Number(tableNo)));
    } catch (err) {
      console.error('Failed to settle table:', err);
    } finally {
      setBusyTableNo(null);
    }
  };

  const handleCollectCash = async (orderId) => {
    try {
      setBusyId(orderId);
      const res = await collectCashPayment(orderId);
      if (res?.order) {
        setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      }
    } catch (err) {
      console.error('Failed to mark cash payment complete:', err);
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyTableBill = async (table) => {
    try {
      await navigator.clipboard.writeText(buildTableBillCopyText(table));
      setCopiedTableNo(table.table_no);
      setTimeout(() => setCopiedTableNo(null), 1800);
    } catch {
      // Clipboard blocked fallback
    }
  };

  const prepTally = useMemo(() => {
    const map = new Map();
    for (const o of orders) {
      if (o.status !== 'queued' && o.status !== 'preparing') continue;
      for (const item of o.items || []) {
        map.set(item.name, (map.get(item.name) || 0) + Number(item.qty || 1));
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [orders]);

  const handleSaveKitchenNote = async (orderId, nextNote) => {
    try {
      setSavingNoteId(orderId);
      const updated = await updateOrderNotes(orderId, nextNote);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setEditingNoteId(null);
      setNoteDraft('');
    } catch (err) {
      console.error('Failed to save kitchen note:', err);
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleAppendNoteTag = async (order, tag) => {
    const current = String(order.notes || '').trim();
    const parts = current ? current.split(' · ').map((s) => s.trim()).filter(Boolean) : [];
    if (parts.some((p) => p.toUpperCase() === tag)) return;
    const next = [...parts, tag].join(' · ');
    await handleSaveKitchenNote(order.id, next);
  };

  const handleCopyKot = async (order) => {
    try {
      await navigator.clipboard.writeText(buildKotCopyText(order));
      setCopiedKotId(order.id);
      setTimeout(() => setCopiedKotId(null), 1800);
    } catch {
      // Clipboard blocked fallback
    }
  };

  const formatTime = (ts) =>
    new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="min-h-screen bg-[#0E1014] text-[#F8F6F2] p-4 sm:p-6">
      {/* Header */}
      <header className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#F7DEC4] text-[#17171A] flex items-center justify-center shrink-0">
              <ChefHat className="w-5 h-5" />
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#F7DEC4]/80">
                Live Bar &amp; Counter Queue
              </span>
              <h1 className="font-display font-bold text-2xl sm:text-[26px] tracking-[-0.025em] leading-tight">
                Counter{' '}
                <span className="font-serif italic font-semibold text-[#F7DEC4]">
                  Kitchen Display
                </span>
              </h1>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-3.5 py-1.5 text-xs">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                connected ? 'bg-emerald-400 pulse-dot' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span className="text-stone-300 font-medium">
              {connected ? 'Live Sync' : 'Auto-Sync (4s)'}
            </span>
          </div>

          {soundEnabled && audioState === 'suspended' && (
            <button
              onClick={async () => {
                await unlockAudio();
                setAudioState('running');
                playSound('new_order');
              }}
              className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold bg-[#F7DEC4] text-[#17171A] animate-pulse"
            >
              <Volume2 className="w-4 h-4" />
              Activate Audio
            </button>
          )}

          <button
            onClick={() => window.print()}
            className="no-print flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold border bg-white/5 hover:bg-white/10 border-white/10 text-stone-200 transition"
          >
            <Printer className="w-3.5 h-3.5" />
            Print KOTs
          </button>

          <button
            onClick={async () => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) {
                await unlockAudio();
                setAudioState('running');
                playSound('new_order');
              }
            }}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
              soundEnabled
                ? 'bg-[#F7DEC4]/15 border-[#F7DEC4]/40 text-[#F7DEC4]'
                : 'bg-white/5 border-white/10 text-slate-400'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {soundEnabled ? 'Chimes On' : 'Muted'}
          </button>
        </div>
      </header>

      {/* Active Batch Prep Tally Strip */}
      {prepTally.length > 0 && (
        <div className="max-w-7xl mx-auto mt-4 bg-[#171920] border border-[#F7DEC4]/25 rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#F7DEC4] font-bold mr-1">
            Batch Prep Now:
          </span>
          {prepTally.map(([itemName, qty]) => (
            <span
              key={itemName}
              className="inline-flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-full px-2.5 py-1 text-xs text-stone-100"
            >
              <strong className="font-mono text-[#F7DEC4]">{qty}×</strong>
              <span>{itemName}</span>
            </span>
          ))}
        </div>
      )}

      {/* Queue Stats + Tabs */}
      <div className="max-w-7xl mx-auto mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {[
            { id: 'all', label: `All Active (${orders.length})` },
            { id: 'prep', label: `In Kitchen (${counts.queued + counts.preparing})` },
            { id: 'ready', label: `Ready (${counts.ready})` },
            { id: 'tables', label: `Table Bills (${tableBills.length})` },
            { id: 'stock', label: 'Closing Stock' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                filter === tab.id
                  ? 'bg-[#F7DEC4] text-[#17171A]'
                  : 'bg-[#171920] text-stone-300 hover:bg-[#222530] border border-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs font-mono text-stone-400 font-tabular">
          <span>QUEUED: <strong className="text-[#F7DEC4]">{counts.queued}</strong></span>
          <span>PREPARING: <strong className="text-amber-300">{counts.preparing}</strong></span>
          <span>READY: <strong className="text-emerald-400">{counts.ready}</strong></span>
        </div>
      </div>

      {/* Tickets Grid / Table Bills Grid / Closing Stock */}
      <main className="max-w-7xl mx-auto mt-6">
        {filter === 'stock' ? (
          <KitchenStockCheck />
        ) : filter === 'tables' ? (
          tableBills.length === 0 ? (
            <div className="bg-[#15171D] border border-white/10 rounded-[28px] h-80 flex flex-col items-center justify-center text-center p-6">
              <div className="w-12 h-12 rounded-2xl bg-[#F7DEC4]/10 border border-[#F7DEC4]/25 text-[#F7DEC4] flex items-center justify-center mb-3.5">
                <CheckCheck className="w-6 h-6" />
              </div>
              <p className="font-display text-xl text-stone-200 font-semibold">
                No active table bills
              </p>
              <p className="text-xs text-stone-400 mt-1">
                Orders placed via Table QR (?table=1, ?table=2…) group here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {tableBills.map((table) => {
                const minsAgo = getMinutesAgo(table.oldestCreatedAt);
                const allReady = table.queuedCount === 0 && table.preparingCount === 0;
                return (
                  <div
                    key={table.table_no}
                    className={`rounded-[28px] p-5 border flex flex-col justify-between transition-all ${
                      allReady
                        ? 'bg-[#0E2419] border-emerald-500/60'
                        : 'bg-[#171920] border-[#F7DEC4]/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 pb-4 border-b border-white/10">
                        <div>
                          <span className="inline-block text-[10px] font-mono uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full font-bold bg-[#F7DEC4] text-[#17171A]">
                            {table.orders.length} {table.orders.length === 1 ? 'ORDER' : 'ORDERS'} ·{' '}
                            {table.tokens.join(', ')}
                          </span>
                          <div className="flex items-baseline gap-2.5 mt-2">
                            <span className="font-display font-extrabold text-4xl text-white font-tabular tracking-tight">
                              Table #{table.table_no}
                            </span>
                            <span className="text-sm font-medium text-stone-300 truncate max-w-[140px]">
                              {table.customers.join(', ')}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-white/5 text-stone-300 font-tabular">
                            <Clock className="w-3.5 h-3.5" />
                            {minsAgo}m
                          </span>
                          <p className="font-mono font-bold text-base text-[#F7DEC4] mt-1.5 font-tabular">
                            ₹{Math.round(table.grandTotal)}
                          </p>
                        </div>
                      </div>

                      <div className="py-4 space-y-2">
                        {table.consolidatedItems.map((item) => (
                          <div key={item.name} className="flex items-center justify-between text-sm font-medium">
                            <span className="text-stone-100 truncate pr-2">{item.name}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono font-bold text-[#F7DEC4] bg-[#F7DEC4]/10 border border-[#F7DEC4]/20 px-2 py-0.5 rounded-full text-xs font-tabular">
                                ×{item.qty}
                              </span>
                              {item.lineTotal > 0 && (
                                <span className="font-mono text-xs text-stone-400 w-12 text-right font-tabular">
                                  ₹{Math.round(item.lineTotal)}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/10 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-stone-400">
                        <span>
                          Q:{table.queuedCount} · P:{table.preparingCount} · R:{table.readyCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyTableBill(table)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-stone-200 border border-white/10 transition"
                        >
                          {copiedTableNo === table.table_no ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy Bill
                            </>
                          )}
                        </button>
                      </div>
                      {table.orders
                        .filter((o) => Number(o.cash_due_amount || 0) > 0)
                        .map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => handleCollectCash(o.id)}
                            disabled={busyId === o.id}
                            className="w-full py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-[#17171A] font-display font-bold text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <Banknote className="w-4 h-4" />
                            #{o.token_no || o.id} · Payment Complete (Cash ₹{Number(o.cash_due_amount).toFixed(0)})
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={() => handleSettleTable(table.table_no)}
                        disabled={busyTableNo === table.table_no}
                        className="w-full py-3.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-[#17171A] font-display font-bold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <CheckCheck className="w-4 h-4" />
                        {busyTableNo === table.table_no ? 'Clearing Table…' : `Settle & Clear Table #${table.table_no}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : visibleOrders.length === 0 ? (
          <div className="bg-[#15171D] border border-white/10 rounded-[28px] h-80 flex flex-col items-center justify-center text-center p-6">
            <div className="w-12 h-12 rounded-2xl bg-[#F7DEC4]/10 border border-[#F7DEC4]/25 text-[#F7DEC4] flex items-center justify-center mb-3.5">
              <Flame className="w-6 h-6" />
            </div>
            <p className="font-display text-xl text-stone-200 font-semibold">
              No active counter orders
            </p>
            <p className="text-xs text-stone-400 mt-1">
              Verified paid QR tickets will chime and appear automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleOrders.map((order) => {
              const minsAgo = getMinutesAgo(order.paid_at || order.created_at);
              const isQueued = order.status === 'queued';
              const isPreparing = order.status === 'preparing';
              const isReady = order.status === 'ready';
              const isLate = !isReady && minsAgo >= 8;

              return (
                <div
                  key={order.id}
                  className={`rounded-[28px] p-5 border flex flex-col justify-between transition-all ${
                    isReady
                      ? 'bg-[#0E2419] border-emerald-500/60'
                      : isPreparing
                      ? 'bg-[#171920] border-amber-300/60'
                      : 'bg-[#171920] border-[#F7DEC4]/60'
                  }`}
                >
                  <div>
                    {/* Top Token Row */}
                    <div className="flex items-start justify-between gap-2 pb-4 border-b border-white/10">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-block text-[10px] font-mono uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full font-bold ${
                              isReady
                                ? 'bg-emerald-400 text-[#0E1014]'
                                : isPreparing
                                ? 'bg-amber-300 text-[#0E1014]'
                                : 'bg-[#F7DEC4] text-[#17171A]'
                            }`}
                          >
                            {isReady
                              ? order.table_no
                                ? `READY · TABLE #${order.table_no}`
                                : 'READY FOR PICKUP'
                              : isPreparing
                              ? 'PREPARING'
                              : Number(order.cash_due_amount || 0) > 0
                              ? order.payment_status === 'partial_paid'
                                ? 'SPLIT PAY'
                                : 'CASH ORDER'
                              : 'NEW PAID'}
                          </span>
                          <span
                            className={`inline-block text-[10px] font-mono uppercase tracking-[0.12em] px-2.5 py-0.5 rounded-full font-bold ${
                              order.table_no
                                ? 'bg-white text-[#17171A]'
                                : 'bg-white/10 text-stone-300'
                            }`}
                          >
                            {order.table_no ? `TABLE #${order.table_no}` : 'COUNTER'}
                          </span>
                          {Number(order.cash_due_amount || 0) > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.1em] px-2.5 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40">
                              <Banknote className="w-3 h-3" />
                              {order.payment_status === 'partial_paid'
                                ? `₹${Number(order.online_paid_amount || 0).toFixed(0)} ONLINE · ₹${Number(
                                    order.cash_due_amount
                                  ).toFixed(0)} CASH DUE`
                                : `CASH DUE ₹${Number(order.cash_due_amount).toFixed(0)}`}
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-2.5 mt-2">
                          <span className="font-display font-extrabold text-5xl text-white font-tabular tracking-tight">
                            #{order.token_no || order.id}
                          </span>
                          <span className="text-lg font-semibold text-stone-200 truncate max-w-[150px]">
                            {order.customer_name}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div
                          className={`inline-flex items-center gap-1 font-mono text-xs font-bold px-2.5 py-1 rounded-full font-tabular ${
                            isLate
                              ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                              : 'bg-white/5 text-stone-300'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {minsAgo}m ago
                        </div>
                        <p className="text-[11px] font-mono text-stone-400 mt-1.5 font-tabular">
                          {formatTime(order.paid_at || order.created_at)} · ₹
                          {Number(order.total_amount).toFixed(0)}
                        </p>
                      </div>
                    </div>

                    {/* Items */}
                    <div className="py-4 space-y-2.5">
                      {(order.items || []).map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between text-base sm:text-lg font-medium"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="text-stone-100">{item.name}</span>
                            <span className="ml-2 font-mono text-[10px] text-stone-500">
                              GRX-{String(item.menu_item_id || item.id).padStart(3, '0')}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-[#F7DEC4] bg-[#F7DEC4]/10 border border-[#F7DEC4]/20 px-2.5 py-0.5 rounded-full text-sm font-tabular shrink-0">
                            ×{item.qty}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Kitchen Shorthand Tags + Staff Note Editor + Copy KOT */}
                    {(() => {
                      const tags = parseKitchenNoteTags(order.notes);
                      const isEditing = editingNoteId === order.id;
                      return (
                        <div className="mb-4 space-y-2">
                          {tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {tags.map((tag) => (
                                <span
                                  key={tag}
                                  className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold tracking-wider ${
                                    tag.includes('RUSH')
                                      ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                                      : 'bg-[#F7DEC4]/18 text-[#F7DEC4] border border-[#F7DEC4]/30'
                                  }`}
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}

                          {order.notes && (
                            <div className="bg-[#F7DEC4]/10 border border-[#F7DEC4]/25 rounded-2xl px-3.5 py-2 text-xs text-[#F7DEC4]">
                              <strong className="font-semibold">Prep Note:</strong> {order.notes}
                            </div>
                          )}

                          <div className="no-print flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingNoteId(null);
                                  setNoteDraft('');
                                } else {
                                  setEditingNoteId(order.id);
                                  setNoteDraft(order.notes || '');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-stone-300 transition"
                            >
                              <StickyNote className="w-3 h-3 text-[#F7DEC4]" />
                              {order.notes ? 'Edit Note' : '+ Staff Note'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyKot(order)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-stone-300 transition"
                            >
                              {copiedKotId === order.id ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3 text-stone-400" />
                              )}
                              {copiedKotId === order.id ? 'KOT Copied' : 'Copy KOT'}
                            </button>
                          </div>

                          {isEditing && (
                            <div className="no-print bg-[#0E1014] border border-white/15 rounded-2xl p-2.5 space-y-2">
                              <div className="flex flex-wrap gap-1">
                                {SHORTHAND_PRESETS.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => handleAppendNoteTag(order, preset)}
                                    disabled={savingNoteId === order.id}
                                    className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-[#F7DEC4]/20 text-[10px] font-mono text-[#F7DEC4]"
                                  >
                                    + {preset}
                                  </button>
                                ))}
                              </div>
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={noteDraft}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                  placeholder="Type kitchen / POS note…"
                                  className="flex-1 bg-[#171920] border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#F7DEC4]"
                                />
                                <button
                                  type="button"
                                  disabled={savingNoteId === order.id}
                                  onClick={() => handleSaveKitchenNote(order.id, noteDraft)}
                                  className="px-3 py-1.5 rounded-xl bg-[#F7DEC4] text-[#17171A] text-xs font-bold"
                                >
                                  {savingNoteId === order.id ? '…' : 'Save'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 space-y-2">
                    {Number(order.cash_due_amount || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCollectCash(order.id)}
                        disabled={busyId === order.id}
                        className="w-full py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-[#17171A] font-display font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Banknote className="w-4 h-4" />
                        Payment Complete (Cash ₹{Number(order.cash_due_amount).toFixed(0)})
                      </button>
                    )}
                    {isQueued && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => handleStatusChange(order.id, 'preparing')}
                          disabled={busyId === order.id}
                          className="py-3 rounded-full bg-amber-300 hover:bg-amber-200 text-[#17171A] font-display font-bold text-sm transition disabled:opacity-50"
                        >
                          Start Prep
                        </button>
                        <button
                          onClick={() => handleStatusChange(order.id, 'ready')}
                          disabled={busyId === order.id}
                          className="py-3 rounded-full bg-emerald-400 hover:bg-emerald-300 text-[#17171A] font-display font-bold text-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <BellRing className="w-4 h-4" />
                          Ready
                        </button>
                      </div>
                    )}

                    {isPreparing && (
                      <button
                        onClick={() => handleStatusChange(order.id, 'ready')}
                        disabled={busyId === order.id}
                        className="w-full py-3.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-[#17171A] font-display font-bold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <BellRing className="w-4 h-4" />
                        Mark Ready &amp; Alert WhatsApp
                      </button>
                    )}

                    {isReady && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-300 font-medium">
                          <MessageCircle className="w-3.5 h-3.5" />
                          {order.table_no
                            ? `WhatsApp ready alert dispatched for Table #${order.table_no}`
                            : 'WhatsApp pickup alert dispatched'}
                        </div>
                        <button
                          onClick={() => handleStatusChange(order.id, 'completed')}
                          disabled={busyId === order.id}
                          className="w-full py-3.5 rounded-full bg-[#F8F6F2] hover:bg-white text-[#17171A] font-display font-bold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <CheckCheck className="w-4 h-4" />
                          Mark Collected
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default Kitchen;

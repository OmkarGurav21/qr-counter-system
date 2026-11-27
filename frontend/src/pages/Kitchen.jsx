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
} from 'lucide-react';
import {
  getKitchenOrders,
  updateOrderStatus,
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

function Kitchen() {
  const [orders, setOrders] = useState([]);
  const [connected, setConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioState, setAudioState] = useState('suspended');
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [, setTick] = useState(0);
  const soundRef = useRef(soundEnabled);
  const knownStatusRef = useRef(new Map());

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

  useEffect(() => {
    getKitchenOrders()
      .then((data) => {
        const map = new Map();
        data.forEach((o) => map.set(o.id, o.status));
        knownStatusRef.current = map;
        setOrders(data);
      })
      .catch((err) => console.error('Failed to fetch kitchen orders:', err));

    return subscribeRoom('kitchen', {
      onConnect: () => setConnected(true),
      onDisconnect: () => setConnected(false),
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
      },
    });
  }, []);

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

  const formatTime = (ts) =>
    new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="min-h-screen bg-[#0E1015] text-white p-4 sm:p-6">
      {/* Header */}
      <header className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2.5">
            <ChefHat className="w-7 h-7 text-orange-500" />
            <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
              Counter Kitchen Display
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Only verified paid orders appear here · Oldest tickets first
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-3.5 py-1.5 text-xs">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                connected ? 'bg-emerald-400 pulse-dot' : 'bg-red-500'
              }`}
            />
            <span className="text-slate-300 font-medium">
              {connected ? 'Live Sync' : 'Reconnecting'}
            </span>
          </div>

          {soundEnabled && audioState === 'suspended' && (
            <button
              onClick={async () => {
                await unlockAudio();
                setAudioState('running');
                playSound('new_order');
              }}
              className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold bg-amber-400 text-black animate-pulse"
            >
              <Volume2 className="w-4 h-4" />
              Tap to Activate Audio
            </button>
          )}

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
                ? 'bg-orange-500/15 border-orange-500/40 text-orange-300'
                : 'bg-white/5 border-white/10 text-slate-400'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {soundEnabled ? 'Chime On' : 'Muted'}
          </button>
        </div>
      </header>

      {/* Queue Stats + Tabs */}
      <div className="max-w-7xl mx-auto mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {[
            { id: 'all', label: `All Active (${orders.length})` },
            { id: 'prep', label: `In Kitchen (${counts.queued + counts.preparing})` },
            { id: 'ready', label: `Ready at Counter (${counts.ready})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                filter === tab.id
                  ? 'bg-orange-500 text-white'
                  : 'bg-[#181B23] text-slate-300 hover:bg-[#222631] border border-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
          <span>QUEUED: <strong className="text-orange-400">{counts.queued}</strong></span>
          <span>PREPARING: <strong className="text-amber-300">{counts.preparing}</strong></span>
          <span>READY: <strong className="text-emerald-400">{counts.ready}</strong></span>
        </div>
      </div>

      {/* Tickets Grid */}
      <main className="max-w-7xl mx-auto mt-6">
        {visibleOrders.length === 0 ? (
          <div className="bg-[#161922] border border-white/10 rounded-3xl h-80 flex flex-col items-center justify-center text-center p-6">
            <Flame className="w-10 h-10 text-slate-600 mb-3" />
            <p className="font-display text-xl text-slate-400 font-semibold">
              No active counter orders
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Paid QR orders will chime and appear automatically.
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
                  className={`rounded-3xl p-5 border-2 flex flex-col justify-between transition-all ${
                    isReady
                      ? 'bg-emerald-950/35 border-emerald-500/70'
                      : isPreparing
                      ? 'bg-[#191C26] border-amber-400/70'
                      : 'bg-[#191C26] border-orange-500/70'
                  }`}
                >
                  <div>
                    {/* Top Token Row */}
                    <div className="flex items-start justify-between gap-2 pb-4 border-b border-white/10">
                      <div>
                        <span
                          className={`inline-block text-[10px] font-mono uppercase tracking-widest px-2.5 py-0.5 rounded-full font-bold ${
                            isReady
                              ? 'bg-emerald-500 text-black'
                              : isPreparing
                              ? 'bg-amber-400 text-black'
                              : 'bg-orange-500 text-white'
                          }`}
                        >
                          {isReady ? 'READY FOR PICKUP' : isPreparing ? 'PREPARING' : 'NEW PAID'}
                        </span>
                        <div className="flex items-baseline gap-2 mt-2">
                          <span className="font-display font-bold text-5xl text-white">
                            #{order.token_no || order.id}
                          </span>
                          <span className="text-lg font-semibold text-slate-200 truncate max-w-[150px]">
                            {order.customer_name}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div
                          className={`inline-flex items-center gap-1 font-mono text-xs font-bold px-2.5 py-1 rounded-lg ${
                            isLate
                              ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                              : 'bg-white/5 text-slate-300'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {minsAgo}m ago
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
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
                          className="flex items-center justify-between text-lg font-medium"
                        >
                          <span className="text-slate-100">{item.name}</span>
                          <span className="font-mono font-bold text-orange-400 bg-orange-500/10 px-2.5 py-0.5 rounded-lg">
                            ×{item.qty}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.notes && (
                      <div className="mb-4 bg-amber-500/15 border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-amber-200">
                        <strong>Note:</strong> {order.notes}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 space-y-2">
                    {isQueued && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => handleStatusChange(order.id, 'preparing')}
                          disabled={busyId === order.id}
                          className="py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-display font-bold text-sm transition disabled:opacity-50"
                        >
                          Start Prep
                        </button>
                        <button
                          onClick={() => handleStatusChange(order.id, 'ready')}
                          disabled={busyId === order.id}
                          className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-display font-bold text-sm transition flex items-center justify-center gap-1 disabled:opacity-50"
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
                        className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-display font-bold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <BellRing className="w-4 h-4" />
                        Mark Ready &amp; Alert WhatsApp
                      </button>
                    )}

                    {isReady && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-300">
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp pickup alert dispatched
                        </div>
                        <button
                          onClick={() => handleStatusChange(order.id, 'completed')}
                          disabled={busyId === order.id}
                          className="w-full py-3.5 rounded-xl bg-white hover:bg-stone-200 text-black font-display font-bold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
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

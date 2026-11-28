import { useEffect, useState, useRef } from 'react';
import { subscribeRoom } from '../services/realtime';
import { saveOrderToHistory } from '../services/orderHistory';
import {
  installAutoUnlock,
  unlockAudio,
  playSound,
  playSoundForOrderStatus,
} from '../services/sound';
import {
  CheckCircle2,
  Clock,
  ChefHat,
  BellRing,
  MessageCircle,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  Volume2,
  VolumeX,
  ArrowLeft,
} from 'lucide-react';

const STATUS_STEPS = [
  { key: 'queued', label: 'Paid & Queued', icon: CheckCircle2 },
  { key: 'preparing', label: 'Being Crafted', icon: ChefHat },
  { key: 'ready', label: 'Ready at Counter', icon: BellRing },
];

function getStepIndex(status) {
  if (status === 'completed' || status === 'ready') return 2;
  if (status === 'preparing') return 1;
  return 0;
}

function TokenTrackerCard({ initialOrder, cafeName = 'Garix Brew & Bite', onNewOrder }) {
  const [order, setOrder] = useState(initialOrder);
  const [copied, setCopied] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioState, setAudioState] = useState('suspended');
  const soundRef = useRef(soundEnabled);
  const lastStatusRef = useRef(initialOrder?.status);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    return installAutoUnlock(setAudioState);
  }, []);

  useEffect(() => {
    setOrder(initialOrder);
    lastStatusRef.current = initialOrder?.status;
    if (initialOrder?.id) {
      saveOrderToHistory(initialOrder);
    }
  }, [initialOrder?.id]);

  useEffect(() => {
    if (!order?.id) return;
    saveOrderToHistory(order);
    return subscribeRoom(`order:${order.id}`, {
      events: {
        'order-updated': (updated) => {
          if (updated && updated.id === order.id) {
            const statusChanged = updated.status && updated.status !== lastStatusRef.current;
            if (statusChanged) {
              lastStatusRef.current = updated.status;
              if (soundRef.current) {
                playSoundForOrderStatus(updated.status);
              }
            }
            saveOrderToHistory(updated);
            setOrder(updated);
          }
        },
        'whatsapp-dispatched': (log) => {
          if (log && log.order_id === order.id) {
            setOrder((prev) => {
              const next = {
                ...prev,
                whatsappLogs: [...(prev.whatsappLogs || []).filter((l) => l.id !== log.id), log],
              };
              saveOrderToHistory(next);
              return next;
            });
          }
        },
      },
    });
  }, [order?.id]);

  if (!order) return null;

  const currentStep = getStepIndex(order.status);
  const latestWhatsApp =
    order.whatsappLogs && order.whatsappLogs.length > 0
      ? order.whatsappLogs[order.whatsappLogs.length - 1]
      : null;

  const isReady = order.status === 'ready';
  const isCompleted = order.status === 'completed';

  const trackUrl = `${window.location.origin}/track/${order.id}`;
  const waShareUrl = latestWhatsApp
    ? `https://wa.me/${order.whatsapp_number}?text=${encodeURIComponent(latestWhatsApp.body)}`
    : null;

  const handleCopyTrack = () => {
    navigator.clipboard?.writeText(trackUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] px-4 py-6 sm:py-10 flex items-center justify-center">
      <div className="max-w-md w-full space-y-4">
        {/* Main Crevio Arch Token Pass Card */}
        <div className="bg-white rounded-[32px] shadow-crevio border border-[#EAE5DC] overflow-hidden">
          <div
            className={`relative px-6 pt-5 pb-11 text-center transition-colors overflow-hidden ${
              isReady
                ? 'bg-gradient-to-b from-[#D4F0DF] to-[#BCE7CD] text-[#0E2E1C]'
                : isCompleted
                ? 'bg-gradient-to-b from-[#ECE8E0] to-[#E2DDD3] text-[#17171A]'
                : 'bg-gradient-to-b from-[#F9E8D6] to-[#F7DEC4] text-[#17171A]'
            }`}
          >
            {/* Subtle Concentric Watermark Rings */}
            <svg
              className="pointer-events-none absolute -top-12 -right-12 w-56 h-56 opacity-45"
              viewBox="0 0 240 240"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="120" cy="120" r="110" stroke="#FFFFFF" strokeWidth="1.2" />
              <circle cx="120" cy="120" r="78" stroke="#FFFFFF" strokeWidth="1" />
            </svg>

            <div className="relative z-10 flex items-center justify-between gap-2 mb-4">
              {onNewOrder ? (
                <button
                  type="button"
                  onClick={onNewOrder}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold bg-white/75 hover:bg-white text-[#17171A] border border-white transition shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Menu &amp; Orders</span>
                </button>
              ) : (
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] opacity-80 truncate text-left">
                  {cafeName}
                </p>
              )}
              <button
                type="button"
                onClick={async () => {
                  if (soundEnabled && audioState === 'suspended') {
                    await unlockAudio();
                    setAudioState('running');
                    playSound('ready');
                    return;
                  }
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) {
                    await unlockAudio();
                    setAudioState('running');
                    playSound('preparing');
                  }
                }}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold bg-white/80 hover:bg-white text-[#17171A] border border-white transition"
                title="Toggle status chimes"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>
                  {!soundEnabled
                    ? 'Muted'
                    : audioState === 'suspended'
                    ? 'Enable Chimes'
                    : 'Chimes On'}
                </span>
              </button>
            </div>

            <div className="relative z-10">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] opacity-70 block">
                Daily Pickup Token
              </span>
              <div className="mt-1 inline-flex items-baseline justify-center gap-1">
                <span className="font-mono text-3xl opacity-60 font-bold">#</span>
                <span className="font-display font-extrabold text-6xl tracking-[-0.04em] font-tabular">
                  {order.token_no || order.id}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold opacity-90">
                {isReady
                  ? 'Ready now — please collect at the counter.'
                  : isCompleted
                  ? 'Order collected. Enjoy every sip!'
                  : `Hi ${order.customer_name}, kitchen has queued your paid order.`}
              </p>

              {!isReady && !isCompleted && (
                <div className="mt-3.5 inline-flex items-center gap-1.5 bg-white/85 border border-white px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#17171A] shadow-sm">
                  <Clock className="w-3.5 h-3.5 text-[#8D5B32]" />
                  <span>Est. Ready in ~{order.estimated_minutes} mins</span>
                </div>
              )}
            </div>
          </div>

          {/* Overlapping Crisp White Sheet Body */}
          <div className="-mt-6 relative z-20 rounded-t-[30px] bg-white">
            {/* Live 3-step horizontal icon progress bar */}
            <div className="px-6 py-5 border-b border-[#F1EDE4]">
              <div className="grid grid-cols-3 gap-2">
                {STATUS_STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const done = idx <= currentStep;
                  const active = idx === currentStep && !isCompleted;
                  return (
                    <div key={step.key} className="text-center">
                      <div
                        className={`w-11 h-11 mx-auto rounded-2xl flex items-center justify-center transition-all ${
                          done
                            ? isReady && idx === 2
                              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                              : 'bg-[#17171A] text-[#F7DEC4]'
                            : 'bg-[#F6F5F1] text-[#A2A5AD]'
                        } ${active ? 'ring-4 ring-[#F7DEC4]' : ''}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <p
                        className={`mt-2 text-[11px] font-semibold leading-tight ${
                          done ? 'text-[#17171A]' : 'text-[#A2A5AD]'
                        }`}
                      >
                        {step.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Order Items Recap */}
            <div className="px-6 py-5 space-y-3">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#7B7E87] font-semibold">
                <span>Order Summary</span>
                <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full font-tabular">
                  PAID ₹{Number(order.total_amount).toFixed(0)}
                </span>
              </div>
              <div className="space-y-2">
                {(order.items || []).map((item, idx) => (
                  <div key={idx} className="flex justify-between text-sm text-[#17171A]">
                    <span className="font-medium">
                      <strong className="font-mono text-[#8D5B32] mr-1.5">{item.qty}×</strong>
                      {item.name}
                    </span>
                    <span className="font-mono text-[#555861] font-tabular">
                      ₹{(Number(item.price) * item.qty).toFixed(0)}
                    </span>
                  </div>
                ))}
              </div>
              {order.notes && (
                <div className="text-xs bg-[#FAF7F2] border border-[#EAE5DC] rounded-2xl px-3.5 py-2.5 text-[#5E5247]">
                  <span className="font-semibold text-[#17171A]">Note:</span> {order.notes}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* WhatsApp Dispatch Card */}
        {latestWhatsApp && (
          <div className="bg-white rounded-[28px] shadow-sm border border-[#E5DEC9] overflow-hidden">
            <div className="bg-[#FAF7F2] px-5 py-3.5 border-b border-[#EAE5DC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#17171A]">
                    WhatsApp Alert Dispatched
                  </p>
                  <p className="text-[11px] text-[#6E717A] font-mono">
                    +{order.whatsapp_number} ·{' '}
                    {latestWhatsApp.provider === 'meta_cloud'
                      ? 'Meta Cloud API'
                      : 'Live Preview'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono uppercase px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold shrink-0">
                {latestWhatsApp.delivery_status}
              </span>
            </div>
            <div className="p-4 bg-[#EFEAE2]">
              <div className="bg-[#D9FDD3] text-[#17171A] rounded-2xl rounded-tr-sm p-3.5 text-xs whitespace-pre-line shadow-sm leading-relaxed font-sans">
                {latestWhatsApp.body}
              </div>
              {waShareUrl && (
                <a
                  href={waShareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 w-full py-2.5 rounded-full bg-white hover:bg-[#FAF7F2] text-emerald-800 font-semibold text-xs flex items-center justify-center gap-1.5 border border-[#D8E2D6] transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Receipt in WhatsApp
                </a>
              )}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={handleCopyTrack}
            className="flex-1 py-3.5 rounded-full bg-white border border-[#DED7CB] text-[#17171A] font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-[#FAF7F2] transition"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Link Copied' : 'Save Tracker'}
          </button>
          {onNewOrder && (
            <button
              type="button"
              onClick={onNewOrder}
              className="flex-1 py-3.5 rounded-full bg-[#17171A] hover:bg-[#2A2A30] text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-pill transition"
            >
              <Sparkles className="w-4 h-4 text-[#F7DEC4]" />
              New Order
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default TokenTrackerCard;

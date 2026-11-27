import { useEffect, useState, useRef } from 'react';
import { subscribeRoom } from '../services/realtime';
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
} from 'lucide-react';

const STATUS_STEPS = [
  { key: 'queued', label: 'Paid & Queued', icon: CheckCircle2 },
  { key: 'preparing', label: 'Being Prepared', icon: ChefHat },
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
  }, [initialOrder?.id]);

  useEffect(() => {
    if (!order?.id) return;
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
            setOrder(updated);
          }
        },
        'whatsapp-dispatched': (log) => {
          if (log && log.order_id === order.id) {
            setOrder((prev) => ({
              ...prev,
              whatsappLogs: [...(prev.whatsappLogs || []).filter((l) => l.id !== log.id), log],
            }));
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
    <div className="min-h-screen bg-[#FAF7F2] px-4 py-8 flex items-center justify-center">
      <div className="max-w-md w-full space-y-4">
        {/* Main Token Ticket Card */}
        <div className="bg-white rounded-3xl shadow-xl border border-stone-200/80 overflow-hidden">
          <div
            className={`px-6 pt-5 pb-7 text-center transition-colors ${
              isReady
                ? 'bg-emerald-600 text-white'
                : isCompleted
                ? 'bg-stone-800 text-white'
                : 'bg-[#141519] text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-white/70 truncate text-left">
                {cafeName} · Pickup Token
              </p>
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
                className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold bg-white/15 hover:bg-white/25 text-white transition"
                title="Toggle status chimes"
              >
                {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                {!soundEnabled
                  ? 'Muted'
                  : audioState === 'suspended'
                  ? 'Tap for Chimes'
                  : 'Chimes On'}
              </button>
            </div>
            <div className="mt-1 inline-flex items-baseline justify-center gap-1">
              <span className="font-mono text-2xl text-orange-400 font-bold">#</span>
              <span className="font-display font-bold text-6xl tracking-tight">
                {order.token_no || order.id}
              </span>
            </div>
            <p className="mt-2 text-sm text-white/85 font-medium">
              {isReady
                ? 'Ready now! Collect from the pickup counter.'
                : isCompleted
                ? 'Picked up · Enjoy your order!'
                : `Hi ${order.customer_name}, kitchen has received your paid order.`}
            </p>

            {!isReady && !isCompleted && (
              <div className="mt-4 inline-flex items-center gap-2 bg-white/10 border border-white/15 px-3.5 py-1.5 rounded-full text-xs font-medium">
                <Clock className="w-3.5 h-3.5 text-orange-400" />
                Est. Pickup: ~{order.estimated_minutes} mins
              </div>
            )}
          </div>

          {/* Live 3-step progress bar */}
          <div className="px-6 py-5 border-b border-stone-100">
            <div className="grid grid-cols-3 gap-2">
              {STATUS_STEPS.map((step, idx) => {
                const Icon = step.icon;
                const done = idx <= currentStep;
                const active = idx === currentStep && !isCompleted;
                return (
                  <div key={step.key} className="text-center">
                    <div
                      className={`w-10 h-10 mx-auto rounded-2xl flex items-center justify-center transition-all ${
                        done
                          ? isReady && idx === 2
                            ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                            : 'bg-orange-500 text-white'
                          : 'bg-stone-100 text-stone-400'
                      } ${active ? 'ring-4 ring-orange-500/20' : ''}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <p
                      className={`mt-2 text-[11px] font-semibold leading-tight ${
                        done ? 'text-stone-900' : 'text-stone-400'
                      }`}
                    >
                      {step.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Order Items */}
          <div className="px-6 py-5 space-y-3">
            <div className="flex items-center justify-between text-xs uppercase tracking-wider text-stone-400 font-semibold">
              <span>Order Summary</span>
              <span className="font-mono text-emerald-600">
                PAID ₹{Number(order.total_amount).toFixed(0)}
              </span>
            </div>
            <div className="space-y-2">
              {(order.items || []).map((item, idx) => (
                <div key={idx} className="flex justify-between text-sm text-stone-800">
                  <span>
                    <strong className="font-mono text-orange-600 mr-1.5">{item.qty}×</strong>
                    {item.name}
                  </span>
                  <span className="font-mono text-stone-600">
                    ₹{(Number(item.price) * item.qty).toFixed(0)}
                  </span>
                </div>
              ))}
            </div>
            {order.notes && (
              <div className="text-xs bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-stone-600">
                Note: {order.notes}
              </div>
            )}
          </div>
        </div>

        {/* WhatsApp Dispatch Card */}
        {latestWhatsApp && (
          <div className="bg-white rounded-3xl shadow-md border border-emerald-200/80 overflow-hidden">
            <div className="bg-emerald-50 px-5 py-3.5 border-b border-emerald-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-emerald-950">
                    WhatsApp Order Details Dispatched
                  </p>
                  <p className="text-[11px] text-emerald-700">
                    To +{order.whatsapp_number} ·{' '}
                    {latestWhatsApp.provider === 'meta_cloud'
                      ? 'Delivered via Meta Cloud API'
                      : 'Live Sandbox Preview'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-800 font-semibold">
                {latestWhatsApp.delivery_status}
              </span>
            </div>
            <div className="p-4 bg-[#EFEAE2]">
              <div className="bg-[#D9FDD3] text-stone-900 rounded-2xl rounded-tr-sm p-3.5 text-xs whitespace-pre-line shadow-sm leading-relaxed font-sans">
                {latestWhatsApp.body}
              </div>
              {waShareUrl && (
                <a
                  href={waShareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 w-full py-2.5 rounded-xl bg-white/90 hover:bg-white text-emerald-800 font-semibold text-xs flex items-center justify-center gap-1.5 border border-emerald-200/60 transition"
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
            className="flex-1 py-3.5 rounded-2xl bg-white border border-stone-200 text-stone-700 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-stone-50"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Link Copied' : 'Save Tracker Link'}
          </button>
          {onNewOrder && (
            <button
              type="button"
              onClick={onNewOrder}
              className="flex-1 py-3.5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-orange-500/20"
            >
              <Sparkles className="w-4 h-4" />
              New Order
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default TokenTrackerCard;

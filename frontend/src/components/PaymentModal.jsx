import { useState, useEffect } from 'react';
import { ShieldCheck, Smartphone, CreditCard, X, Loader2, CheckCircle2, ArrowRight } from 'lucide-react';
import { verifyPayment } from '../services/api';
import { unlockAudio } from '../services/sound';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function PaymentModal({ checkoutData, onSuccess, onClose, onError }) {
  const [selectedMethod, setSelectedMethod] = useState('GPay / UPI');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!checkoutData || checkoutData.payment?.provider !== 'razorpay') return;

    let cancelled = false;
    (async () => {
      setProcessing(true);
      const loaded = await loadRazorpayScript();
      if (!loaded || cancelled) {
        onError('Unable to load Razorpay checkout. Please try again.');
        setProcessing(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: checkoutData.payment.keyId,
        amount: checkoutData.payment.amountPaise,
        currency: checkoutData.payment.currency || 'INR',
        name: checkoutData.payment.cafeName || 'Garix Brew & Bite',
        description: `Counter Order #${checkoutData.orderId}`,
        order_id: checkoutData.payment.paymentOrderId,
        prefill: {
          name: checkoutData.customer.name,
          contact: checkoutData.customer.whatsappNumber,
        },
        theme: { color: '#9E532E' },
        handler: async (response) => {
          try {
            const verified = await verifyPayment(checkoutData.orderId, {
              payment_order_id: response.razorpay_order_id,
              payment_id: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            onSuccess(verified);
          } catch (err) {
            onError(err.response?.data?.error || 'Payment verification failed');
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
            onClose();
          },
        },
      });
      rzp.open();
    })();

    return () => {
      cancelled = true;
    };
  }, [checkoutData]);

  if (!checkoutData) return null;

  const isRazorpay = checkoutData.payment?.provider === 'razorpay';

  const handleDemoPay = async () => {
    unlockAudio();
    try {
      setProcessing(true);
      const verified = await verifyPayment(checkoutData.orderId, {
        payment_order_id: checkoutData.payment.paymentOrderId,
        payment_id: `upi_demo_${Date.now()}`,
        signature: checkoutData.payment.demoSignature,
      });
      onSuccess(verified);
    } catch (err) {
      onError(err.response?.data?.error || 'Payment failed. Please retry.');
    } finally {
      setProcessing(false);
    }
  };

  if (isRazorpay) {
    return (
      <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-[#FAF3EC] rounded-[32px] p-7 max-w-sm w-full text-center shadow-2xl border border-[#E8D8C8]">
          <Loader2 className="w-10 h-10 text-[#9E532E] animate-spin mx-auto mb-3.5" />
          <h3 className="font-display font-bold text-lg text-[#2C1A11]">Opening Secure Checkout…</h3>
          <p className="text-xs text-[#7D6657] mt-1">
            Order goes straight to the bar as soon as payment confirms.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 animate-fade-overlay flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-sheet-up bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] shadow-2xl overflow-hidden">
        {/* Warm Espresso & Cream Header */}
        <div className="bg-gradient-to-b from-[#56321F] to-[#432617] text-white px-6 pt-5 pb-8 flex items-start justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#EED7C5] bg-white/10 border border-white/15 px-2.5 py-1 rounded-full font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              Instant UPI Pay
            </span>
            <h3 className="font-display font-bold text-3xl mt-2.5 font-tabular">
              Pay ₹{Number(checkoutData.onlineAmount ?? checkoutData.amount).toFixed(0)}
            </h3>
            {checkoutData.paymentMethod === 'split' && Number(checkoutData.cashDueAmount || 0) > 0 && (
              <p className="text-[11px] font-mono text-amber-200 mt-1">
                Split Pay · + ₹{Number(checkoutData.cashDueAmount).toFixed(0)} Cash at Counter
              </p>
            )}
            <p className="text-xs text-[#EED7C5] mt-0.5 font-medium">
              {checkoutData.customer.name} · +{checkoutData.customer.whatsappNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition"
            aria-label="Close payment modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Overlapping Sheet Body */}
        <div className="-mt-4 rounded-t-[28px] bg-[#FAF3EC] p-6 space-y-5 relative z-10">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7D6657] mb-2.5">
              Choose Payment Method
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'GPay / UPI', sub: checkoutData.upiId || 'Instant UPI', icon: Smartphone },
                { label: 'PhonePe', sub: 'UPI Intent', icon: Smartphone },
                { label: 'Paytm UPI', sub: 'Fast Pay', icon: Smartphone },
                { label: 'Card / Wallet', sub: 'Visa · RuPay', icon: CreditCard },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = selectedMethod === opt.label;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setSelectedMethod(opt.label)}
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      active
                        ? 'border-[#9E532E] bg-white ring-1 ring-[#9E532E]'
                        : 'border-[#E8D8C8] hover:border-[#9E532E]/40 bg-white/75'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className={`w-4 h-4 ${active ? 'text-[#9E532E]' : 'text-[#7D6657]'}`} />
                      {active && <CheckCircle2 className="w-4 h-4 text-[#9E532E]" />}
                    </div>
                    <p className="font-semibold text-sm text-[#2C1A11] mt-2">{opt.label}</p>
                    <p className="text-[11px] text-[#7D6657]">{opt.sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#E8D8C8] rounded-2xl p-3.5 text-xs text-[#7D6657] leading-relaxed">
            <strong className="text-[#2C1A11]">Instant Counter Queue:</strong> Order enters kitchen
            prep &amp; sends your WhatsApp receipt immediately (~
            <strong className="text-[#2C1A11]">{checkoutData.estimatedMinutes} mins</strong>).
          </div>

          <button
            type="button"
            onClick={handleDemoPay}
            disabled={processing}
            className="w-full py-4 rounded-full bg-[#9E532E] hover:bg-[#864423] active:scale-[0.99] text-white font-sans font-bold text-sm sm:text-base shadow-pill transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {processing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-[#EED7C5]" />
                <span>Verifying &amp; Issuing Token…</span>
              </>
            ) : (
              <>
                <span>Confirm &amp; Pay ₹{Number(checkoutData.amount).toFixed(0)}</span>
                <ArrowRight className="w-4 h-4 text-[#EED7C5]" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default PaymentModal;

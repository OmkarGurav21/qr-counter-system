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
        name: checkoutData.payment.cafeName || 'Counter Cafe',
        description: `Counter Order #${checkoutData.orderId}`,
        order_id: checkoutData.payment.paymentOrderId,
        prefill: {
          name: checkoutData.customer.name,
          contact: checkoutData.customer.whatsappNumber,
        },
        theme: { color: '#17171A' },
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
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white rounded-[32px] p-7 max-w-sm w-full text-center shadow-2xl border border-[#EAE5DC]">
          <Loader2 className="w-10 h-10 text-[#17171A] animate-spin mx-auto mb-3.5" />
          <h3 className="font-display font-bold text-lg text-[#17171A]">Opening Secure Checkout…</h3>
          <p className="text-xs text-[#6E717A] mt-1">
            Order sends to kitchen immediately once payment confirms.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] shadow-2xl overflow-hidden">
        {/* Crevio Warm Peach Header */}
        <div className="bg-gradient-to-b from-[#F9E8D6] to-[#F7DEC4] text-[#17171A] px-6 pt-5 pb-8 flex items-start justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#5E5247] bg-white/80 border border-white px-2.5 py-1 rounded-full font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              Instant UPI Gate
            </span>
            <h3 className="font-display font-extrabold text-2xl mt-2.5 font-tabular">
              Pay ₹{Number(checkoutData.amount).toFixed(0)}
            </h3>
            <p className="text-xs text-[#5E5247] mt-0.5 font-medium">
              {checkoutData.customer.name} · +{checkoutData.customer.whatsappNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            className="w-9 h-9 rounded-full bg-white/80 hover:bg-white flex items-center justify-center text-[#17171A] transition"
            aria-label="Close payment modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Overlapping White Body */}
        <div className="-mt-4 rounded-t-[28px] bg-white p-6 space-y-5 relative z-10">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7B7E87] mb-2.5">
              Select Payment Method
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
                        ? 'border-[#17171A] bg-[#FCF1E4] ring-1 ring-[#17171A]'
                        : 'border-[#EAE5DC] hover:border-[#C8BFB2] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className={`w-4 h-4 ${active ? 'text-[#17171A]' : 'text-[#7B7E87]'}`} />
                      {active && <CheckCircle2 className="w-4 h-4 text-[#17171A]" />}
                    </div>
                    <p className="font-semibold text-sm text-[#17171A] mt-2">{opt.label}</p>
                    <p className="text-[11px] text-[#6E717A]">{opt.sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-[#FAF7F2] border border-[#EAE5DC] rounded-2xl p-3.5 text-xs text-[#5E5247] leading-relaxed">
            <strong className="text-[#17171A]">Payment-Gated Kitchen:</strong> Order enters the
            live kitchen queue &amp; dispatches WhatsApp receipt right after confirmation (~
            <strong className="text-[#17171A]">{checkoutData.estimatedMinutes} mins</strong>).
          </div>

          <button
            type="button"
            onClick={handleDemoPay}
            disabled={processing}
            className="w-full py-4 rounded-full bg-[#17171A] hover:bg-[#2A2A30] active:scale-[0.99] text-white font-display font-bold text-sm sm:text-base shadow-pill transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {processing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-[#F7DEC4]" />
                <span>Verifying &amp; Issuing Token…</span>
              </>
            ) : (
              <>
                <span>Confirm &amp; Pay ₹{Number(checkoutData.amount).toFixed(0)}</span>
                <ArrowRight className="w-4 h-4 text-[#F7DEC4]" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default PaymentModal;

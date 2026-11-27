import { useState, useEffect } from 'react';
import { ShieldCheck, Smartphone, CreditCard, X, Loader2, CheckCircle2 } from 'lucide-react';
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
        theme: { color: '#F97316' },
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
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-6 max-w-sm w-full text-center shadow-2xl">
          <Loader2 className="w-10 h-10 text-orange-500 animate-spin mx-auto mb-3" />
          <h3 className="font-display font-bold text-lg text-ink">Opening Razorpay Checkout…</h3>
          <p className="text-sm text-gray-500 mt-1">
            Order goes to the kitchen as soon as payment completes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in fade-in">
        {/* Top bar */}
        <div className="bg-[#141519] text-white px-6 py-5 flex items-center justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-400/20 px-2.5 py-0.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              Interactive Sandbox Pay
            </span>
            <h3 className="font-display font-bold text-xl mt-2">
              Pay ₹{Number(checkoutData.amount).toFixed(0)}
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {checkoutData.customer.name} · +{checkoutData.customer.whatsappNumber}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={processing}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-gray-300"
            aria-label="Close payment modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2.5">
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
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      active
                        ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-500/20'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className={`w-4 h-4 ${active ? 'text-orange-600' : 'text-gray-500'}`} />
                      {active && <CheckCircle2 className="w-4 h-4 text-orange-500" />}
                    </div>
                    <p className="font-semibold text-sm text-gray-900 mt-2">{opt.label}</p>
                    <p className="text-[11px] text-gray-500">{opt.sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-3.5 text-xs text-amber-900 leading-relaxed">
            <strong>Payment-Gated Kitchen:</strong> Your order is sent to the kitchen &amp; WhatsApp
            only after payment confirms. Estimated pickup:{' '}
            <strong>~{checkoutData.estimatedMinutes} mins</strong>.
          </div>

          <button
            type="button"
            onClick={handleDemoPay}
            disabled={processing}
            className="w-full py-4 rounded-2xl bg-orange-500 hover:bg-orange-600 active:scale-[0.99] text-white font-display font-bold text-base shadow-lg shadow-orange-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {processing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Verifying &amp; Generating Token…
              </>
            ) : (
              <>Confirm &amp; Pay ₹{Number(checkoutData.amount).toFixed(0)} via {selectedMethod}</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default PaymentModal;

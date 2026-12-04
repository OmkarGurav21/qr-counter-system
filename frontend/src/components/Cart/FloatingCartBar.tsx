import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useMenuStore } from '../../context/MenuStoreContext';

export function FloatingCartBar() {
  const { totalItems, totalAmount, eta, setCheckoutOpen } = useMenuStore();

  if (totalItems === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-30 max-w-2xl mx-auto animate-cart-rise">
      <button
        type="button"
        onClick={() => setCheckoutOpen(true)}
        className="w-full bg-[#2C1A11] hover:bg-[#3A2217] text-white rounded-full p-2.5 pl-3.5 shadow-pill flex items-center justify-between transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#EED7C5] text-[#2C1A11] flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div className="text-left">
            <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#EED7C5]">
              {totalItems} {totalItems === 1 ? 'Item' : 'Items'} · ~{eta.estimatedMinutes}m wait
            </p>
            <p className="font-mono font-bold text-base text-white font-tabular">
              ₹{totalAmount.toFixed(0)}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 bg-[#9E532E] text-white px-5 py-2.5 rounded-full font-sans font-bold text-xs sm:text-sm">
          Checkout
          <ArrowRight className="w-4 h-4" />
        </span>
      </button>
    </div>
  );
}

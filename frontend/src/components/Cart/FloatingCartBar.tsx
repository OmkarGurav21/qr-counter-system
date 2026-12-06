import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useMenuStore } from '../../context/MenuStoreContext';

export function FloatingCartBar() {
  const { totalItems, totalAmount, eta, setCheckoutOpen, activeDockTab } = useMenuStore();

  // Dock cleanly above the sticky bottom navbar when no dock panel is open
  if (totalItems === 0 || activeDockTab !== null) return null;

  return (
    <div className="fixed bottom-[78px] left-3 right-3 z-30 max-w-2xl mx-auto animate-cart-rise">
      <button
        type="button"
        onClick={() => setCheckoutOpen(true)}
        className="w-full bg-[#2C1A11] hover:bg-[#3A2217] text-white rounded-full p-2 pl-3 shadow-pill flex items-center justify-between transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[#EED7C5] text-[#2C1A11] flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div className="text-left leading-tight">
            <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#EED7C5]">
              {totalItems} {totalItems === 1 ? 'Item' : 'Items'} · ~{eta.estimatedMinutes}m wait
            </p>
            <p className="font-mono font-bold text-sm text-white font-tabular">
              ₹{totalAmount.toFixed(0)}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 bg-[#9E532E] text-white px-4 py-2 rounded-full font-sans font-bold text-xs sm:text-sm">
          Checkout
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </button>
    </div>
  );
}

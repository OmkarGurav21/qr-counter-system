import { motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';

interface ScrollIndicatorProps {
  onClick: () => void;
  reduceMotion: boolean;
}

export function ScrollIndicator({ onClick, reduceMotion }: ScrollIndicatorProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.35 }}
      className="group mx-auto flex flex-col items-center gap-1.5 py-2 px-4 rounded-full text-[#7D6657] hover:text-[#2C1A11] transition focus:outline-none"
      aria-label="Scroll to explore menu"
    >
      <span className="font-mono text-[10px] uppercase tracking-[0.22em] font-semibold">
        Scroll to explore
      </span>
      <motion.span
        animate={reduceMotion ? undefined : { y: [0, 5, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        className="w-7 h-7 rounded-full border border-[#DFCEBC] bg-white/80 flex items-center justify-center shadow-sm group-hover:border-[#9E532E] transition"
      >
        <ChevronDown className="w-3.5 h-3.5 text-[#9E532E]" />
      </motion.span>
    </motion.button>
  );
}

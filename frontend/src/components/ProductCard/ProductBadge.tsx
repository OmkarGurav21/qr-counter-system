import { Sparkles } from 'lucide-react';

interface ProductBadgeProps {
  label: string;
}

export function ProductBadge({ label }: ProductBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#2C1A11]/88 backdrop-blur px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#EED7C5] shadow-sm">
      <Sparkles className="w-2.5 h-2.5 text-[#EED7C5]" />
      {label}
    </span>
  );
}

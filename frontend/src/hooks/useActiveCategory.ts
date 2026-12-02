import { useEffect, useState, useRef } from 'react';

/**
 * Tracks whichever category section is currently dominant in the viewport
 * using IntersectionObserver, supporting any dynamic list of categories.
 */
export function useActiveCategory(categoryIds: string[], enabled = true) {
  const [activeId, setActiveId] = useState<string>(categoryIds[0] || '');
  const manualOverrideRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled || categoryIds.length === 0) return;

    if (!categoryIds.includes(activeId)) {
      setActiveId(categoryIds[0]);
    }

    const ratios = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < manualOverrideRef.current) return;

        for (const entry of entries) {
          ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }

        let bestId = '';
        let bestScore = -1;

        for (const id of categoryIds) {
          const el = document.getElementById(id);
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          const ratio = ratios.get(id) || 0;
          // Bias slightly toward sections whose top is near the upper-middle viewport
          const distFromFocus = Math.abs(rect.top - window.innerHeight * 0.28);
          const focusBonus = rect.top <= window.innerHeight * 0.65 && rect.bottom >= 80
            ? Math.max(0, 1 - distFromFocus / (window.innerHeight * 0.9))
            : 0;
          const score = ratio * 1.4 + focusBonus;
          if (score > bestScore && (ratio > 0 || focusBonus > 0)) {
            bestScore = score;
            bestId = id;
          }
        }

        if (bestId) {
          setActiveId(bestId);
        }
      },
      {
        rootMargin: '-12% 0px -38% 0px',
        threshold: [0, 0.12, 0.25, 0.45, 0.7],
      }
    );

    const targets = categoryIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    targets.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [categoryIds.join('|'), enabled]);

  const setActiveManually = (id: string) => {
    manualOverrideRef.current = Date.now() + 750;
    setActiveId(id);
  };

  return { activeId, setActiveManually };
}

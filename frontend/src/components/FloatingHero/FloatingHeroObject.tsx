import React, { Suspense, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { heroObjectVariants } from '../../animations/motionVariants';

const LazyCoffeeCupScene = React.lazy(() => import('./CoffeeCupScene'));

class WebGLBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function StaticCoffeeFallback({ reduceMotion }: { reduceMotion: boolean }) {
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {/* Grounded contact shadow */}
      <div
        className="absolute bottom-3 w-44 sm:w-52 h-8 rounded-full bg-[#2C1A11]/20 blur-xl"
        aria-hidden="true"
      />
      <motion.div
        animate={
          reduceMotion
            ? undefined
            : {
                y: [0, -8, 0],
                rotateZ: [-1.2, 1.2, -1.2],
              }
        }
        transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
        className="relative w-52 h-52 sm:w-64 sm:h-64 rounded-full p-2 bg-gradient-to-br from-white via-[#FAF3EC] to-[#E8D5C3] shadow-[0_28px_55px_-16px_rgba(44,26,17,0.38)] border border-white/80"
      >
        <div className="w-full h-full rounded-full overflow-hidden bg-[#EFE2D5] relative">
          <img
            src="/images/hero-latte.jpg"
            alt="Signature ceramic latte cup"
            className="w-full h-full object-cover scale-105"
          />
          <div
            className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-white/30 pointer-events-none"
            aria-hidden="true"
          />
        </div>
      </motion.div>
    </div>
  );
}

interface FloatingHeroObjectProps {
  reduceMotion: boolean;
}

export function FloatingHeroObject({ reduceMotion }: FloatingHeroObjectProps) {
  const [canUseWebGL, setCanUseWebGL] = useState(false);
  const [pointerTilt, setPointerTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setCanUseWebGL(detectWebGLSupport());
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduceMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setPointerTilt({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    });
  };

  const resetTilt = () => setPointerTilt({ x: 0, y: 0 });
  const fallback = <StaticCoffeeFallback reduceMotion={reduceMotion} />;

  return (
    <motion.div
      variants={heroObjectVariants}
      initial={reduceMotion ? 'visible' : 'hidden'}
      animate="visible"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      className="relative w-full h-[250px] sm:h-[310px] flex items-center justify-center select-none touch-pan-y"
    >
      {/* Warm ceramic glow halo */}
      <div
        className="pointer-events-none absolute w-56 h-56 sm:w-72 sm:h-72 rounded-full bg-gradient-to-b from-[#EED7C5]/75 to-transparent blur-2xl"
        aria-hidden="true"
      />

      {canUseWebGL ? (
        <WebGLBoundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <div className="w-full h-full max-w-[360px] mx-auto">
              <LazyCoffeeCupScene pointerTilt={pointerTilt} reduceMotion={reduceMotion} />
            </div>
          </Suspense>
        </WebGLBoundary>
      ) : (
        fallback
      )}
    </motion.div>
  );
}

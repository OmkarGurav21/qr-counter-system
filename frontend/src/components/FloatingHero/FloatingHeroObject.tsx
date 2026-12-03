import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CounterSealStamp, FloatingBean3D } from '../CafeArtwork';

gsap.registerPlugin(ScrollTrigger);

interface FloatingHeroObjectProps {
  cafeName?: string;
  reduceMotion: boolean;
}

/**
 * Scroll-driven rotating CounterSealStamp logo with CSS 3D perspective,
 * floating beans, and bidirectional GSAP ScrollTrigger parallax/scale.
 */
export function FloatingHeroObject({ reduceMotion }: FloatingHeroObjectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const logoLayerRef = useRef<HTMLDivElement>(null);
  const beansBackRef = useRef<HTMLDivElement>(null);
  const beansFrontRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduceMotion || !containerRef.current) return;

    const ctx = gsap.context(() => {
      if (logoLayerRef.current) {
        gsap.fromTo(
          logoLayerRef.current,
          { y: 0, rotateX: 3, rotateY: -3, scale: 1, opacity: 1 },
          {
            y: -30,
            rotateX: 12,
            rotateY: 8,
            scale: 0.86,
            opacity: 0.25,
            ease: 'none',
            scrollTrigger: {
              trigger: containerRef.current,
              start: 'top 10%',
              end: 'bottom top',
              scrub: 0.5,
            },
          }
        );
      }

      if (beansBackRef.current) {
        gsap.fromTo(
          beansBackRef.current,
          { y: 0 },
          {
            y: -18,
            ease: 'none',
            scrollTrigger: {
              trigger: containerRef.current,
              start: 'top 10%',
              end: 'bottom top',
              scrub: 0.5,
            },
          }
        );
      }

      if (beansFrontRef.current) {
        gsap.fromTo(
          beansFrontRef.current,
          { y: 0 },
          {
            y: -44,
            ease: 'none',
            scrollTrigger: {
              trigger: containerRef.current,
              start: 'top 10%',
              end: 'bottom top',
              scrub: 0.5,
            },
          }
        );
      }

      if (shadowRef.current) {
        gsap.fromTo(
          shadowRef.current,
          { scale: 1, opacity: 0.22 },
          {
            scale: 0.78,
            opacity: 0.08,
            ease: 'none',
            scrollTrigger: {
              trigger: containerRef.current,
              start: 'top 10%',
              end: 'bottom top',
              scrub: 0.5,
            },
          }
        );
      }
    }, containerRef);

    return () => ctx.revert();
  }, [reduceMotion]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[200px] sm:h-[236px] flex items-center justify-center select-none pointer-events-none perspective-stage"
    >
      {/* Warm Caramel Ambient Halo */}
      <div
        className="absolute w-48 h-48 sm:w-56 sm:h-56 rounded-full bg-gradient-to-b from-[#EED7C5]/85 via-[#F4E3D4]/45 to-transparent blur-2xl"
        aria-hidden="true"
      />

      {/* Back Depth Layer: Blurred Roasted Beans */}
      <div ref={beansBackRef} className="absolute inset-0 max-w-[300px] mx-auto">
        <div className="absolute left-6 top-5">
          <FloatingBean3D className="w-5 h-7 bean-drift-a" rotation={-28} blur />
        </div>
        <div className="absolute right-7 bottom-7">
          <FloatingBean3D className="w-5 h-7 bean-drift-c" rotation={34} blur />
        </div>
      </div>

      {/* Grounded Contact Shadow */}
      <div
        ref={shadowRef}
        className="absolute bottom-2 w-40 sm:w-48 h-7 rounded-full bg-[#2C1A11]/20 blur-xl"
        aria-hidden="true"
      />

      {/* Rotating Counter Seal Logo */}
      <div ref={logoLayerRef} className="preserve-3d will-change-transform">
        <motion.div
          animate={reduceMotion ? undefined : { y: [0, -7, 0] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
          className="rounded-full bg-white/75 backdrop-blur-sm p-1.5 shadow-[0_24px_46px_-16px_rgba(44,26,17,0.34)] border border-[#E8D8C8]"
        >
          <CounterSealStamp
            className="w-44 h-44 sm:w-52 sm:h-52"
            iconClassName="w-11 h-11 sm:w-12 sm:h-12"
          />
        </motion.div>
      </div>

      {/* Foreground Depth Layer: Crisp Roasted Beans */}
      <div ref={beansFrontRef} className="absolute inset-0 max-w-[300px] mx-auto">
        <div className="absolute right-4 top-6">
          <FloatingBean3D className="w-6 h-8 bean-drift-b" rotation={22} />
        </div>
        <div className="absolute left-7 bottom-6">
          <FloatingBean3D className="w-5 h-7 bean-drift-a" rotation={-18} />
        </div>
      </div>
    </div>
  );
}

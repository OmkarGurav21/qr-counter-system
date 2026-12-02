import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FloatingBean3D } from '../CafeArtwork';
import { heroObjectVariants } from '../../animations/motionVariants';

gsap.registerPlugin(ScrollTrigger);

interface FloatingHeroObjectProps {
  cafeName: string;
  reduceMotion: boolean;
}

/**
 * Pure CSS 3D perspective + GSAP ScrollTrigger Café Logo emblem.
 * Automatic entrance and scroll-linked parallax/tilt with zero WebGL or drag interaction.
 */
export function FloatingHeroObject({ cafeName, reduceMotion }: FloatingHeroObjectProps) {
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
          { y: 0, rotateX: 4, rotateY: -4, scale: 1 },
          {
            y: -22,
            rotateX: 10,
            rotateY: 6,
            scale: 0.94,
            ease: 'none',
            scrollTrigger: {
              trigger: containerRef.current,
              start: 'top top',
              end: 'bottom top',
              scrub: 0.6,
            },
          }
        );
      }

      if (beansBackRef.current) {
        gsap.to(beansBackRef.current, {
          y: -12,
          ease: 'none',
          scrollTrigger: {
            trigger: containerRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }

      if (beansFrontRef.current) {
        gsap.to(beansFrontRef.current, {
          y: -34,
          ease: 'none',
          scrollTrigger: {
            trigger: containerRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }

      if (shadowRef.current) {
        gsap.to(shadowRef.current, {
          scale: 0.84,
          opacity: 0.14,
          ease: 'none',
          scrollTrigger: {
            trigger: containerRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }
    }, containerRef);

    return () => ctx.revert();
  }, [reduceMotion]);

  const brandWord = (cafeName || 'Garix').split(' ')[0].toUpperCase();

  return (
    <motion.div
      ref={containerRef}
      variants={heroObjectVariants}
      initial={reduceMotion ? 'visible' : 'hidden'}
      animate="visible"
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
        className="absolute bottom-2 w-40 sm:w-48 h-7 rounded-full bg-[#2C1A11]/22 blur-xl"
        aria-hidden="true"
      />

      {/* Midground 3D-Perspective Sculpted Café Logo Crest */}
      <div ref={logoLayerRef} className="preserve-3d will-change-transform">
        <motion.div
          animate={
            reduceMotion
              ? undefined
              : {
                  y: [0, -7, 0],
                  rotateZ: [-1, 1, -1],
                }
          }
          transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
          className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-full p-2 bg-gradient-to-br from-[#6B422B] via-[#4A2814] to-[#22140D] shadow-[0_26px_50px_-16px_rgba(44,26,17,0.48)] border-2 border-[#EED7C5]/80 flex items-center justify-center"
        >
          {/* Inner Cream & Caramel Seal */}
          <div className="w-full h-full rounded-full bg-gradient-to-b from-[#FAF3EC] to-[#EFE2D5] border border-[#C4794A]/45 flex flex-col items-center justify-center relative overflow-hidden shadow-inner px-4 text-center">
            {/* Specular Sheen */}
            <div
              className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/15 to-white/45 pointer-events-none"
              aria-hidden="true"
            />
            {/* Inner Architectural Ring */}
            <div
              className="absolute inset-2 rounded-full border border-dashed border-[#9E532E]/35 pointer-events-none"
              aria-hidden="true"
            />

            {/* Bespoke Coffee & Crest Monogram */}
            <svg
              viewBox="0 0 64 56"
              className="w-12 h-10 sm:w-14 sm:h-12 text-[#2C1A11] relative z-10"
              fill="none"
              aria-hidden="true"
            >
              {/* Subtle Steam Curves */}
              <path
                d="M23 12 C21 8, 25 5, 23 2"
                stroke="#9E532E"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M32 10 C30 6, 34 3, 32 0.5"
                stroke="#9E532E"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M41 12 C39 8, 43 5, 41 2"
                stroke="#9E532E"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Cup Silhouette */}
              <path
                d="M14 19 H46 V30 C46 39.5 39 45.5 30 45.5 C21 45.5 14 39.5 14 30 V19 Z"
                fill="#2C1A11"
              />
              {/* Handle */}
              <path
                d="M46 22 H49.5 C53 22 55 24.5 55 28 C55 31.5 53 34 49.5 34 H45.5"
                stroke="#2C1A11"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {/* Roasted Bean Emblem inside Cup */}
              <ellipse cx="30" cy="31.5" rx="4.2" ry="6" fill="#EED7C5" transform="rotate(-18 30 31.5)" />
              <path
                d="M28.5 26.5 C31 29.5 29 33.5 31.5 36.5"
                stroke="#2C1A11"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              {/* Saucer */}
              <path
                d="M10 48.5 H50"
                stroke="#9E532E"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>

            <span className="mt-1.5 font-display font-bold text-lg sm:text-xl tracking-[0.12em] text-[#2C1A11] leading-none relative z-10">
              {brandWord}
            </span>
            <span className="mt-1 font-mono text-[8px] sm:text-[9px] uppercase tracking-[0.22em] text-[#9E532E] font-bold relative z-10">
              Brew &amp; Bite
            </span>
          </div>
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
    </motion.div>
  );
}

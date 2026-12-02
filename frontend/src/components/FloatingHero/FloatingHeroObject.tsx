import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FloatingBean3D } from '../CafeArtwork';
import { heroObjectVariants } from '../../animations/motionVariants';

gsap.registerPlugin(ScrollTrigger);

interface FloatingHeroObjectProps {
  reduceMotion: boolean;
}

/**
 * Pure 2D photography + CSS 3D perspective + GSAP ScrollTrigger depth illusion.
 * Automatic entrance and scroll-linked parallax/tilt with zero WebGL or drag interaction.
 */
export function FloatingHeroObject({ reduceMotion }: FloatingHeroObjectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cupLayerRef = useRef<HTMLDivElement>(null);
  const beansBackRef = useRef<HTMLDivElement>(null);
  const beansFrontRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduceMotion || !containerRef.current) return;

    const ctx = gsap.context(() => {
      // Foreground ceramic cup layer: subtle 3D tilt & lift on scroll
      if (cupLayerRef.current) {
        gsap.fromTo(
          cupLayerRef.current,
          { y: 0, rotateX: 4, rotateY: -4, scale: 1 },
          {
            y: -26,
            rotateX: 11,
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

      // Background beans move slower for layered depth
      if (beansBackRef.current) {
        gsap.to(beansBackRef.current, {
          y: -14,
          ease: 'none',
          scrollTrigger: {
            trigger: containerRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }

      // Foreground beans move faster for parallax separation
      if (beansFrontRef.current) {
        gsap.to(beansFrontRef.current, {
          y: -42,
          ease: 'none',
          scrollTrigger: {
            trigger: containerRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.6,
          },
        });
      }

      // Contact shadow softens & compresses as the cup lifts on scroll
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

  return (
    <motion.div
      ref={containerRef}
      variants={heroObjectVariants}
      initial={reduceMotion ? 'visible' : 'hidden'}
      animate="visible"
      className="relative w-full h-[246px] sm:h-[296px] flex items-center justify-center select-none pointer-events-none perspective-stage"
    >
      {/* Warm Ceramic Ambient Glow */}
      <div
        className="absolute w-56 h-56 sm:w-68 sm:h-68 rounded-full bg-gradient-to-b from-[#EED7C5]/85 via-[#F4E3D4]/45 to-transparent blur-2xl"
        aria-hidden="true"
      />

      {/* Back Depth Layer: Blurred Roasted Beans */}
      <div ref={beansBackRef} className="absolute inset-0 max-w-[320px] mx-auto">
        <div className="absolute left-6 top-7">
          <FloatingBean3D className="w-6 h-8 bean-drift-a" rotation={-28} blur />
        </div>
        <div className="absolute right-8 bottom-10">
          <FloatingBean3D className="w-5 h-7 bean-drift-c" rotation={34} blur />
        </div>
      </div>

      {/* Grounded Contact Shadow */}
      <div
        ref={shadowRef}
        className="absolute bottom-3 w-44 sm:w-52 h-8 rounded-full bg-[#2C1A11]/25 blur-xl"
        aria-hidden="true"
      />

      {/* Midground 3D-Perspective Ceramic Latte Photo Layer */}
      <div ref={cupLayerRef} className="preserve-3d will-change-transform">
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
          className="relative w-52 h-52 sm:w-64 sm:h-64 rounded-full p-2.5 bg-gradient-to-br from-white via-[#FAF3EC] to-[#E2CEBA] shadow-[0_28px_54px_-16px_rgba(44,26,17,0.42)] border border-white/90"
        >
          <div className="w-full h-full rounded-full overflow-hidden bg-[#EFE2D5] relative shadow-inner">
            <img
              src="/images/hero-latte.jpg"
              alt="Freshly poured specialty latte"
              className="w-full h-full object-cover scale-105"
              loading="eager"
              decoding="async"
            />
            {/* Specular highlight & soft rim depth */}
            <div
              className="absolute inset-0 bg-gradient-to-tr from-[#2C1A11]/12 via-transparent to-white/30"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 rounded-full ring-1 ring-inset ring-white/40"
              aria-hidden="true"
            />
          </div>
        </motion.div>
      </div>

      {/* Foreground Depth Layer: Crisp Roasted Beans */}
      <div ref={beansFrontRef} className="absolute inset-0 max-w-[320px] mx-auto">
        <div className="absolute right-5 top-8">
          <FloatingBean3D className="w-7 h-9 bean-drift-b" rotation={22} />
        </div>
        <div className="absolute left-8 bottom-8">
          <FloatingBean3D className="w-6 h-8 bean-drift-a" rotation={-18} />
        </div>
      </div>
    </motion.div>
  );
}

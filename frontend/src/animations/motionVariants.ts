import type { Variants } from 'framer-motion';

export const CAFE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const heroHeadlineVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: CAFE_EASE },
  },
};

export const heroSubtitleVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, delay: 0.14, ease: CAFE_EASE },
  },
};

export const heroObjectVariants: Variants = {
  hidden: { opacity: 0, scale: 0.78, y: 18 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.72, delay: 0.08, ease: CAFE_EASE },
  },
};

export const categoryContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.05,
    },
  },
};

export const categoryTextVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: CAFE_EASE },
  },
};

export function getCategoryCardVariant(index: number): Variants {
  const mode = index % 3;
  if (mode === 0) {
    // Enter from right with gentle 3D angle
    return {
      hidden: { opacity: 0, x: 42, scale: 0.92, rotate: 3 },
      visible: {
        opacity: 1,
        x: 0,
        scale: 1,
        rotate: 0,
        transition: { duration: 0.65, ease: CAFE_EASE },
      },
    };
  }
  if (mode === 1) {
    // Enter from left with gentle tilt
    return {
      hidden: { opacity: 0, x: -42, scale: 0.92, rotate: -3 },
      visible: {
        opacity: 1,
        x: 0,
        scale: 1,
        rotate: 0,
        transition: { duration: 0.65, ease: CAFE_EASE },
      },
    };
  }
  // Enter from depth
  return {
    hidden: { opacity: 0, y: 32, scale: 0.88 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: 0.65, ease: CAFE_EASE },
    },
  };
}

export const productCardVariants: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.42, ease: CAFE_EASE },
  },
};

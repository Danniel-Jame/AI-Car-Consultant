/**
 * Motion presets — Framer Motion variants & transitions
 *
 * Centralizes all animation curves & entrance patterns so the
 * whole app breathes with one rhythm. Mercedes-level restraint
 * with Tesla-level snap.
 */

import type { Variants, Transition } from 'framer-motion';

/* ============================================================
   EASINGS — mirror CSS tokens, exported as cubic-bezier tuples
   ============================================================ */
export const EASE = {
  out: [0.16, 1, 0.3, 1] as [number, number, number, number],
  inOut: [0.65, 0, 0.35, 1] as [number, number, number, number],
  spring: [0.34, 1.56, 0.64, 1] as [number, number, number, number],
  precision: [0.22, 1, 0.36, 1] as [number, number, number, number],
};

export const DUR = {
  instant: 0.1,
  fast: 0.18,
  base: 0.24,
  slow: 0.38,
  slower: 0.6,
  glide: 0.9,
};

/* ============================================================
   TRANSITIONS — reusable spring/tween configs
   ============================================================ */
export const tween = (duration = DUR.base, ease: keyof typeof EASE = 'precision'): Transition => ({
  duration,
  ease: EASE[ease],
});

export const spring: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 28,
  mass: 0.9,
};

export const springGentle: Transition = {
  type: 'spring',
  stiffness: 180,
  damping: 22,
  mass: 1,
};

export const springSnap: Transition = {
  type: 'spring',
  stiffness: 480,
  damping: 32,
  mass: 0.6,
};

/* ============================================================
   VARIANTS — entrance / exit / interaction patterns
   ============================================================ */

/** Fade + subtle Y — for hero copy, page heads */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: DUR.slower, ease: EASE.precision },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: DUR.fast, ease: EASE.precision },
  },
};

/** Fade only — for low-emphasis copy */
export const fadeOnly: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DUR.slow, ease: EASE.out } },
};

/** Scale + fade — for cards, buttons, interactive surfaces */
export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: {
    opacity: 1,
    scale: 1,
    transition: { duration: DUR.base, ease: EASE.precision },
  },
};

/** Stagger container — children animate in sequence */
export const staggerParent = (
  staggerChildren = 0.06,
  delayChildren = 0.05,
): Variants => ({
  hidden: { opacity: 1 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren,
      delayChildren,
    },
  },
});

/** Slide from side — drawers, sidebars */
export const slideRight: Variants = {
  hidden: { x: '100%' },
  show: {
    x: 0,
    transition: { type: 'spring', stiffness: 260, damping: 30 },
  },
  exit: {
    x: '100%',
    transition: { duration: DUR.base, ease: EASE.precision },
  },
};

/** Slide from side — drawers left */
export const slideLeft: Variants = {
  hidden: { x: '-100%' },
  show: { x: 0, transition: { type: 'spring', stiffness: 260, damping: 30 } },
  exit: { x: '-100%', transition: { duration: DUR.base, ease: EASE.precision } },
};

/** Modal scale + fade with backdrop */
export const modalBackdrop: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DUR.base } },
  exit: { opacity: 0, transition: { duration: DUR.fast } },
};

export const modalPanel: Variants = {
  hidden: { opacity: 0, scale: 0.94, y: 24 },
  show: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 360, damping: 30 },
  },
  exit: {
    opacity: 0,
    scale: 0.96,
    y: 12,
    transition: { duration: DUR.base, ease: EASE.precision },
  },
};

/** Hover/tap presets for interactive elements */
export const hoverLift = {
  whileHover: { y: -2, transition: { duration: DUR.fast, ease: EASE.precision } },
  whileTap: { scale: 0.985, transition: { duration: 0.08 } },
};

export const hoverGlow = {
  whileHover: {
    boxShadow: '0 12px 40px rgba(20, 108, 255, 0.45)',
    transition: { duration: DUR.fast },
  },
};

export const tap = {
  whileTap: { scale: 0.96, transition: { duration: 0.08 } },
};

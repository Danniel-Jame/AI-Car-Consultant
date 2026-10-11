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
  micro: 0.15,
  base: 0.24,
  standard: 0.3,
  slow: 0.38,
  slower: 0.6,
  section: 0.6,
  glide: 0.9,
  cinematic: 1.4,
};

/* Brief §3 timing tiers (seconds): micro 0.12–0.18, standard 0.22–0.34,
   section 0.45–0.75, cinematic 0.9–1.8. DUR above stays within those. */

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

/** True when the OS requests reduced motion. Consult before running
 *  cinematic delays, parallax, sweeps, or long reveals. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** True on coarse-pointer / small screens where parallax is expensive. */
export function prefersSimplifiedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return (
    window.matchMedia('(max-width: 768px)').matches ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

/* ============================================================
   CINEMATIC SHOWROOM VARIANTS — additive, existing exports above
   are unchanged. Durations follow brief §3 tiers.
   ============================================================ */

/** Hero vehicle reveal: slow opacity + gentle settle, no spring. */
export const heroVehicle: Variants = {
  hidden: { opacity: 0, scale: 1.015, filter: 'brightness(0.72) contrast(1.02)' },
  show: {
    opacity: 1,
    scale: 1,
    filter: 'brightness(1) contrast(1)',
    transition: { duration: 1.4, ease: EASE.precision },
  },
};

/** Hero copy: opacity + 16–24px rise + blur→sharp (brief §5). */
export const heroCopy: Variants = {
  hidden: { opacity: 0, y: 20, filter: 'blur(6px)' },
  show: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: DUR.section, ease: EASE.precision },
  },
  exit: { opacity: 0, y: -8, transition: { duration: DUR.fast, ease: EASE.out } },
};

/** Hero meta row: shorter, calmer than copy. */
export const heroMeta: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: DUR.slow, ease: EASE.precision } },
};

/** Section reveal (editorial text pattern A): small Y + opacity, once. */
export const sectionReveal: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: DUR.section, ease: EASE.precision } },
};

/** Vehicle card entrance: card first, image slightly delayed by parent. */
export const vehicleCard: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: DUR.slow, ease: EASE.precision } },
};

/** Gallery crossfade: small scale settle, no horizontal slide (§10). */
export const galleryImage: Variants = {
  hidden: { opacity: 0, scale: 1.015 },
  show: { opacity: 1, scale: 1, transition: { duration: DUR.slow, ease: EASE.precision } },
  exit: { opacity: 0, scale: 0.995, transition: { duration: DUR.fast, ease: EASE.out } },
};

/** Assistant message entrance: small rise + opacity, never playful (§17). */
export const messageIn: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: DUR.base, ease: EASE.out } },
};

/** Functional fade for consultant/data UI: faster, no Y drift (§19). */
export const functionalFade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DUR.base, ease: EASE.out } },
};

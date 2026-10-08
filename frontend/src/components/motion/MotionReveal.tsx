/**
 * Showroom motion primitives — thin wrappers over Framer Motion.
 * Keep animation close to feature boundaries; these cover the
 * repeated reveal patterns only (brief §§23, 27).
 *
 * - MotionReveal: editorial text (pattern A) / technical data (pattern C)
 * - VehicleReveal: vehicle imagery (pattern B, mask/opacity/scale)
 * - StaggerGroup: controlled 60–100ms stagger for cards/rows
 * - AnimatedNumber: brief TCO interpolation (250–450ms), reduced-motion safe
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { prefersReducedMotion, sectionReveal, vehicleCard } from '../../lib/motion';

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  amount?: number;
  as?: 'div' | 'section' | 'header' | 'span';
}

/** Viewport-once editorial reveal. No replay on scroll up/down. */
export function MotionReveal({ children, className, delay = 0, amount = 0.15 }: RevealProps) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      variants={sectionReveal}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount }}
      transition={{ delay }}
    >
      {children}
    </motion.div>
  );
}

/** Vehicle imagery reveal — slightly slower + scale settle. */
export function VehicleReveal({ children, className, delay = 0.08 }: RevealProps) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      variants={vehicleCard}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      transition={{ delay }}
    >
      {children}
    </motion.div>
  );
}

interface StaggerProps {
  children: ReactNode;
  className?: string;
  stagger?: number;
  delay?: number;
}

/** Controlled stagger for featured grids / compare rows / spec groups. */
export function StaggerGroup({ children, className, stagger = 0.08, delay = 0.05 }: StaggerProps) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.15 }}
      transition={{ staggerChildren: stagger, delayChildren: delay }}
      variants={{ hidden: {}, show: {} }}
    >
      {children}
    </motion.div>
  );
}

interface AnimatedNumberProps {
  value: number | null | undefined;
  format: (n: number) => string;
  duration?: number;
  className?: string;
}

/**
 * Brief numeric interpolation for trusted totals (TCO §15).
 * Unknown/null renders as-is by the caller — this never maps unknown→0.
 */
export function AnimatedNumber({ value, format, duration = 350, className }: AnimatedNumberProps) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState<number | null | undefined>(value);
  const fromRef = useRef<number | null | undefined>(value);

  useEffect(() => {
    if (value === null || value === undefined || reduce || prefersReducedMotion()) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }
    const from = typeof fromRef.current === 'number' ? fromRef.current : value;
    if (from === value) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (value - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduce]);

  if (display === null || display === undefined) return null;
  return (
    <span className={className}>
      {format(Math.round(display))}
    </span>
  );
}

/**
 * Card — atomic surface primitive
 * Variants: flat | elevated | glass | outlined | gradient
 * Padding:  none | sm | md | lg
 */

import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '../../lib/cn';
import './Card.css';

type Variant = 'flat' | 'elevated' | 'glass' | 'outlined' | 'gradient';
type Padding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends HTMLMotionProps<'div'> {
  variant?: Variant;
  padding?: Padding;
  interactive?: boolean;
  accentColor?: string;
  children?: ReactNode;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  (
    {
      variant = 'flat',
      padding = 'md',
      interactive,
      accentColor,
      className,
      children,
      style,
      ...rest
    },
    ref,
  ) => {
    return (
      <motion.div
        ref={ref}
        className={cn(
          'vf-card',
          `vf-card--${variant}`,
          `vf-card--p-${padding}`,
          interactive && 'vf-card--interactive',
          className,
        )}
        style={
          accentColor
            ? ({ ...style, '--vf-card-accent': accentColor } as React.CSSProperties)
            : style
        }
        {...rest}
      >
        {accentColor && <span className="vf-card__accent" aria-hidden />}
        <div className="vf-card__inner">{children}</div>
      </motion.div>
    );
  },
);

Card.displayName = 'Card';

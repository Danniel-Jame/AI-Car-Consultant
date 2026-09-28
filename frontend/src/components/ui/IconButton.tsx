/**
 * IconButton — circular icon-only button
 * Variants: ghost | solid | outline
 * Sizes:    sm | md | lg
 */

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '../../lib/cn';
import { tap, DUR, EASE } from '../../lib/motion';
import './IconButton.css';

type Variant = 'ghost' | 'solid' | 'outline';
type Size = 'sm' | 'md' | 'lg';

export interface IconButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: Size;
  label: string; // a11y
  children: ReactNode;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ variant = 'ghost', size = 'md', label, className, children, ...rest }, ref) => {
    return (
      <motion.button
        ref={ref}
        aria-label={label}
        title={label}
        className={cn(
          'vf-icon-btn',
          `vf-icon-btn--${variant}`,
          `vf-icon-btn--${size}`,
          className,
        )}
        whileHover={{ scale: 1.05, transition: { duration: DUR.fast, ease: EASE.precision } }}
        whileTap={tap.whileTap}
        {...rest}
      >
        {children}
      </motion.button>
    );
  },
);

IconButton.displayName = 'IconButton';

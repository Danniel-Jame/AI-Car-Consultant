/**
 * Button — atomic primitive
 * Variants: primary | secondary | ghost | danger | ai
 * Sizes:    sm | md | lg
 */

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '../../lib/cn';
import { tap, DUR, EASE } from '../../lib/motion';
import './Button.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ai';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps
  extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  loading?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      fullWidth,
      loading,
      leadingIcon,
      trailingIcon,
      className,
      children,
      disabled,
      ...rest
    },
    ref,
  ) => {
    return (
      <motion.button
        ref={ref}
        className={cn(
          'vf-btn',
          `vf-btn--${variant}`,
          `vf-btn--${size}`,
          fullWidth && 'vf-btn--block',
          loading && 'vf-btn--loading',
          className,
        )}
        whileHover={
          disabled || loading
            ? undefined
            : { y: -1.5, transition: { duration: DUR.fast, ease: EASE.precision } }
        }
        whileTap={disabled || loading ? undefined : tap.whileTap}
        disabled={disabled || loading}
        {...rest}
      >
        {loading && <span className="vf-btn__spinner" aria-hidden />}
        {!loading && leadingIcon && (
          <span className="vf-btn__icon vf-btn__icon--leading">{leadingIcon}</span>
        )}
        <span className="vf-btn__label">{children}</span>
        {!loading && trailingIcon && (
          <span className="vf-btn__icon vf-btn__icon--trailing">{trailingIcon}</span>
        )}
      </motion.button>
    );
  },
);

Button.displayName = 'Button';

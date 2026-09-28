/**
 * Pill — small status indicator / tag
 * Variants: blue | green | amber | red | neutral | purple
 * Optional icon (left)
 */

import { type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import './Pill.css';

type Variant = 'blue' | 'green' | 'amber' | 'red' | 'neutral' | 'purple';

export interface PillProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
  icon?: ReactNode;
  children: ReactNode;
}

export const Pill = ({
  variant = 'blue',
  size = 'md',
  icon,
  className,
  children,
  ...rest
}: PillProps) => {
  return (
    <span
      className={cn('vf-pill', `vf-pill--${variant}`, `vf-pill--${size}`, className)}
      {...rest}
    >
      {icon && <span className="vf-pill__icon">{icon}</span>}
      <span className="vf-pill__label">{children}</span>
    </span>
  );
};

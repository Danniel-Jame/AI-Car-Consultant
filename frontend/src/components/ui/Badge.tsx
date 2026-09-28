/**
 * Badge — numeric / dot indicator (e.g., notification count, filter count)
 * Variants: solid | dot
 */

import { type HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import './Badge.css';

type Variant = 'solid' | 'dot';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: Variant;
  tone?: 'blue' | 'red' | 'green';
  children?: number | string;
}

export const Badge = ({
  variant = 'solid',
  tone = 'red',
  className,
  children,
  ...rest
}: BadgeProps) => {
  if (variant === 'dot') {
    return <span className={cn('vf-badge vf-badge--dot', `vf-badge--${tone}`, className)} {...rest} />;
  }
  return (
    <span className={cn('vf-badge vf-badge--solid', `vf-badge--${tone}`, className)} {...rest}>
      {children}
    </span>
  );
};

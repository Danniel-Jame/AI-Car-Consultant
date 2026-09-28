/**
 * PageHead — standard header for all pages
 * Optional: eyebrow, title, subtitle, actions
 */

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import './PageHead.css';

export interface PageHeadProps {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  align?: 'left' | 'center';
  className?: string;
}

export const PageHead = ({
  eyebrow,
  title,
  subtitle,
  actions,
  align = 'left',
  className,
}: PageHeadProps) => {
  return (
    <motion.header
      className={cn('vf-phead', `vf-phead--${align}`, className)}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="vf-phead__copy">
        {eyebrow && <span className="vf-phead__eyebrow">{eyebrow}</span>}
        <h1 className="vf-phead__title">{title}</h1>
        {subtitle && <div className="vf-phead__sub">{subtitle}</div>}
      </div>
      {actions && <div className="vf-phead__actions">{actions}</div>}
    </motion.header>
  );
};

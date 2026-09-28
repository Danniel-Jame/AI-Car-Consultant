/**
 * EmptyState — used by catalog/consultant when no data
 */

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/cn';
import { fadeUp } from '../../lib/motion';
import './EmptyState.css';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export const EmptyState = ({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) => {
  return (
    <motion.div
      className={cn('vf-empty', className)}
      variants={fadeUp}
      initial="hidden"
      animate="show"
    >
      {icon && <div className="vf-empty__icon">{icon}</div>}
      <h3 className="vf-empty__title">{title}</h3>
      {description && <p className="vf-empty__desc">{description}</p>}
      {action && <div className="vf-empty__action">{action}</div>}
    </motion.div>
  );
};

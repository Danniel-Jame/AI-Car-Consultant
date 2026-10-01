/**
 * Drawer — side panel for AI copilot, filters, etc.
 * Slides in from `side` ('right' | 'left')
 */

import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '../../lib/cn';
import { modalBackdrop, slideLeft, slideRight } from '../../lib/motion';
import { IconButton } from './IconButton';
import './Drawer.css';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  side?: 'right' | 'left';
  width?: number;
  title?: ReactNode;
  subtitle?: ReactNode;
  closeOnEsc?: boolean;
  children?: ReactNode;
  className?: string;
}

export const Drawer = ({
  isOpen,
  onClose,
  side = 'right',
  width = 480,
  title,
  subtitle,
  closeOnEsc = true,
  children,
  className,
}: DrawerProps) => {
  const { t } = useTranslation();
  useEffect(() => {
    if (!isOpen || !closeOnEsc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, onClose, closeOnEsc]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="vf-drawer__backdrop"
          variants={modalBackdrop}
          initial="hidden"
          animate="show"
          exit="exit"
          onClick={onClose}
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            className={cn('vf-drawer', `vf-drawer--${side}`, className)}
            style={{ width }}
            variants={side === 'right' ? slideRight : slideLeft}
            initial="hidden"
            animate="show"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
          >
            {(title || subtitle) && (
              <header className="vf-drawer__header">
                <div className="vf-drawer__heading">
                  {title && <h2 className="vf-drawer__title">{title}</h2>}
                  {subtitle && <p className="vf-drawer__subtitle">{subtitle}</p>}
                </div>
                <IconButton variant="ghost" size="md" label={t('common.close')} onClick={onClose}>
                  <svg viewBox="0 0 16 16" fill="none">
                    <path
                      d="M12 4L4 12M4 4L12 12"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </IconButton>
              </header>
            )}
            <div className="vf-drawer__body">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

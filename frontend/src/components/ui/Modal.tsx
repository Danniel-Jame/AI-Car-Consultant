/**
 * Modal — accessible dialog with backdrop + panel
 * - Body scroll lock when open
 * - Esc to close (optional)
 * - Click backdrop to close (optional)
 * - Staggered entrance for header/body/footer
 */

import { useCallback, useEffect, useRef, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '../../lib/cn';
import { modalBackdrop, modalPanel } from '../../lib/motion';
import { IconButton } from './IconButton';
import './Modal.css';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  closeOnBackdrop?: boolean;
  closeOnEsc?: boolean;
  showCloseButton?: boolean;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export const Modal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  size = 'md',
  closeOnBackdrop = true,
  closeOnEsc = true,
  showCloseButton = true,
  footer,
  children,
  className,
}: ModalProps) => {
  const { t } = useTranslation();
  const handleEsc = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEsc) onClose();
    },
    [onClose, closeOnEsc],
  );

  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<Element | null>(null);

  // Focus trap + restore: focus first control on open, cycle Tab inside,
  // return focus to the opener on close.
  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement;
    const panel = panelRef.current;
    const focusables = () =>
      panel
        ? [...panel.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          )].filter((el) => el.offsetParent !== null)
        : [];
    const timer = setTimeout(() => focusables()[0]?.focus(), 60);
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onTab);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onTab);
      (openerRef.current as HTMLElement | null)?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    document.addEventListener('keydown', handleEsc);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, handleEsc]);

  const stopProp = (e: ReactMouseEvent) => e.stopPropagation();

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="vf-modal__backdrop"
          variants={modalBackdrop}
          initial="hidden"
          animate="show"
          exit="exit"
          onClick={closeOnBackdrop ? onClose : undefined}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            ref={panelRef}
            className={cn('vf-modal', `vf-modal--${size}`, className)}
            variants={modalPanel}
            initial="hidden"
            animate="show"
            exit="exit"
            onClick={stopProp}
          >
            {(title || showCloseButton) && (
              <header className="vf-modal__header">
                <div className="vf-modal__heading">
                  {title && <h2 className="vf-modal__title">{title}</h2>}
                  {subtitle && <p className="vf-modal__subtitle">{subtitle}</p>}
                </div>
                {showCloseButton && (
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
                )}
              </header>
            )}
            <div className="vf-modal__body">{children}</div>
            {footer && <footer className="vf-modal__footer">{footer}</footer>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

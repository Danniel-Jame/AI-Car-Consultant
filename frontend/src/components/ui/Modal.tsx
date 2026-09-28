/**
 * Modal — accessible dialog with backdrop + panel
 * - Body scroll lock when open
 * - Esc to close (optional)
 * - Click backdrop to close (optional)
 * - Staggered entrance for header/body/footer
 */

import {
  useCallback,
  useEffect,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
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
  const handleEsc = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEsc) onClose();
    },
    [onClose, closeOnEsc],
  );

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

  const stopProp = (e: ReactKeyboardEvent) => e.stopPropagation();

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
                  <IconButton variant="ghost" size="md" label="Đóng" onClick={onClose}>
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

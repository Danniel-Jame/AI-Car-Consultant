/**
 * Accordion — animated disclosure row. Native button (keyboard free),
 * height/opacity motion, arrow rotates 180deg.
 */
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import './Accordion.css';

interface Props {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export function Accordion({ title, defaultOpen = false, children }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = `acc-${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
  return (
    <div className="v-acc">
      <button
        type="button"
        className="v-acc__trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{title}</span>
        <span className={`v-acc__arrow${open ? ' is-open' : ''}`} aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            className="v-acc__panel"
            initial={{ height: 0, opacity: 0, y: -10 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: -10 }}
            transition={{ stiffness: 300, damping: 30, type: 'spring' }}
          >
            <div className="v-acc__body">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

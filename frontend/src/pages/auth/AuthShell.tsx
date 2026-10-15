/**
 * Shared frame for every sign-in surface: the photograph fills the page and
 * the form floats over it in a smoked-glass card, centred on the right.
 * `tone="dark"` is the smoked-glass variant; `size="wide"` gives multi-column
 * forms room to fit one screen.
 *
 * Several forms (`panes`, e.g. sign-in ⇄ registration) are stacked in one grid
 * cell: the card is always as tall as the tallest form, so switching only
 * cross-fades the content — the card, the photo and the page never move.
 */
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BrandLogo } from '../../components/layout/BrandLogo';
import './Auth.css';

export interface AuthPane {
  key: string;
  formTitle: string;
  formLede?: string;
  footer?: ReactNode;
  content: ReactNode;
}

interface Props {
  image: string;
  imageAlt: string;
  /** CSS object-position of the photo, to keep the car clear of the card. */
  photoPosition?: string;
  eyebrow: string;
  title: ReactNode;
  lede?: string;
  tone?: 'light' | 'dark';
  size?: 'regular' | 'wide';
  /** Pages without the site header (staff portal) show the logo in the photo instead (not a link). */
  brand?: boolean;
  /** Forms sharing the card; the one matching `activeKey` is shown. */
  panes: AuthPane[];
  activeKey?: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;
const swap = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.34, delay: 0.06, ease: EASE } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.14, ease: 'easeOut' } },
} as const;

export function AuthShell({ image, imageAlt, photoPosition, eyebrow, title, lede, tone = 'light', size = 'regular', brand = false, panes, activeKey }: Props) {
  const active = activeKey ?? panes[0]?.key;
  return (
    <div className={`auth auth--${tone} auth--${size}${brand ? ' auth--standalone' : ''}`}>
      <img src={image} alt="" className="auth__photo" loading="eager" decoding="async" fetchPriority="high" style={photoPosition ? { objectPosition: photoPosition } : undefined} />
      <div className="auth__veil" aria-hidden="true" />
      <section className="auth__visual" aria-label={imageAlt}>
        {brand && (
          <span className="auth__brand" role="img" aria-label="VinFast V-Showroom">
            <BrandLogo size={34} />
          </span>
        )}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={active} className="auth__visual-copy" {...swap}>
            <span className="auth__eyebrow">{eyebrow}</span>
            <h1 className="auth__title">{title}</h1>
            {lede && <p className="auth__lede">{lede}</p>}
          </motion.div>
        </AnimatePresence>
      </section>
      {/* Slide only: an opacity < 1 ancestor would switch the card's backdrop blur off mid-animation. */}
      <motion.section
        className="auth__panel"
        initial={{ y: 18 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.45, ease: EASE }}
      >
        <div className="auth__card">
          <div className="auth__panes">
            {panes.map((pane) => {
              const shown = pane.key === active;
              return (
                <div key={pane.key} className={`auth__pane${shown ? ' is-active' : ''}`} aria-hidden={shown ? undefined : true} inert={!shown}>
                  <header className="auth__card-head">
                    <h2>{pane.formTitle}</h2>
                    {pane.formLede && <p>{pane.formLede}</p>}
                  </header>
                  {pane.content}
                  {pane.footer && <div className="auth__footer">{pane.footer}</div>}
                </div>
              );
            })}
          </div>
        </div>
      </motion.section>
    </div>
  );
}

/** Labelled input with inline error, matching the auth card style. */
export function AuthField({
  id, label, error, hint, trailing, valid, ...input
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string; hint?: string; trailing?: ReactNode; valid?: boolean }) {
  return (
    <div className={`auth-field${error ? ' has-error' : valid ? ' is-valid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="auth-field__control">
        <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined} {...input} />
        {trailing}
      </div>
      {error ? <em id={`${id}-err`} role="alert">{error}</em> : hint ? <small id={`${id}-hint`}>{hint}</small> : null}
    </div>
  );
}

export function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="auth-field__toggle" onClick={onToggle} aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={visible}>
      {visible ? (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.7 9.7 0 0 1 12 5c5 0 9 4.5 10 7-0.4 1-1.3 2.4-2.6 3.7M6.1 6.1C4.2 7.4 2.8 9.2 2 12c1 2.5 5 7 10 7 1.6 0 3.1-0.4 4.4-1.1" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
      )}
    </button>
  );
}

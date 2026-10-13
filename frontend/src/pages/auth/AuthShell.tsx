/**
 * Shared frame for every sign-in surface: a cinematic photo panel with the
 * brand promise on one side, the form card on the other. `tone="dark"` is
 * the internal staff portal.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BrandLogo } from '../../components/layout/BrandLogo';
import './Auth.css';

interface Props {
  image: string;
  imageAlt: string;
  eyebrow: string;
  title: ReactNode;
  lede: string;
  highlights?: Array<{ title: string; text: string }>;
  tone?: 'light' | 'dark';
  formTitle: string;
  formLede?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Pages without the site header (staff portal) show the logo in the photo instead. */
  brand?: boolean;
}

export function AuthShell({ image, imageAlt, eyebrow, title, lede, highlights = [], tone = 'light', formTitle, formLede, children, footer, brand = false }: Props) {
  return (
    <div className={`auth auth--${tone}`}>
      <section className="auth__visual" aria-label={imageAlt}>
        <img src={image} alt="" className="auth__photo" decoding="async" />
        <div className="auth__veil" aria-hidden="true" />
        <div className="auth__visual-copy">
          {brand ? (
            <Link to="/" className="auth__brand" aria-label="V Showroom — trang chủ">
              <BrandLogo size={34} />
            </Link>
          ) : <span aria-hidden="true" />}
          <div>
            <span className="auth__eyebrow">{eyebrow}</span>
            <h1 className="auth__title">{title}</h1>
            <p className="auth__lede">{lede}</p>
          </div>
          {highlights.length > 0 && (
            <ul className="auth__highlights">
              {highlights.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <motion.section
        className="auth__panel"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="auth__card">
          <header className="auth__card-head">
            <h2>{formTitle}</h2>
            {formLede && <p>{formLede}</p>}
          </header>
          {children}
        </div>
        {footer && <div className="auth__footer">{footer}</div>}
      </motion.section>
    </div>
  );
}

/** Labelled input with inline error, matching the auth card style. */
export function AuthField({
  id, label, error, hint, trailing, ...input
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string; hint?: string; trailing?: ReactNode }) {
  return (
    <div className={`auth-field${error ? ' has-error' : ''}`}>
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

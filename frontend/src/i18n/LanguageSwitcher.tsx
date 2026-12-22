/** Compact VI | EN switcher — persists to localStorage, syncs <html lang>. */
import { useTranslation } from 'react-i18next';
import { setLanguage } from './config';
import './LanguageSwitcher.css';

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation();
  const current = i18n.language?.startsWith('en') ? 'en' : 'vi';

  return (
    <div
      className={`langsw${compact ? ' is-compact' : ''}`}
      role="group"
      aria-label={t('nav.language')}
    >
      {(['vi', 'en'] as const).map((lng) => (
        <button
          key={lng}
          type="button"
          aria-pressed={current === lng}
          className={`langsw__btn${current === lng ? ' is-active' : ''}`}
          onClick={() => setLanguage(lng)}
        >
          {lng.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

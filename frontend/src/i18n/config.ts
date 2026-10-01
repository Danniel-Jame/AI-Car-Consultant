import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { vi } from './vi';
import { en } from './en';

const LANG_KEY = 'p088_lang';

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      vi: { translation: vi },
      en: { translation: en },
    },
    fallbackLng: 'vi',
    supportedLngs: ['vi', 'en'],
    detection: {
      // Vietnamese-first product: start in VI unless the user picked EN
      // before (persisted). Never follow the browser locale silently.
      order: ['localStorage'],
      lookupLocalStorage: LANG_KEY,
      caches: ['localStorage'],
    },
    interpolation: { escapeValue: false },
  });

// Keep <html lang> in sync for assistive tech.
if (typeof document !== 'undefined') {
  const sync = (lng: string) => document.documentElement.setAttribute('lang', lng);
  sync(i18n.language?.startsWith('en') ? 'en' : 'vi');
  i18n.on('languageChanged', (lng) => sync(lng));
}

export function setLanguage(lng: 'vi' | 'en'): void {
  void i18n.changeLanguage(lng);
  try {
    localStorage.setItem(LANG_KEY, lng);
  } catch {
    // ignore (private mode)
  }
}

export default i18n;

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import zhCN from './locales/zh-CN.json';
import enUS from './locales/en-US.json';

const resources = {
  'zh-CN': {
    translation: zhCN,
  },
  'en-US': {
    translation: enUS,
  },
};

// Read persisted language. Checks i18nextLng (used by language detector) first,
// then falls back to Zustand i18n-storage, then browser navigator.
function getPersistedLanguage(): string {
  // Check i18nextLng key used by the language detector (takes priority)
  // The detector stores it as a raw string, not JSON
  try {
    const raw = localStorage.getItem('i18nextLng');
    if (raw) return raw;
  } catch { /* ignore */ }
  // Fallback to Zustand store (stores: { state: { language: "en" }, version: 0 })
  try {
    const raw = localStorage.getItem('i18n-storage');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.state?.language) return parsed.state.language;
    }
  } catch { /* ignore */ }
  return 'en-US';
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    lng: getPersistedLanguage(), // use persisted language from Zustand store
    fallbackLng: 'zh-CN',
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['queryString', 'localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupQuerystring: 'lng',
      lookupLocalStorage: 'i18nLng', // sync with Zustand key
    },
  });

export default i18n;

// Expose i18n on window so E2E tests can switch language programmatically.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(window as any).__i18n = i18n;

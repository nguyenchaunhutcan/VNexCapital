import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import vi from './locales/vi.json';
import en from './locales/en.json';

export type Language = 'vi' | 'en';
export const LANGUAGE_STORAGE_KEY = 'vnxcapital_language';

function savedLanguage(): Language {
  try { return localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'en' ? 'en' : 'vi'; }
  catch { return 'vi'; }
}

void i18n.use(initReactI18next).init({
  resources: { vi: { translation: vi }, en: { translation: en } },
  lng: savedLanguage(), fallbackLng: 'vi', supportedLngs: ['vi', 'en'],
  keySeparator: false, nsSeparator: false,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

function syncLanguage(language: string) {
  document.documentElement.lang = language === 'en' ? 'en' : 'vi';
  try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch { /* Keep working without storage. */ }
}
i18n.on('languageChanged', syncLanguage);
if (typeof document !== 'undefined') syncLanguage(i18n.language);

export function getLanguage(): Language { return i18n.language === 'en' ? 'en' : 'vi'; }
export function getLocale(): string { return getLanguage() === 'en' ? 'en-US' : 'vi-VN'; }
export function setLanguage(language: Language): void { void i18n.changeLanguage(language); }

/** Translate known interface labels; unknown text and non-string React children pass through. */
export function translate<T>(value: T, values?: Record<string, unknown>): T {
  if (typeof value !== 'string' || !value.trim()) return value;
  const key = value.trim().replace(/\s+/g, ' ');
  const translated = i18n.t(key, { ...values, defaultValue: value.trim() });
  return (value.match(/^\s*/)?.[0] + translated + value.match(/\s*$/)?.[0]) as T;
}

/** Subscribe without remounting the surface or losing form state. */
export function useI18n() {
  useTranslation();
  return { t: translate, language: getLanguage(), locale: getLocale(), setLanguage };
}

export default i18n;

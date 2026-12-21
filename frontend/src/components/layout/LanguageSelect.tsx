import { Languages } from 'lucide-react';
import { useI18n, type Language } from '../../i18n';

export function LanguageSelect() {
  const { language, setLanguage } = useI18n();
  return (
    <label className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-text-secondary focus-within:ring-2 focus-within:ring-accent-emerald hover:bg-surface-container">
      <Languages size={16} aria-hidden="true" className="hidden sm:block" />
      <span className="sr-only">{language === 'vi' ? 'Ngôn ngữ / Language' : 'Language / Ngôn ngữ'}</span>
      <select value={language} onChange={event => setLanguage(event.target.value as Language)}
        className="h-9 max-w-24 cursor-pointer rounded-md bg-surface-container-lowest text-text-primary outline-none">
        <option value="vi" lang="vi">Tiếng Việt</option>
        <option value="en" lang="en">English</option>
      </select>
    </label>
  );
}

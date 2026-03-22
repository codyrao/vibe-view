import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import i18n from 'i18next';

export type Language = 'zh-CN' | 'en-US';

interface I18nState {
  language: Language;
  setLanguage: (lang: Language) => void;
}

export const useI18nStore = create<I18nState>()(
  persist(
    (set) => ({
      language: 'en-US',

      setLanguage: (language: Language) => {
        i18n.changeLanguage(language);
        set({ language });
      },
    }),
    {
      name: 'i18n-storage',
    }
  )
);

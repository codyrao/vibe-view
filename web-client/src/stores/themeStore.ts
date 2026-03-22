import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'auto';

interface ThemeState {
  mode: ThemeMode;
  primaryColor: string;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  setPrimaryColor: (color: string) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      mode: 'light',
      primaryColor: '#1677ff',

      setMode: (mode: ThemeMode) => {
        set({ mode });
        applyTheme(mode, get().primaryColor);
      },

      toggleMode: () => {
        const currentMode = get().mode;
        const newMode: ThemeMode = currentMode === 'light' ? 'dark' : 'light';
        set({ mode: newMode });
        applyTheme(newMode, get().primaryColor);
      },

      setPrimaryColor: (color: string) => {
        set({ primaryColor: color });
        applyTheme(get().mode, color);
      },
    }),
    {
      name: 'theme-storage',
    }
  )
);

function applyTheme(mode: ThemeMode, primaryColor: string): void {
  const effectiveMode = mode === 'auto'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : mode;

  document.documentElement.setAttribute('data-theme', effectiveMode);
  document.documentElement.style.setProperty('--primary-color', primaryColor);
}

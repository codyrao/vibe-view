import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User, LoginCredentials } from '@/types';
import { authApi } from '@/api/auth';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  hasHydrated: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => void;
  setUser: (user: User) => void;
  setHasHydrated: (state: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      hasHydrated: false,

      // NOTE: LoginPage.tsx handles the API call and calls this action with
      // credentials AFTER the API succeeds. This action does NOT re-call the API.
      // If called with no credentials (e.g., rehydration scenario), do nothing.
      login: async (credentials: LoginCredentials) => {
        if (!credentials) return;
        const response = await authApi.login({
          username: credentials.username,
          password: credentials.password,
        });
        const token = (response.data as any)?.token;
        const user = (response.data as any)?.user;
        if (token) {
          set({ user, token, isAuthenticated: true });
          localStorage.setItem(
            'auth-storage',
            JSON.stringify({
              state: { user, token, isAuthenticated: true },
              version: 0,
            })
          );
        }
      },

      logout: () => {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        });
        localStorage.removeItem('auth-storage');
      },

      setUser: (user: User) => {
        set((state) => {
          const newState = { user, isAuthenticated: true };
          localStorage.setItem(
            'auth-storage',
            JSON.stringify({
              state: { ...state, ...newState },
              version: 0,
            })
          );
          return newState;
        });
      },

      setHasHydrated: (state: boolean) => {
        set({ hasHydrated: state });
      },
    }),
    {
      name: 'auth-storage',
      onRehydrateStorage: () => (state) => {
        // Zustand persist rehydrates synchronously on the first render,
        // but we still emit an event to let consumers know hydration is done.
        state?.setHasHydrated(true);
      },
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

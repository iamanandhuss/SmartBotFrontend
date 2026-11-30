import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, AuthTokens } from '../types';
import { apiPost, apiPut } from '../services/api.client';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  quickLoginTelegram: (telegramId: string) => Promise<void>;
  loginWithTelegramCode: (telegramId: string, code: string) => Promise<void>;
  loginWithTelegramWidget: (widgetData: Record<string, any>) => Promise<void>;
  updateMySchedule: (data: {
    usualTimeIn: string;
    usualTimeOut: string;
    graceMinutes?: number;
    workdays?: string[];
  }) => Promise<User>;
  logout: () => void;
  setUser: (user: User) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,

      login: async (email: string, password: string) => {
        set({ isLoading: true });
        try {
          const result = await apiPost<{ user: User; tokens: AuthTokens }>('/auth/login', {
            email,
            password,
          });
          localStorage.setItem('accessToken', result.tokens.accessToken);
          localStorage.setItem('refreshToken', result.tokens.refreshToken);
          set({ user: result.user, isAuthenticated: true, isLoading: false });
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      quickLoginTelegram: async (telegramId: string) => {
        set({ isLoading: true });
        try {
          const result = await apiPost<{ user: User; tokens: AuthTokens }>('/auth/telegram/quick', {
            telegramId,
          });
          localStorage.setItem('accessToken', result.tokens.accessToken);
          localStorage.setItem('refreshToken', result.tokens.refreshToken);
          set({ user: result.user, isAuthenticated: true, isLoading: false });
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      loginWithTelegramCode: async (telegramId: string, code: string) => {
        set({ isLoading: true });
        try {
          const result = await apiPost<{ user: User; tokens: AuthTokens }>('/auth/telegram/verify-code', {
            telegramId,
            code,
          });
          localStorage.setItem('accessToken', result.tokens.accessToken);
          localStorage.setItem('refreshToken', result.tokens.refreshToken);
          set({ user: result.user, isAuthenticated: true, isLoading: false });
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      loginWithTelegramWidget: async (widgetData: Record<string, any>) => {
        set({ isLoading: true });
        try {
          const result = await apiPost<{ user: User; tokens: AuthTokens }>('/auth/telegram/widget', widgetData);
          localStorage.setItem('accessToken', result.tokens.accessToken);
          localStorage.setItem('refreshToken', result.tokens.refreshToken);
          set({ user: result.user, isAuthenticated: true, isLoading: false });
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      updateMySchedule: async (data: {
        usualTimeIn: string;
        usualTimeOut: string;
        graceMinutes?: number;
        workdays?: string[];
      }) => {
        const updated = await apiPut<User>('/auth/my-schedule', data);
        set((state) => ({
          user: state.user ? { ...state.user, ...updated } : updated,
        }));
        return updated;
      },

      logout: () => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        set({ user: null, isAuthenticated: false });
      },

      setUser: (user: User) => set({ user }),
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
    }
  )
);

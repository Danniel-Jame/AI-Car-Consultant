/**
 * Auth store — single active session, role derived from backend /auth/me.
 * Guest flow is explicit ("continue as guest"), never silent.
 */
import { create } from 'zustand';
import { fetchMe, login, registerCustomer } from '../api/authApi';
import { ApiError, getStoredToken, setStoredToken } from '../lib/api';
import type { AuthUser } from '../types/api';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  loginCustomer: (username: string, password: string) => Promise<AuthUser>;
  registerAsCustomer: (username: string, password: string) => Promise<AuthUser>;
  continueAsGuest: () => Promise<AuthUser>;
  logout: () => void;
  refresh: () => Promise<void>;
}

async function establish(token: string): Promise<AuthUser> {
  setStoredToken(token);
  const me = await fetchMe();
  useAuthStore.setState({ token, user: me, status: 'ready', error: null });
  return me;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: getStoredToken(),
  user: null,
  status: getStoredToken() ? 'loading' : 'idle',
  error: null,

  loginCustomer: async (username, password) => {
    set({ status: 'loading', error: null });
    try {
      const res = await login(username.trim(), password);
      return await establish(res.access_token);
    } catch (err) {
      const message = err instanceof ApiError ? err.detail : 'Đăng nhập thất bại.';
      set({ status: 'error', error: message });
      throw err;
    }
  },

  registerAsCustomer: async (username, password) => {
    set({ status: 'loading', error: null });
    try {
      await registerCustomer(username.trim(), password);
      const res = await login(username.trim(), password);
      return await establish(res.access_token);
    } catch (err) {
      const message = err instanceof ApiError ? err.detail : 'Đăng ký thất bại.';
      set({ status: 'error', error: message });
      throw err;
    }
  },

  continueAsGuest: async () => {
    set({ status: 'loading', error: null });
    try {
      const username = `guest_${Math.random().toString(36).slice(2, 10)}`;
      const password = `guest_${Math.random().toString(36).slice(2, 14)}`;
      await registerCustomer(username, password);
      const res = await login(username, password);
      return await establish(res.access_token);
    } catch (err) {
      const message = err instanceof ApiError ? err.detail : 'Không thể tạo phiên khách.';
      set({ status: 'error', error: message });
      throw err;
    }
  },

  logout: () => {
    setStoredToken(null);
    set({ token: null, user: null, status: 'idle', error: null });
  },

  refresh: async () => {
    const token = getStoredToken();
    if (!token) {
      set({ token: null, user: null, status: 'idle' });
      return;
    }
    try {
      const me = await fetchMe();
      set({ token, user: me, status: 'ready', error: null });
    } catch {
      setStoredToken(null);
      set({ token: null, user: null, status: 'idle' });
    }
  },
}));

/** Validate any persisted token against the backend on app start. */
export function initAuth(): void {
  if (getStoredToken()) void useAuthStore.getState().refresh();
}

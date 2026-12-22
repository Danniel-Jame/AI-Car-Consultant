/**
 * Auth store — single active session, role derived from backend /auth/me.
 * Guest flow is explicit ("continue as guest"), never silent.
 *
 * Explicit states: loading | authenticated | anonymous | expired.
 * `expired` is never conflated with `anonymous`: expiry keeps the previous
 * owner's unsent draft and shows a recovery CTA; anonymous is a clean guest.
 */
import { create } from 'zustand';
import { fetchMe, login, registerCustomer, updateMe } from '../api/authApi';
import { claimGuestSession } from '../api/chatApi';
import { getProfile } from '../api/profileApi';
import { toAppProfilePatch } from '../components/ai/useCopilot';
import { ApiError, TOKEN_STORAGE_KEY, getStoredToken, registerUnauthorizedHandler, setStoredToken } from '../lib/api';
import type { AuthUser, RegisterPayload } from '../types/api';
import { useAppStore } from './useAppStore';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'expired';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  status: AuthStatus;
  error: string | null;
  loginCustomer: (username: string, password: string, remember?: boolean) => Promise<AuthUser>;
  /** Staff portal: one sign-in for consultants and admins; the account's role decides the features. */
  loginStaff: (username: string, password: string, remember?: boolean) => Promise<AuthUser>;
  /** Creates the account only; the user then signs in on the login page. */
  registerAsCustomer: (payload: RegisterPayload) => Promise<AuthUser>;
  updateProfile: (patch: Partial<Pick<AuthUser, 'full_name' | 'phone' | 'email' | 'city'>>) => Promise<AuthUser>;
  logout: () => void;
  refresh: () => Promise<void>;
  /** 401/token-expired: drop credentials + isolate chat, keep expired flag. */
  handleUnauthorized: () => void;
  resetAuthState: () => void;
}

async function establish(token: string, remember = true): Promise<AuthUser> {
  const previousToken = getStoredToken();
  setStoredToken(token, remember);
  let me: AuthUser;
  try {
    me = await fetchMe();
  } catch (err) {
    // Roll back: a failed /auth/me must not leave the new token behind.
    if (previousToken) setStoredToken(previousToken);
    else setStoredToken(null);
    throw err;
  }
  // A logout while /auth/me was in flight wins: never re-attach this user.
  if (getStoredToken() !== token) throw new ApiError(401, 'Phiên đăng nhập đã kết thúc.');
  // Keep the pre-login guest conversation: attach it to the account that
  // just signed in (only when that account has no history of its own).
  useAppStore.getState().adoptGuestOnLogin(me.id);
  useAppStore.getState().switchOwner(me.id);
  // Server-side guest claim: attach the persisted guest session idempotently.
  try {
    await claimGuestSession().catch(() => null);
  } catch {
    // claim is best-effort; local history already migrated
  }
  if (getStoredToken() !== token) throw new ApiError(401, 'Phiên đăng nhập đã kết thúc.');
  useAuthStore.setState({ token, user: me, status: 'authenticated', error: null });
  // Synchronize persisted profile from backend database
  if (me.role === 'customer') {
    getProfile().then((prof) => {
      if (prof) {
        useAppStore.getState().updateProfile(toAppProfilePatch(prof as unknown as Record<string, unknown>));
      }
    }).catch(() => null);
  }
  return me;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: getStoredToken(),
  user: null,
  status: getStoredToken() ? 'loading' : 'anonymous',
  error: null,

  loginCustomer: async (username, password, remember = true) => {
    set({ status: 'loading', error: null });
    try {
      // portal=customer: the backend refuses consultant and admin accounts here.
      const res = await login(username.trim(), password, 'customer');
      return await establish(res.access_token, remember);
    } catch (err) {
      const message = err instanceof ApiError ? err.detail : 'Đăng nhập thất bại.';
      set({ status: 'anonymous', error: message });
      throw err;
    }
  },

  loginStaff: async (username, password, remember = true) => {
    set({ status: 'loading', error: null });
    try {
      // portal=staff: the backend refuses customer accounts here.
      const res = await login(username.trim(), password, 'staff');
      const me = await establish(res.access_token, remember);
      if (me.role !== 'consultant' && me.role !== 'admin') {
        // Defence in depth: never keep a customer token in the staff portal.
        useAuthStore.getState().logout();
        const message = 'Tài khoản khách hàng không đăng nhập tại Cổng nhân viên.';
        set({ status: 'anonymous', error: message });
        throw new ApiError(403, message);
      }
      return me;
    } catch (err) {
      if (useAuthStore.getState().status === 'loading') {
        const message = err instanceof ApiError ? err.detail : 'Đăng nhập thất bại.';
        set({ status: 'anonymous', error: message });
      }
      throw err;
    }
  },

  registerAsCustomer: async (payload) => {
    try {
      return await registerCustomer({ ...payload, username: payload.username.trim() });
    } catch (err) {
      const message = err instanceof ApiError ? err.detail : 'Đăng ký thất bại.';
      set({ error: message });
      throw err;
    }
  },

  updateProfile: async (patch) => {
    const me = await updateMe(patch);
    set({ user: me });
    return me;
  },

  logout: () => {
    setStoredToken(null);
    // Atomically isolate: drop user-scoped chat/profile/shortlist state
    // before switching back to the guest slot. Backend history is untouched.
    useAppStore.getState().resetUserScopedState();
    useAppStore.getState().switchOwner('guest');
    set({ token: null, user: null, status: 'anonymous', error: null });
  },

  handleUnauthorized: () => {
    const current = useAuthStore.getState();
    if (current.status === 'expired' || current.status === 'anonymous') return;
    // Preserve the expired owner's unsent draft in their slot before
    // isolating to guest: same-user re-login restores it.
    try {
      const draft = sessionStorage.getItem('p088_chat_draft') ?? localStorage.getItem('p088_chat_draft');
      if (draft && current.user) {
        localStorage.setItem(`p088_chat_draft:${current.user.id}`, draft);
      }
    } catch {
      // ignore (private mode)
    }
    setStoredToken(null);
    useAppStore.getState().resetChatState();
    useAppStore.getState().switchOwner('guest');
    set({
      token: null,
      user: null,
      status: 'expired',
      error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
    });
  },

  resetAuthState: () => {
    setStoredToken(null);
    set({ token: null, user: null, status: 'anonymous', error: null });
  },

  refresh: async () => {
    const token = getStoredToken();
    if (!token) {
      useAppStore.getState().switchOwner('guest');
      set({ token: null, user: null, status: 'anonymous' });
      return;
    }
    try {
      const me = await fetchMe();
      // Logged out (or switched account) while restoring: drop this result.
      if (getStoredToken() !== token) return;
      useAppStore.getState().adoptGuestOnLogin(me.id);
      useAppStore.getState().switchOwner(me.id);
      // Restore this owner's preserved draft (never another user's).
      try {
        const draft = localStorage.getItem(`p088_chat_draft:${me.id}`);
        if (draft) {
          sessionStorage.setItem('p088_chat_draft', draft);
          localStorage.removeItem(`p088_chat_draft:${me.id}`);
        }
      } catch {
        // ignore
      }
      set({ token, user: me, status: 'authenticated', error: null });
      if (me.role === 'customer') {
        getProfile().then((prof) => {
          if (prof) {
            useAppStore.getState().updateProfile(toAppProfilePatch(prof as unknown as Record<string, unknown>));
          }
        }).catch(() => null);
      }
    } catch (err) {
      // A newer login/logout already replaced this token; leave it alone.
      if (getStoredToken() !== token) return;
      const status = err instanceof ApiError ? err.status : null;
      setStoredToken(null);
      useAppStore.getState().resetChatState();
      useAppStore.getState().switchOwner('guest');
      if (status === 401) {
        set({
          token: null,
          user: null,
          status: 'expired',
          error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
        });
      } else {
        set({ token: null, user: null, status: 'anonymous' });
      }
    }
  },
}));

/** Validate any persisted token against the backend on app start. */
export function initAuth(): void {
  registerUnauthorizedHandler(() => useAuthStore.getState().handleUnauthorized());
  if (getStoredToken()) void useAuthStore.getState().refresh();
  // Another tab signed out or switched account: follow it instead of keeping a stale user.
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      if (event.key !== TOKEN_STORAGE_KEY && event.key !== null) return;
      const state = useAuthStore.getState();
      const token = getStoredToken();
      if (!token && state.user) state.logout();
      else if (token && token !== state.token) {
        useAuthStore.setState({ token, status: 'loading' });
        void state.refresh();
      }
    });
  }
}

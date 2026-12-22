/** Auth endpoints (public register/login, role-bearing token). */
import { request } from '../lib/api';
import type { AuthUser, RegisterPayload, TokenResponse } from '../types/api';

export type LoginPortal = 'customer' | 'staff';
export type StaffRole = 'consultant' | 'admin';

export function registerCustomer(payload: RegisterPayload): Promise<AuthUser> {
  return request<AuthUser>('/auth/register/customer', {
    method: 'POST',
    auth: false,
    body: payload,
  });
}

/** The backend refuses a role that signs in through another role's portal. */
export function login(username: string, password: string, portal: LoginPortal, role?: StaffRole): Promise<TokenResponse> {
  return request<TokenResponse>('/auth/token', {
    method: 'POST',
    auth: false,
    form: { username, password },
    query: { portal, role },
  });
}

/** Role always comes from the backend — never spoofed locally. */
export function fetchMe(): Promise<AuthUser> {
  return request<AuthUser>('/auth/me');
}

export function updateMe(patch: Partial<Pick<AuthUser, 'full_name' | 'phone' | 'email' | 'city'>>): Promise<AuthUser> {
  return request<AuthUser>('/auth/me', { method: 'PATCH', body: patch });
}

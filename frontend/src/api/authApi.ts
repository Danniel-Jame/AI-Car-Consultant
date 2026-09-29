/** Auth endpoints (public register/login, role-bearing token). */
import { request } from '../lib/api';
import type { AuthUser, TokenResponse } from '../types/api';

export function registerCustomer(username: string, password: string): Promise<AuthUser> {
  return request<AuthUser>('/auth/register/customer', {
    method: 'POST',
    auth: false,
    body: { username, password },
  });
}

export function login(username: string, password: string): Promise<TokenResponse> {
  return request<TokenResponse>('/auth/token', {
    method: 'POST',
    auth: false,
    form: { username, password },
  });
}

/** Role always comes from the backend — never spoofed locally. */
export function fetchMe(): Promise<AuthUser> {
  return request<AuthUser>('/auth/me');
}

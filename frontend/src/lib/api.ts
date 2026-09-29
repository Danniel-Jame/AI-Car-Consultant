/**
 * Shared API infrastructure — the ONLY place that talks HTTP.
 * Pages/components must use the api/* modules, never hand-written fetch.
 *
 * - Base URL: VITE_API_URL or same-origin '/api/v1' (dev Vite proxy and
 *   prod nginx both forward /api to the backend).
 * - Bearer token from localStorage (owned by the auth store).
 * - 401/403 are surfaced as ApiError, never swallowed: callers and route
 *   guards decide (logout, deny, retry).
 */

export const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

const TOKEN_KEY = 'p088_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore (private mode)
  }
}

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(`API ${status}: ${detail}`);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Send Authorization header (default true). */
  auth?: boolean;
  /** Abort timeout in ms (default 45000). */
  timeoutMs?: number;
  /** form-urlencoded body (for OAuth2 password login). */
  form?: Record<string, string>;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const params = new URLSearchParams();
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    query,
    auth = true,
    timeoutMs = 45000,
    form,
  } = opts;

  const headers: Record<string, string> = {};
  if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  else if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = getStoredToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${buildUrl(path, query)}`, {
      method,
      headers,
      body: form ? new URLSearchParams(form).toString() : body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(0, 'Request timed out — please retry.');
    }
    throw new ApiError(0, 'Backend unreachable — is the API server running?');
  }
  clearTimeout(timer);

  if (res.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const detail =
      (data as { detail?: unknown } | null)?.detail !== undefined
        ? String((data as { detail?: unknown }).detail)
        : res.statusText;
    throw new ApiError(res.status, detail);
  }
  return data as T;
}

/** Human message for common statuses (components may refine). */
export function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return err.detail;
    if (err.status === 401) return 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.';
    if (err.status === 403) return 'Tài khoản của bạn không có quyền thực hiện thao tác này.';
    if (err.status === 404) return 'Không tìm thấy dữ liệu yêu cầu.';
    return err.detail || `Lỗi ${err.status}`;
  }
  return 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}

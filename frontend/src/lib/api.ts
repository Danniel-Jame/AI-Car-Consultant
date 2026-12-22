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
import i18n from '../i18n/config';

export const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';
const TOKEN_KEY = 'p088_token';

export const TOKEN_STORAGE_KEY = TOKEN_KEY;

/** "Remember me" keeps the token in localStorage (survives restarts);
 * otherwise it lives in sessionStorage and ends with the browser session. */
export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null, remember?: boolean): void {
  try {
    if (!token) {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      return;
    }
    // Keep the current storage when the caller does not choose (token refresh, rollback).
    const persist = remember ?? sessionStorage.getItem(TOKEN_KEY) === null;
    if (persist) {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.setItem(TOKEN_KEY, token);
    }
  } catch {
    // ignore (private mode)
  }
}

export class ApiError extends Error {
  status: number;
  detail: string;
  code?: string;

  constructor(status: number, detail: string) {
    super(`API ${status}: ${detail}`);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    // Machine-readable backend codes travel in `detail` for quota/gating
    // (e.g. GUEST_CHAT_LIMIT_REACHED); surface them structurally.
    if (detail === 'GUEST_CHAT_LIMIT_REACHED') this.code = detail;
  }
}

/** Central 401 fan-out: only fires when the request actually carried a token.
 * Public 401s (no token sent) must not create false expiry state. Never
 * retries automatically; callers stop protected requests on expiry. */
type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/** Human message for common statuses (components may refine). */
export function apiErrorMessage(err: unknown): string {
  // i18n instance (not the react bindings) so the lib layer stays UI-free.
  // Falls back to Vietnamese when i18n is unavailable (tests, SSR).
  const en = (() => {
    try {
      return String(i18n.language ?? '').toLowerCase().startsWith('en');
    } catch {
      return false;
    }
  })();
  let t = (key: string): string => {
    const fbVi: Record<string, string> = {
      'err.sessionExpired': 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.',
      'err.forbidden': 'Tài khoản của bạn không có quyền thực hiện thao tác này.',
      'err.notFound': 'Không tìm thấy dữ liệu yêu cầu.',
      'err.generic': 'Đã có lỗi xảy ra. Vui lòng thử lại.',
    };
    const fbEn: Record<string, string> = {
      'err.sessionExpired': 'Session expired. Please sign in again.',
      'err.forbidden': 'Your account cannot perform this action.',
      'err.notFound': 'Requested data not found.',
      'err.generic': 'Something went wrong. Please retry.',
    };
    const fb = en ? fbEn : fbVi;
    return fb[key] ?? key;
  };
  try {
    t = (key: string) => i18n.t(key);
  } catch {
    // keep fallback
  }
  if (err instanceof ApiError) {
    if (err.status === 0) return err.detail;
    if (err.status === 401) return t('err.sessionExpired');
    if (err.status === 403) return t('err.forbidden');
    if (err.status === 404) return t('err.notFound');
    return err.detail || (en ? `Error ${err.status}` : `Lỗi ${err.status}`);
  }
  return t('err.generic');
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | string[] | undefined | null>;
  /** Send Authorization header (default true). */
  auth?: boolean;
  /** Abort timeout in ms (default 45000). */
  timeoutMs?: number;
  /** Caller-owned abort signal (AI cancellation). Combined with the timeout. */
  signal?: AbortSignal;
  /** form-urlencoded body (for OAuth2 password login). */
  form?: Record<string, string>;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const params = new URLSearchParams();
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') {
        if (Array.isArray(v)) {
          for (const item of v) {
            if (item !== '') params.append(k, String(item));
          }
        } else {
          params.append(k, String(v));
        }
      }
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
    signal: callerSignal,
  } = opts;

  const headers: Record<string, string> = {};
  if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  else if (body !== undefined) headers['Content-Type'] = 'application/json';
  const sentToken = auth ? getStoredToken() : null;
  if (sentToken) headers['Authorization'] = `Bearer ${sentToken}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener('abort', () => controller.abort(), { once: true });
  }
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
      const aborted = new ApiError(0, 'Request timed out — please retry.');
      if (callerSignal?.aborted) aborted.code = 'ABORTED';
      throw aborted;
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
    const raw = (data as { detail?: unknown } | null)?.detail;
    // FastAPI validation errors arrive as a list of { msg }: show the messages.
    const detail = Array.isArray(raw)
      ? raw.map((item) => String((item as { msg?: unknown })?.msg ?? item).replace(/^Value error,\s*/i, '')).join(' ')
      : raw !== undefined
        ? String(raw)
        : res.statusText;
    const error = new ApiError(res.status, detail);
    // 401 with a token attached means the token expired: notify once via the
    // registered auth callback. 403 (wrong role) is never expiry.
    if (res.status === 401 && sentToken && unauthorizedHandler) {
      try {
        unauthorizedHandler();
      } catch {
        // handler must never break the request chain
      }
    }
    throw error;
  }
  return data as T;
}

/**
 * Server-sent events over fetch, so the bearer token travels in a header
 * (never in the URL as EventSource would need). Resolves when the stream
 * ends; rejects with ApiError on a non-2xx answer (401 also fires the
 * expiry handler). The caller owns reconnects and aborts via `signal`.
 */
export async function streamEvents(
  path: string,
  onEvent: (type: string, data: unknown) => void,
  signal: AbortSignal,
): Promise<void> {
  const sentToken = getStoredToken();
  const headers: Record<string, string> = { Accept: 'text/event-stream' };
  if (sentToken) headers['Authorization'] = `Bearer ${sentToken}`;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { headers, signal, cache: 'no-store' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    throw new ApiError(0, 'Backend unreachable — is the API server running?');
  }
  if (!res.ok || !res.body) {
    if (res.status === 401 && sentToken && unauthorizedHandler) {
      try {
        unauthorizedHandler();
      } catch {
        // handler must never break the caller
      }
    }
    throw new ApiError(res.status, res.statusText || 'Stream unavailable');
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += value.replace(/\r\n/g, '\n');
      let cut: number;
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        let type = 'message';
        const data: string[] = [];
        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) type = line.slice(6).trim();
          else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
        }
        if (data.length === 0) continue; // keep-alive comment
        try {
          onEvent(type, JSON.parse(data.join('\n')));
        } catch {
          // malformed frame: skip it, the next reload resyncs
        }
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
    throw err;
  } finally {
    reader.releaseLock();
  }
}

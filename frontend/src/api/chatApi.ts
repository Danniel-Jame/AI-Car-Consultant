/**
 * Chat API — POST /chat (guest with client quota, or customer JWT).
 * No silent mock fallback: backend errors propagate so the UI shows a
 * controlled error state. (Mock chat exists only in explicit demo mode —
 * see VITE_DEMO_MOCK_CHAT=1 — and is labeled as such.)
 */
import { request } from '../lib/api';
import { track } from '../lib/monitoring';
import type { ChatResponse, CustomerProfile } from '../types/api';

export interface ChatOptions {
  sessionId?: string;
  currentProfile?: CustomerProfile;
  uiContext?: Record<string, unknown>;
  history?: Array<{ role: string; content: string }>;
  guestClientId?: string;
}

const DEMO_MOCK = import.meta.env.VITE_DEMO_MOCK_CHAT === '1';
export const GUEST_AI_MESSAGE_LIMIT = 5;
const GUEST_ID_KEY = 'p088_guest_client_id';

export function getGuestClientId(): string {
  try {
    let id = localStorage.getItem(GUEST_ID_KEY);
    if (!id) {
      id = `guest-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
      localStorage.setItem(GUEST_ID_KEY, id);
    }
    return id;
  } catch {
    return `guest-${Math.random().toString(36).slice(2)}`;
  }
}

function demoMockReply(message: string): ChatResponse {
  return {
    response: `[Bản demo ngoại tuyến] Bạn vừa nhắn: “${message}”. Kết nối backend để trò chuyện với AI thật.`,
    session_id: 'demo-session',
    needs_clarification: false,
  };
}

export function sendChatMessage(message: string, options: ChatOptions = {}): Promise<ChatResponse> {
  if (DEMO_MOCK) return Promise.resolve(demoMockReply(message));
  const body: Record<string, unknown> = { message };
  if (options.sessionId) body.session_id = options.sessionId;
  if (options.currentProfile) body.current_profile = options.currentProfile;
  if (options.uiContext) body.ui_context = options.uiContext;
  if (options.history?.length) body.history = options.history;
  if (options.guestClientId) body.guest_client_id = options.guestClientId;
  return request<ChatResponse>('/chat', { method: 'POST', body, timeoutMs: 90000 })
    .then((r) => { track('chat_message_sent'); return r; });
}

export function claimGuestSession(): Promise<{ session_id: string } | null> {
  if (DEMO_MOCK) return Promise.resolve(null);
  let guestId: string | null = null;
  let sessionId: string | null = null;
  try {
    guestId = localStorage.getItem(GUEST_ID_KEY);
    sessionId = localStorage.getItem('vinfast_session:guest');
    if (sessionId) sessionId = JSON.parse(sessionId);
  } catch {
    return Promise.resolve(null);
  }
  if (!guestId || !sessionId) return Promise.resolve(null);
  return request<{ session_id: string }>('/chat/claim', {
    method: 'POST',
    body: { guest_client_id: guestId, session_id: sessionId },
  }).catch(() => null);
}

export function fetchGuestQuota(guestClientId: string): Promise<{ limit: number; used: number; remaining: number; session_id: string | null }> {
  return request('/chat/guest-quota', { method: 'GET', query: { guest_client_id: guestClientId }, auth: false });
}

export interface BackendSessionItem {
  session_id: string;
  title: string;
  created_at?: string;
  updated_at?: string;
  message_count?: number;
}

export function fetchBackendSessions(): Promise<BackendSessionItem[]> {
  if (DEMO_MOCK) return Promise.resolve([]);
  return request<BackendSessionItem[]>('/sessions', { method: 'GET' }).catch(() => []);
}

export function deleteBackendSession(sessionId: string): Promise<boolean> {
  if (DEMO_MOCK) return Promise.resolve(true);
  return request<{ deleted: boolean }>(`/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' })
    .then((r) => r.deleted)
    .catch(() => false);
}

export type { ChatResponse };

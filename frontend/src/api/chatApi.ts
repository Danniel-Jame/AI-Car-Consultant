/**
 * Chat API — thin wrapper over POST /chat (customer JWT required).
 * No silent mock fallback: backend errors propagate so the UI shows a
 * controlled error state. (Mock chat exists only in explicit demo mode —
 * see VITE_DEMO_MOCK_CHAT=1 — and is labeled as such.)
 */
import { request } from '../lib/api';
import type { ChatResponse, CustomerProfile } from '../types/api';

export interface ChatOptions {
  sessionId?: string;
  currentProfile?: CustomerProfile;
  uiContext?: Record<string, unknown>;
  history?: Array<{ role: string; content: string }>;
}

const DEMO_MOCK = import.meta.env.VITE_DEMO_MOCK_CHAT === '1';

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
  return request<ChatResponse>('/chat', { method: 'POST', body, timeoutMs: 90000 });
}

export type { ChatResponse };

/**
 * Feedback API Client
 * Posts thumbs up/down ratings for assistant messages.
 * Falls back to no-op if backend is unavailable so the UI never blocks.
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export type FeedbackRating = 'up' | 'down';

export interface FeedbackPayload {
  session_id: string;
  message_id: string;
  rating: FeedbackRating;
  comment?: string;
}

let cachedToken: string | null = null;
try {
  cachedToken = localStorage.getItem('auth_token');
} catch {
  /* ignore */
}

export async function submitFeedback(
  payload: FeedbackPayload,
  token?: string | null,
): Promise<{ ok: boolean; status: number; id?: string }> {
  const bearer = token ?? cachedToken;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (bearer) headers['Authorization'] = `Bearer ${bearer}`;

  try {
    const r = await fetch(`${API_BASE}/feedback`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!r.ok) return { ok: false, status: r.status };
    const data = await r.json();
    return { ok: true, status: r.status, id: data.id };
  } catch (err) {
    console.warn('submitFeedback failed (network):', err);
    return { ok: false, status: 0 };
  }
}

export interface FeedbackSummary {
  total: number;
  up: number;
  down: number;
  satisfaction_rate: number;
  recent: Array<{
    id: string;
    session_id: string;
    rating: string;
    comment: string | null;
    created_at: string;
  }>;
}

export async function fetchFeedbackSummary(limit = 50): Promise<FeedbackSummary | null> {
  try {
    const r = await fetch(`${API_BASE}/feedback/summary?limit=${limit}`);
    if (!r.ok) return null;
    return r.json();
  } catch {
    return null;
  }
}

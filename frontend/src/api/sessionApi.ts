/**
 * Persisted conversation sessions.
 * NOTE: PUT replaces the whole session state — only call it to create a
 * missing session (via ensureSessionExists), never to "touch" one.
 */
import { request, ApiError } from '../lib/api';
import type { SessionState } from '../types/api';

export function getSession(sessionId: string): Promise<SessionState> {
  return request<SessionState>(`/sessions/${encodeURIComponent(sessionId)}`);
}

export function saveSession(
  sessionId: string,
  state: Partial<
    Pick<SessionState, 'customer_profile' | 'selected_variant_ids' | 'recommended_variant_ids' | 'compare_variant_ids'>
  >,
): Promise<SessionState> {
  return request<SessionState>(`/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PUT',
    body: state,
  });
}

/** GET, creating an empty session only when the backend has none. */
export async function ensureSessionExists(sessionId: string): Promise<SessionState> {
  try {
    return await getSession(sessionId);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return saveSession(sessionId, {});
    }
    throw err;
  }
}

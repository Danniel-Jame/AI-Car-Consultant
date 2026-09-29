/** Backend compare — the only comparison logic. */
import { request } from '../lib/api';
import type { CompareResponse } from '../types/api';

export { getSession, saveSession, ensureSessionExists } from './sessionApi';

export function compareVariants(variantIds: string[]): Promise<CompareResponse> {
  return request<CompareResponse>('/compare', { method: 'POST', auth: false, body: { variant_ids: variantIds } });
}

export function compareForSession(sessionId: string, variantIds: string[]): Promise<CompareResponse> {
  return request<CompareResponse>(`/sessions/${encodeURIComponent(sessionId)}/compare`, {
    method: 'POST',
    body: { variant_ids: variantIds },
  });
}

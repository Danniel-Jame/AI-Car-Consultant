/** Feedback submit (customer). Summary is consultant-only. */
import { request } from '../lib/api';
import type { FeedbackSummary } from '../types/api';

export function submitFeedback(payload: {
  session_id: string;
  message_id: string;
  rating: 'up' | 'down';
  comment?: string;
}): Promise<unknown> {
  return request('/feedback', { method: 'POST', body: payload });
}

export function getFeedbackSummary(limit = 50): Promise<FeedbackSummary> {
  return request<FeedbackSummary>('/feedback/summary', { query: { limit } });
}

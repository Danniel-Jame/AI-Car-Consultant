/** Authoritative recommendation engine — never re-ranked locally. */
import { request } from '../lib/api';
import type { CustomerProfile, RecommendationResponse } from '../types/api';

export function getRecommendations(profile: CustomerProfile): Promise<RecommendationResponse> {
  return request<RecommendationResponse>('/recommendations', { method: 'POST', body: profile });
}

export type { RecommendationResponse };

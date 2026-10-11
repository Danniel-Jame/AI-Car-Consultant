/** Conversion analytics (consultant) — backend aggregates, never recomputed. */
import { request } from '../lib/api';
import type { ConversionMetrics } from '../types/api';

export function getConversion(): Promise<ConversionMetrics> {
  return request<ConversionMetrics>('/consultant/analytics/conversion');
}

export interface BehaviorOverview {
  days: number;
  total_events: number;
  by_event_type: Record<string, number>;
  top_vehicles: Record<string, number>;
  top_parts: Record<string, number>;
}

/** Behavior Intelligence aggregate (consultant only) — counts, no scores. */
export function getBehaviorOverview(days = 7): Promise<BehaviorOverview> {
  return request<BehaviorOverview>('/consultant/behavior/overview', { query: { days } });
}

export interface TrendPoint {
  date: string;
  leads: number;
  test_drives: number;
}

/** New leads and test-drive requests per local day for the signed-in consultant. */
export function getTrend(days = 30): Promise<TrendPoint[]> {
  return request<TrendPoint[]>('/consultant/analytics/trend', { query: { days } });
}

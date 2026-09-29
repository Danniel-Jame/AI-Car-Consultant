/** Conversion analytics (consultant) — backend aggregates, never recomputed. */
import { request } from '../lib/api';
import type { ConversionMetrics } from '../types/api';

export function getConversion(): Promise<ConversionMetrics> {
  return request<ConversionMetrics>('/consultant/analytics/conversion');
}

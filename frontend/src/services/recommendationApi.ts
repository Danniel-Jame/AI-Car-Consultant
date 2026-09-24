/**
 * Recommendation API Client
 * Handles recommendation-related API calls to the backend
 */

import type { CustomerProfile } from '../store/useAppStore';

export interface RecommendationCandidate {
  vehicle_id: string;
  variant_id: string;
  score: number;
  price_vnd: number;
  seat_count: number;
  range_km: number | null;
  battery_kwh: number | null;
  features: string[];
  match_reasons: string[];
  trade_offs: string[];
}

export interface RecommendationConflict {
  constraint: string;
  message: string;
}

export interface RecommendationResponse {
  candidates: RecommendationCandidate[];
  conflicts: RecommendationConflict[];
}

// API Base URL - use Vite proxy in dev (see vite.config.ts), absolute in prod
const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

/**
 * Fetch recommendations based on customer profile
 */
export async function fetchRecommendations(profile: CustomerProfile): Promise<RecommendationResponse> {
  const response = await fetch(`${API_BASE}/recommendations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      budget_max_vnd: profile.budgetMaxVND,
      seat_count: profile.passengerCount,
      usage: profile.usageModes[0] || null,
      required_features: profile.priorities,
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch recommendations: ${response.status}`);
  }

  return response.json();
}

/**
 * Convert CustomerProfile to API format
 */
export function profileToApiFormat(profile: CustomerProfile): Record<string, unknown> {
  return {
    budget_max_vnd: profile.budgetMaxVND,
    seat_count: profile.passengerCount,
    usage: profile.usageModes[0] || null,
    usage_modes: profile.usageModes,
    daily_distance_km: profile.dailyDistanceKm,
    required_features: profile.priorities,
  };
}

/**
 * Format price to Vietnamese currency format
 */
export function formatPrice(priceVnd: number): string {
  if (priceVnd >= 1_000_000_000) {
    const billions = priceVnd / 1_000_000_000;
    return `${billions.toFixed(1)} tỷ VND`;
  } else {
    const millions = priceVnd / 1_000_000;
    return `${millions.toFixed(0)} triệu VND`;
  }
}

/**
 * Format range to display
 */
export function formatRange(rangeKm: number | null): string {
  if (rangeKm === null) return 'N/A';
  return `${rangeKm.toFixed(0)} km`;
}

/**
 * Calculate savings vs budget
 */
export function calculateSavings(priceVnd: number, budgetVnd: number | null): string {
  if (!budgetVnd) return '';
  const savings = budgetVnd - priceVnd;
  if (savings <= 0) return '';
  return `${formatPrice(savings)} dưới ngân sách`;
}

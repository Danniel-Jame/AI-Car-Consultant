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

// === Raw BE shapes (defensive) ===============================================

interface RawRecommendationCandidate {
  vehicle_id?: string;
  variant_id?: string;
  vehicleId?: string;
  variantId?: string;
  score?: number;
  price_vnd?: number | string;
  priceVnd?: number;
  seat_count?: number;
  range_km?: number | null;
  battery_kwh?: number | string | null;
  features?: Array<{ code?: string; name?: string } | string> | null;
  match_reasons?: string[];
  trade_offs?: string[];
}

const coerceNumber = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'string' ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : null;
};

const coerceFeatures = (
  raw: Array<{ code?: string; name?: string } | string> | null | undefined,
): string[] => {
  if (!raw) return [];
  return raw.map((f) =>
    typeof f === 'string' ? f : (f.name ?? f.code ?? ''),
  ).filter(Boolean);
};

const adaptRecCandidate = (raw: RawRecommendationCandidate): RecommendationCandidate => ({
  vehicle_id: raw.vehicle_id ?? raw.vehicleId ?? '',
  variant_id: raw.variant_id ?? raw.variantId ?? '',
  score: raw.score ?? 0,
  price_vnd: coerceNumber(raw.price_vnd) ?? coerceNumber(raw.priceVnd) ?? 0,
  seat_count: raw.seat_count ?? 5,
  range_km: coerceNumber(raw.range_km),
  battery_kwh: coerceNumber(raw.battery_kwh),
  features: coerceFeatures(raw.features),
  match_reasons: raw.match_reasons ?? [],
  trade_offs: raw.trade_offs ?? [],
});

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

  const data = await response.json();
  const raw = Array.isArray(data?.candidates) ? data.candidates : (Array.isArray(data) ? data : []);
  return {
    candidates: raw.map((c: RawRecommendationCandidate) => adaptRecCandidate(c)),
    conflicts: data?.conflicts ?? [],
  };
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

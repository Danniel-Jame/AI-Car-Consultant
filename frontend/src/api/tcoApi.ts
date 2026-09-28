/**
 * TCO API Client — public endpoint, no auth required.
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export interface TcoRequest {
  variant_id: string;
  daily_distance_km: number;
  electricity_price_vnd: number;
  ownership_years: number;
  assumed_kwh_per_100km?: number;
  annual_insurance_vnd?: number;
  annual_maintenance_vnd?: number;
  resale_value_vnd?: number;
}

export interface TcoResponse {
  variant_id: string;
  purchase_price_vnd: number;
  monthly_distance_km: number;
  consumption_kwh_per_100km: number;
  consumption_source: string;
  monthly_charging_cost_vnd: number;
  ownership_years?: number;
  total_ownership_cost_vnd?: number;
  average_monthly_tco_vnd?: number;
  scope: string;
  missing_inputs_for_full_tco?: string[];
  error?: string;
}

export async function calculateTco(req: TcoRequest): Promise<TcoResponse> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(req)) {
    if (v !== undefined && v !== null) params.set(k, String(v));
  }
  const r = await fetch(`${API_BASE}/tco/calculate?${params.toString()}`);
  if (!r.ok) {
    throw new Error(`TCO API ${r.status}: ${r.statusText}`);
  }
  return r.json();
}

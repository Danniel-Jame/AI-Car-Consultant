/** TCO calculator — backend formula only; frontend never computes costs. */
import { request } from '../lib/api';

export interface TcoParams {
  variant_id: string;
  daily_distance_km: number;
  electricity_price_vnd: number;
  ownership_years?: number;
  assumed_kwh_per_100km?: number;
  annual_insurance_vnd?: number;
  annual_maintenance_vnd?: number;
  resale_value_vnd?: number;
}

export type TcoResult = Record<string, number | string | boolean | null | string[] | Record<string, unknown>>;

export function calculateTco(params: TcoParams): Promise<TcoResult> {
  return request<TcoResult>('/tco/calculate', { auth: false, query: { ...params } });
}

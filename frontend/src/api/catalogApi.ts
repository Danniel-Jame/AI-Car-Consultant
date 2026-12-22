/** Catalog endpoints (public). Backend semantics only — no invented filters. */
import { request } from '../lib/api';
import type {
  CatalogFeature,
  FilterOptions,
  VariantDetail,
  VehicleDetail,
  VehicleListResponse,
} from '../types/api';

export type { CatalogFeature, FilterOptions, VariantDetail, VehicleDetail, VehicleListResponse };

export interface CatalogFilters {
  body_type?: string;
  page?: number;
  page_size?: number;
  market?: string;
  active?: boolean;
  include_inactive?: boolean;
  min_seats?: number;
  seat_count?: number;
  max_price?: number;
  min_range_km?: number;
  feature?: string;
  features?: string[];
  sort?: 'availability_first' | 'price_asc' | 'price_desc' | 'range_desc' | 'name_asc';
}

export function listVehicles(filters: CatalogFilters = {}): Promise<VehicleListResponse> {
  const { sort, ...serverFilters } = filters;
  return request<VehicleListResponse>('/catalog/vehicles', {
    auth: false,
    query: { page: 1, page_size: 20, ...serverFilters, ...(sort && sort !== 'availability_first' ? { sort } : {}) },
  });
}

export function getVehicle(vehicleId: string): Promise<VehicleDetail> {
  return request<VehicleDetail>(`/catalog/vehicles/${encodeURIComponent(vehicleId)}`, { auth: false });
}

export function getVariant(variantId: string): Promise<VariantDetail> {
  return request<VariantDetail>(`/catalog/variants/${encodeURIComponent(variantId)}`, { auth: false });
}

export function listVehicleVariants(vehicleId: string): Promise<VariantDetail[]> {
  return request<VariantDetail[]>(`/catalog/vehicles/${encodeURIComponent(vehicleId)}/variants`, {
    auth: false,
  });
}

export function getFilters(): Promise<FilterOptions> {
  return request<FilterOptions>('/catalog/filters', { auth: false });
}

export function getExperience(variantId: string): Promise<{
  variant: VariantDetail;
  assets: VariantDetail['assets'];
  fallback_mode: string;
}> {
  return request(`/catalog/variants/${encodeURIComponent(variantId)}/experience`, { auth: false });
}

export interface PartSpec {
  field: string;
  value_numeric?: number | null;
  value_text?: string | null;
  unit?: string | null;
  measurement_standard?: string | null;
  verification_status?: string | null;
}

export interface VehicleParts {
  vehicle_id: string;
  parts: Array<{
    id: string;
    name: string;
    category?: string | null;
    description?: string | null;
    features: CatalogFeature[];
    specs: PartSpec[];
  }>;
}

export function getVehicleParts(vehicleId: string, variantId?: string): Promise<VehicleParts> {
  return request<VehicleParts>(`/catalog/vehicles/${encodeURIComponent(vehicleId)}/parts`, {
    auth: false,
    query: { variant_id: variantId ?? undefined },
  });
}

/**
 * Catalog API Client
 * Handles all catalog-related API calls to the backend
 *
 * Adapter layer: BE returns {id, slug, name, price_vnd, ...}
 * but legacy FE uses {variant_id, vehicle_id, features: string[]}.
 * We coerce once here so pages stay simple.
 */

export interface VehicleVariant {
  variant_id: string;
  vehicle_id: string;
  name: string;
  price_vnd: number;
  seat_count: number;
  range_km: number | null;
  battery_kwh: number | null;
  features: string[];
}

export interface Vehicle {
  id: string;
  name: string;
  segment: string;
  variants: VehicleVariant[];
}

export interface CatalogFilters {
  minPrice?: number;
  maxPrice?: number;
  minSeats?: number;
  usage?: 'family' | 'urban' | 'long_distance' | 'mixed';
  features?: string[];
}

// === BE raw shapes ============================================================

interface RawVariant {
  id: string;
  slug?: string;
  name: string;
  price_vnd: number | string;
  seat_count: number;
  range_km: number | null;
  battery_kwh: number | string | null;
  active?: boolean;
  vehicle_id?: string;
  features?: Array<{ code?: string; name?: string } | string> | null;
}

interface RawVehicle {
  id: string;
  name: string;
  segment?: string;
  variants?: RawVariant[];
}

interface RawCatalogResponse {
  items?: RawVehicle[];
  page?: number;
  page_size?: number;
  total?: number;
}

// === Adapters ================================================================

const coercePrice = (v: number | string): number =>
  typeof v === 'string' ? Number(v) : v;

const coerceBattery = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'string' ? Number(v) : v;
  return Number.isFinite(n) ? n : null;
};

const coerceRange = (v: number | null | undefined): number | null => {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'string' ? Number(v) : v;
  return Number.isFinite(n) ? n : null;
};

/** BE returns features as [{code, name}, ...] or string[]; flatten to string[] */
const coerceFeatures = (
  raw: Array<{ code?: string; name?: string } | string> | null | undefined,
): string[] => {
  if (!raw || raw.length === 0) return [];
  return raw.map((f) => {
    if (typeof f === 'string') return f;
    return f.name ?? f.code ?? '';
  }).filter(Boolean);
};

const adaptVariant = (raw: RawVariant, parentVehicleId: string): VehicleVariant => ({
  variant_id: raw.id,
  vehicle_id: raw.vehicle_id ?? parentVehicleId,
  name: raw.name,
  price_vnd: coercePrice(raw.price_vnd),
  seat_count: raw.seat_count ?? 5,
  range_km: coerceRange(raw.range_km),
  battery_kwh: coerceBattery(raw.battery_kwh),
  features: coerceFeatures(raw.features),
});

const adaptVehicle = (raw: RawVehicle): Vehicle => ({
  id: raw.id,
  name: raw.name,
  segment: raw.segment ?? '',
  variants: (raw.variants ?? []).map((v) => adaptVariant(v, raw.id)),
});

const adaptList = (data: RawCatalogResponse | RawVehicle[]): Vehicle[] => {
  const items = Array.isArray(data) ? data : (data.items ?? []);
  return items.map(adaptVehicle);
};

// === API =====================================================================

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

/**
 * Fetch all vehicles from catalog
 * Backend returns paginated {items, page, page_size, total}
 */
export async function fetchCatalog(): Promise<Vehicle[]> {
  const response = await fetch(`${API_BASE}/catalog/vehicles?page=1&page_size=100`);
  if (!response.ok) {
    throw new Error(`Failed to fetch catalog: ${response.status}`);
  }
  const data = await response.json();
  return adaptList(data);
}

/**
 * Fetch vehicles with filters
 */
export async function fetchFilteredCatalog(filters: CatalogFilters): Promise<Vehicle[]> {
  const params = new URLSearchParams();
  params.append('page', '1');
  params.append('page_size', '100');

  if (filters.minPrice) params.append('min_price', filters.minPrice.toString());
  if (filters.maxPrice) params.append('max_price', filters.maxPrice.toString());
  if (filters.minSeats) params.append('min_seats', filters.minSeats.toString());
  if (filters.usage) params.append('usage', filters.usage);
  if (filters.features?.length) {
    filters.features.forEach(f => params.append('feature', f));
  }

  const url = `${API_BASE}/catalog/vehicles?${params.toString()}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch filtered catalog: ${response.status}`);
  }
  const data = await response.json();
  return adaptList(data);
}

/**
 * Fetch vehicle details by ID
 */
export async function fetchVehicle(vehicleId: string): Promise<Vehicle | null> {
  const response = await fetch(`${API_BASE}/catalog/vehicles/${vehicleId}`);
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Failed to fetch vehicle: ${response.status}`);
  }
  const data = await response.json();
  return adaptVehicle(data);
}

/**
 * Fetch variant details by ID
 */
export async function fetchVariant(variantId: string): Promise<VehicleVariant | null> {
  const response = await fetch(`${API_BASE}/catalog/variants/${variantId}`);
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Failed to fetch variant: ${response.status}`);
  }
  const data = await response.json();
  const parentId: string = data.vehicle_id ?? '';
  return adaptVariant(data, parentId);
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

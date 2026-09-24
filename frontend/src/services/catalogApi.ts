/**
 * Catalog API Client
 * Handles all catalog-related API calls to the backend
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

// API Base URL - use Vite proxy in dev (see vite.config.ts), absolute in prod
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
  // Unwrap paginated response {items, ...} -> Vehicle[]
  return Array.isArray(data) ? data : (data.items ?? []);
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
  return Array.isArray(data) ? data : (data.items ?? []);
}

/**
 * Fetch vehicle details by ID
 */
export async function fetchVehicle(vehicleId: string): Promise<Vehicle | null> {
  const response = await fetch(`${API_BASE}/catalog/vehicles/${vehicleId}`);

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch vehicle: ${response.status}`);
  }

  return response.json();
}

/**
 * Fetch variant details by ID
 */
export async function fetchVariant(variantId: string): Promise<VehicleVariant | null> {
  const response = await fetch(`${API_BASE}/catalog/variants/${variantId}`);

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Failed to fetch variant: ${response.status}`);
  }

  return response.json();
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

/**
 * Admin API client for catalog, specs, media, and leads management.
 * Protected by admin JWT token.
 */
import { request } from '../lib/api';
import type { LeadOutcome } from './leadApi';
import type {
  AdminAssetItem,
  AdminColorItem,
  AdminConsultantItem,
  AdminCustomerItem,
  ConsultantLeadContext,
  Showroom,
  SystemOverview,
  VehicleTrends,
  TestDriveQueueItem,
  TestDriveStatus,
  AdminFactItem,
  AdminLeadItem,
  AdminStats,
  AdminVariantItem,
  AdminVehicleItem,
} from '../types/api';

export function fetchAdminStats(): Promise<AdminStats> {
  return request<AdminStats>('/admin/stats');
}

// === Catalog Vehicles & Variants ===

export function fetchAdminVehicles(): Promise<AdminVehicleItem[]> {
  return request<AdminVehicleItem[]>('/admin/catalog/vehicles');
}

export function updateAdminVehicle(
  vehicleId: string,
  payload: Partial<Pick<AdminVehicleItem, 'name' | 'body_type' | 'generation' | 'active' | 'description' | 'lifecycle_status'>>,
): Promise<AdminVehicleItem> {
  return request<AdminVehicleItem>(`/admin/catalog/vehicles/${vehicleId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function fetchAdminVariants(vehicleId: string): Promise<AdminVariantItem[]> {
  return request<AdminVariantItem[]>(`/admin/catalog/vehicles/${vehicleId}/variants`);
}

export function updateAdminVariant(
  variantId: string,
  payload: Partial<Pick<AdminVariantItem, 'name' | 'price_vnd' | 'seat_count' | 'range_km' | 'battery_kwh' | 'active'>>,
): Promise<AdminVariantItem> {
  return request<AdminVariantItem>(`/admin/catalog/variants/${variantId}`, {
    method: 'PATCH',
    body: payload,
  });
}

// === Technical Facts ===

export function fetchAdminFacts(variantId: string): Promise<AdminFactItem[]> {
  return request<AdminFactItem[]>(`/admin/catalog/variants/${variantId}/facts`);
}

export function saveAdminFact(
  variantId: string,
  payload: { attribute: string; value_text?: string | null; value_numeric?: number | null; unit?: string | null; verification_status?: string },
): Promise<AdminFactItem> {
  return request<AdminFactItem>(`/admin/catalog/variants/${variantId}/facts`, {
    method: 'POST',
    body: payload,
  });
}

export function deleteAdminFact(factId: string): Promise<void> {
  return request<void>(`/admin/catalog/facts/${factId}`, {
    method: 'DELETE',
  });
}

// === Colors ===

export function fetchAdminColors(vehicleId: string): Promise<AdminColorItem[]> {
  return request<AdminColorItem[]>(`/admin/catalog/vehicles/${vehicleId}/colors`);
}

export function saveAdminColor(
  vehicleId: string,
  payload: { id: string; name: string; color_type?: string; verification_status?: string },
): Promise<AdminColorItem> {
  return request<AdminColorItem>(`/admin/catalog/vehicles/${vehicleId}/colors`, {
    method: 'POST',
    body: payload,
  });
}

export function deleteAdminColor(colorId: string): Promise<void> {
  return request<void>(`/admin/catalog/colors/${colorId}`, {
    method: 'DELETE',
  });
}

// === Visual Media Assets ===

export function fetchAdminAssets(variantId: string): Promise<AdminAssetItem[]> {
  return request<AdminAssetItem[]>(`/admin/catalog/variants/${variantId}/assets`);
}

export function addAdminAsset(
  variantId: string,
  payload: {
    asset_type: string;
    url: string;
    format?: string;
    color_code?: string | null;
    is_primary?: boolean;
    sort_order?: number;
    metadata_json?: Record<string, unknown>;
  },
): Promise<AdminAssetItem> {
  return request<AdminAssetItem>(`/admin/catalog/variants/${variantId}/assets`, {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminAsset(
  assetId: string,
  payload: {
    asset_type?: string;
    color_code?: string | null;
    is_primary?: boolean;
    sort_order?: number;
    metadata_json?: Record<string, unknown>;
  },
): Promise<AdminAssetItem> {
  return request<AdminAssetItem>(`/admin/catalog/assets/${assetId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminAsset(assetId: string): Promise<void> {
  return request<void>(`/admin/catalog/assets/${assetId}`, {
    method: 'DELETE',
  });
}

// === Leads & Consultants ===

export function fetchAdminLeads(params?: { status?: string; consultant_id?: string }): Promise<AdminLeadItem[]> {
  return request<AdminLeadItem[]>('/admin/leads', { query: params });
}

export function assignAdminLead(leadId: string, consultantId: string | null): Promise<AdminLeadItem> {
  return request<AdminLeadItem>(`/admin/leads/${leadId}/assign`, {
    method: 'PATCH',
    body: { consultant_id: consultantId },
  });
}

/** Admins move any lead along the same transitions consultants use. */
export function updateAdminLeadStatus(leadId: string, status: string, outcome: LeadOutcome = {}): Promise<AdminLeadItem> {
  return request<AdminLeadItem>(`/admin/leads/${encodeURIComponent(leadId)}/status`, {
    method: 'PATCH',
    body: { status, ...outcome },
  });
}

export function fetchAdminConsultants(): Promise<AdminConsultantItem[]> {
  return request<AdminConsultantItem[]>('/admin/consultants');
}

export function updateAdminConsultant(
  consultantId: string,
  payload: Partial<Pick<AdminConsultantItem, 'showroom_id' | 'active' | 'full_name' | 'phone' | 'email'>>,
): Promise<AdminConsultantItem> {
  return request<AdminConsultantItem>(`/admin/consultants/${encodeURIComponent(consultantId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function rerouteAdminLead(leadId: string): Promise<AdminLeadItem> {
  return request<AdminLeadItem>(`/admin/leads/${encodeURIComponent(leadId)}/reroute`, { method: 'POST' });
}

export function fetchAdminLeadContext(leadId: string): Promise<ConsultantLeadContext> {
  return request<ConsultantLeadContext>(`/admin/leads/${encodeURIComponent(leadId)}/context`);
}

export function fetchAdminCustomers(): Promise<AdminCustomerItem[]> {
  return request<AdminCustomerItem[]>('/admin/customers');
}

export function fetchAdminShowrooms(): Promise<Showroom[]> {
  return request<Showroom[]>('/admin/showrooms');
}

export function updateAdminShowroom(
  showroomId: string,
  payload: Partial<Pick<Showroom, 'name' | 'address' | 'phone' | 'opening_hours' | 'active'>>,
): Promise<Showroom> {
  return request<Showroom>(`/admin/showrooms/${encodeURIComponent(showroomId)}`, { method: 'PATCH', body: payload });
}

export function fetchAdminTestDrives(status?: TestDriveStatus): Promise<TestDriveQueueItem[]> {
  return request<TestDriveQueueItem[]>('/admin/test-drives', { query: { status: status ?? undefined } });
}

export function fetchSystemOverview(days = 30): Promise<SystemOverview> {
  return request<SystemOverview>('/admin/analytics/overview', { query: { days } });
}

export function fetchVehicleTrends(days = 30): Promise<VehicleTrends> {
  return request<VehicleTrends>('/admin/analytics/vehicles', { query: { days } });
}

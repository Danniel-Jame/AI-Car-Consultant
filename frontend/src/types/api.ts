/** Backend contract types (mirror src/models/*_schemas.py — backend wins). */

export type Role = 'customer' | 'consultant';

export interface AuthUser {
  id: string;
  username: string;
  role: Role;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user_id: string;
  role: Role;
}

export type UsageType = 'family' | 'city' | 'urban' | 'long_distance' | 'mixed' | 'weekend_trip';
export type ChargingAvailability = 'home' | 'workplace' | 'public_only' | 'home_and_workplace';
export type Priority = 'range' | 'budget' | 'comfort' | 'safety' | 'performance' | 'cargo' | 'technology';

export interface CustomerProfile {
  budget_max_vnd?: number | null;
  family_size?: number | null;
  seat_count?: number | null;
  daily_distance_km?: number | null;
  required_features?: string[];
  usage?: UsageType | null;
  usage_modes?: string[];
  charging_availability?: ChargingAvailability | null;
  priorities?: Priority[];
}

export interface ChatResponse {
  response: string;
  intent?: string | null;
  extracted_profile?: Partial<CustomerProfile> | null;
  recommendations?: RecommendationCandidate[] | null;
  conflicts?: Array<{ constraint: string; message: string }> | null;
  needs_clarification?: boolean;
  guardrail_blocked?: boolean;
  session_id: string;
  message_id?: string | null;
  customer_profile?: CustomerProfile | null;
  current_state?: string | null;
}

export interface RecommendationCandidate {
  vehicle_id: string;
  variant_id: string;
  score: number;
  price_vnd: number;
  seat_count: number;
  range_km: number | null;
  battery_kwh?: number | null;
  features: string[];
  match_reasons: string[];
  trade_offs: string[];
}

export interface RecommendationResponse {
  candidates: RecommendationCandidate[];
  conflicts: Array<{ constraint: string; message: string }>;
}

export interface VehicleSummary {
  id: string;
  slug: string;
  name: string;
  brand: string;
  market: string;
  description?: string | null;
  active: boolean;
  variants: VariantSummary[];
}

export interface VariantSummary {
  id: string;
  slug: string;
  name: string;
  vehicle_id?: string;
  price_vnd: number;
  seat_count: number;
  range_km: number | null;
  battery_kwh: number | null;
  active: boolean;
}

export interface CatalogFeature {
  code: string;
  name: string;
  category?: string | null;
  value?: string | null;
}

export interface CatalogFact {
  attribute: string;
  value_numeric?: number | null;
  value_text?: string | null;
  unit?: string | null;
  source_id?: string | null;
  verification_status?: string | null;
  measurement_standard?: string | null;
}

export interface VariantAsset {
  id?: string;
  asset_type: string;
  url: string;
  format?: string | null;
  color_code?: string | null;
  is_primary?: boolean;
  sort_order?: number;
  hotspots?: Hotspot[];
}

export interface Hotspot {
  id?: string;
  code: string;
  label: string;
  component?: string | null;
  description?: string | null;
  position_x?: number | null;
  position_y?: number | null;
  suggested_questions?: string[];
}

export interface VariantDetail extends VariantSummary {
  vehicle_id: string;
  features: CatalogFeature[];
  facts: CatalogFact[];
  assets: VariantAsset[];
}

export interface VehicleDetail extends VehicleSummary {
  variants: VariantDetail[];
}

export interface VehicleListResponse {
  items: VehicleSummary[];
  page: number;
  page_size: number;
  total: number;
}

export interface FilterOptions {
  min_price_vnd: number | null;
  max_price_vnd: number | null;
  seat_counts: number[];
  markets: string[];
  features: CatalogFeature[];
  sort_options?: string[];
}

export interface CompareCriterion {
  code: string;
  label: string;
  unit?: string | null;
  values: Record<string, number | string | string[] | null>;
  differs: boolean;
  sources?: Record<string, Record<string, unknown>>;
}

export interface CompareResponse {
  variants: VariantSummary[];
  criteria: CompareCriterion[];
  insights: string[];
}

export interface SessionState {
  session_id: string;
  customer_profile?: CustomerProfile | null;
  selected_variant_ids: string[];
  recommended_variant_ids: string[];
  compare_variant_ids: string[];
  updated_at: string;
  agent_stage: string;
}

export type LeadStatus = 'new' | 'contacted' | 'scheduled';

export interface LeadCreate {
  name: string;
  phone: string;
  session_id: string;
  interested_vehicle_ids: string[];
}

export interface LeadResponse {
  lead_id: string;
  name: string;
  phone: string;
  session_id: string;
  interested_vehicle_ids: string[];
  status: LeadStatus;
  created_at: string;
  updated_at: string;
}

export interface TestDriveCreate {
  name: string;
  phone: string;
  session_id: string;
  variant_id: string;
  requested_date: string;
  lead_id?: string | null;
}

export interface TestDriveResponse {
  id: string;
  lead_id: string;
  variant_id: string;
  requested_date: string;
}

export type ReviewStatus = 'pending' | 'approved' | 'adjusted' | 'rejected';

export interface ReviewResponse {
  lead_id: string;
  consultant_id?: string | null;
  ai_variant_ids: string[];
  ai_recommendations: Record<string, unknown>[];
  approved_variant_ids: string[];
  status: ReviewStatus;
  consultant_note?: string | null;
  created_at: string;
  reviewed_at?: string | null;
}

export interface ConsultantLeadContext {
  customer_id: string;
  profile: CustomerProfile;
  lead: LeadResponse;
  session: { session_id: string; agent_stage: string; recommended_variant_ids: string[] };
  conversation: Array<{ role: string; content: string; created_at: string }>;
  recommendation_review: ReviewResponse | null;
  test_drive_requests: TestDriveResponse[];
}

export interface ConversionMetrics {
  conversations: number;
  recommendation_reached: number;
  leads: number;
  test_drive_requests: number;
  conversations_with_lead: number;
  leads_with_test_drive: number;
  conversation_to_lead_rate: number;
  lead_to_test_drive_rate: number;
}

export interface FeedbackSummary {
  total: number;
  up: number;
  down: number;
  satisfaction_rate: number;
  recent: unknown[];
}

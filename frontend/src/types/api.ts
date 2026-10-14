/** Backend contract types (mirror src/models/*_schemas.py — backend wins). */

export type Role = 'customer' | 'consultant' | 'admin';

export interface AuthUser {
  id: string;
  username: string;
  role: Role;
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: CityCode | null;
  showroom_id?: string | null;
  created_at?: string | null;
  last_login_at?: string | null;
}

export type CityCode = 'hcm' | 'hn';

export interface Showroom {
  id: string;
  name: string;
  city: CityCode;
  city_name?: string | null;
  address: string;
  phone?: string | null;
  opening_hours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  active: boolean;
}

export interface RegisterPayload {
  username: string;
  password: string;
  password_confirm: string;
  full_name: string;
  phone: string;
  email: string;
  city?: CityCode | null;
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
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: CityCode | string | null;
}

export interface ChatAction {
  type: 'handoff_lead' | 'handoff_test_drive' | 'open_tco' | 'open_compare' | 'open_vehicle' | 'open_my_leads' | 'login_gate';
  label?: string;
  payload?: Record<string, unknown> | null;
}

export interface ChatResponse {
  response: string;
  intent?: string | null;
  response_mode?: 'recommendation' | 'compare' | 'tco' | 'factual' | 'handoff' | 'general_help';
  actions?: ChatAction[];
  extracted_profile?: Partial<CustomerProfile> | null;
  recommendations?: RecommendationCandidate[] | null;
  conflicts?: Array<{ constraint: string; message: string }> | null;
  needs_clarification?: boolean;
  guardrail_blocked?: boolean;
  session_id: string | null;
  message_id?: string | null;
  customer_profile?: CustomerProfile | null;
  current_state?: string | null;
  guest_remaining_turns?: number | null;
  guest_client_id?: string | null;
  tco?: Record<string, unknown> | null;
  sources?: Array<Record<string, unknown>> | null;
  customer_contact?: {
    phone?: string | null;
    full_name?: string | null;
    email?: string | null;
    city?: CityCode | null;
  } | null;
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
  primary_image_url?: string | null;
  body_type?: string | null;
  id: string;
  slug: string;
  name: string;
  brand: string;
  market: string;
  description?: string | null;
  active: boolean;
  lifecycle_status?: string;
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
  metadata_json?: { vehicle_id?: string; source_id?: string; source_url?: string; alt_text?: string; width?: number; height?: number; provenance?: string; view?: string };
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
  spec_groups?: Array<{ id: string; label: string; rows: Array<{ id: string; label: string; value: string | null; source_id?: string }> }>;
  vehicle_id: string;
  features: CatalogFeature[];
  facts: CatalogFact[];
  assets: VariantAsset[];
  colors?: VehicleColor[];
}

export interface VehicleDetail extends VehicleSummary {
  variants: VariantDetail[];
  colors?: VehicleColor[];
}

export interface VehicleListResponse {
  items: VehicleSummary[];
  page: number;
  page_size: number;
  total: number;
}

export interface FilterOptions {
  body_types?: string[];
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
  values: Record<string, number | string | boolean | string[] | null>;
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

/** Consultation stages; the legacy sales-style values may still arrive from old rows. */
export type LeadStage = 'new' | 'claimed' | 'consulted' | 'completed' | 'lost';
export type LeadStatus = LeadStage | 'contacted' | 'qualified' | 'converted' | 'scheduled';
export type LeadClassification = 'hot' | 'considering' | 'no_need';

export interface LeadCreate {
  name: string;
  phone: string;
  session_id: string;
  interested_vehicle_ids: string[];
  email?: string | null;
  preferred_contact_time?: string | null;
  idempotency_key?: string | null;
  showroom_id?: string | null;
  city?: CityCode | null;
  source?: string | null;
  /** Trim the customer picked (kept in the lead's handoff context). */
  variant_id?: string | null;
  note?: string | null;
}

export interface LeadResponse {
  lead_id: string;
  name: string;
  phone: string;
  email?: string | null;
  preferred_contact_time?: string | null;
  customer_id?: string | null;
  session_id: string;
  interested_vehicle_ids: string[];
  status: LeadStatus;
  showroom_id?: string | null;
  consultant_id?: string | null;
  assignment_reason?: string | null;
  source?: string | null;
  /** Consultation outcome (after the call): hot | considering | no_need. */
  classification?: LeadClassification | null;
  consultation_note?: string | null;
  /** Whether a test drive was arranged; recorded when the lead is closed. */
  test_drive_confirmed?: boolean | null;
  consulted_at?: string | null;
  closed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerLeadItem {
  lead_id: string;
  created_at: string;
  vehicle_ids: string[];
  vehicle_names: string[];
  handoff_status: string;
  lead_status: string;
  test_drive_status?: string | null;
  next_action: string;
  showroom_name?: string | null;
  consultant_name?: string | null;
  test_drive_date?: string | null;
  test_drive_time?: string | null;
  source?: string | null;
}

export type TestDriveStatus = 'requested' | 'scheduled' | 'completed' | 'cancelled';

export interface TestDriveCreate {
  name: string;
  phone: string;
  session_id: string;
  variant_id: string;
  requested_date: string;
  preferred_location?: string | null;
  preferred_time?: string | null;
  exterior_color_id?: string | null;
  email?: string | null;
  note?: string | null;
  showroom_id?: string | null;
  lead_id?: string | null;
  idempotency_key?: string | null;
}

export interface TestDriveResponse {
  id: string;
  lead_id: string;
  variant_id: string;
  showroom_id?: string | null;
  requested_date: string;
  status?: TestDriveStatus;
  preferences?: Record<string, string> | null;
  variant_name?: string | null;
  showroom_name?: string | null;
}

export interface TestDriveQueueItem {
  id: string;
  lead_id: string;
  customer_name: string;
  customer_phone: string;
  vehicle_id: string;
  vehicle_name: string;
  variant_id: string;
  variant_name: string;
  requested_date: string;
  preferred_location?: string | null;
  preferred_time?: string | null;
  status: TestDriveStatus;
  showroom_id?: string | null;
  showroom_name?: string | null;
}

export interface LeadHistoryItem {
  from_status?: string | null;
  to_status: string;
  actor_id?: string | null;
  actor_name?: string | null;
  actor_role?: 'customer' | 'consultant' | 'admin' | null;
  created_at: string;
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
  customer_id: string | null;
  customer?: { full_name?: string | null; phone?: string | null; email?: string | null; city?: string | null; username: string } | null;
  profile: CustomerProfile;
  lead: LeadResponse;
  showroom?: { id: string; name: string; address: string; city: string } | null;
  consultant?: { id: string; name: string; showroom_id?: string | null } | null;
  session: {
    session_id: string;
    agent_stage: string;
    recommended_variant_ids: string[];
    compare_variant_ids?: string[];
    tco_context?: Record<string, unknown> | null;
  };
  handoff_context?: Record<string, unknown> | null;
  conversation: Array<{ role: string; content: string; created_at: string }>;
  recommendation_review: ReviewResponse | null;
  test_drive_requests: TestDriveResponse[];
  history?: LeadHistoryItem[];
}

export interface ConversionMetrics {
  conversations: number;
  recommendation_reached: number;
  leads: number;
  new_leads?: number;
  claimed_leads?: number;
  consulted_leads?: number;
  completed_leads?: number;
  lost_leads?: number;
  completion_rate?: number;
  classifications?: Record<LeadClassification, number>;
  test_drive_confirmed_leads?: number;
  test_drive_requests: number;
  drives_by_status?: Record<string, number>;
  top_vehicles?: Array<{ vehicle_id: string; name: string; leads: number }>;
  conversations_with_lead: number;
  leads_with_test_drive: number;
  conversation_to_lead_rate: number;
  lead_to_test_drive_rate: number;
}

export interface VehicleColor {
  hex?: string | null;
  image_url?: string | null;
  source_id?: string | null;
  id: string;
  name: string;
  color_type?: string | null;
  verification_status?: string | null;
  variant_ids?: string[];
}

export interface FeedbackSummary {
  total: number;
  up: number;
  down: number;
  satisfaction_rate: number;
  recent: unknown[];
}

export interface AdminStats {
  total_vehicles: number;
  total_variants: number;
  total_assets: number;
  total_colors: number;
  total_leads: number;
  leads_by_status: Record<string, number>;
  total_test_drives: number;
}

export interface AdminVehicleItem {
  id: string;
  slug: string;
  name: string;
  brand: string;
  generation?: string | null;
  body_type?: string | null;
  market: string;
  description?: string | null;
  active: boolean;
  lifecycle_status: string;
  variant_count: number;
  asset_count: number;
  color_count: number;
}

export interface AdminVariantItem {
  id: string;
  vehicle_id: string;
  slug: string;
  name: string;
  price_vnd: number;
  seat_count: number;
  range_km?: number | null;
  battery_kwh?: number | null;
  active: boolean;
  spec_groups: unknown[];
  asset_count: number;
  fact_count: number;
}

export interface AdminFactItem {
  id: string;
  vehicle_variant_id: string;
  attribute: string;
  value_text?: string | null;
  value_numeric?: number | null;
  unit?: string | null;
  verification_status: string;
  last_verified_at?: string | null;
}

export interface AdminColorItem {
  id: string;
  vehicle_id: string;
  name: string;
  color_type: string;
  verification_status: string;
}

export interface AdminAssetItem {
  id: string;
  vehicle_variant_id: string;
  asset_type: string;
  url: string;
  format: string;
  color_code?: string | null;
  is_primary: boolean;
  sort_order: number;
  metadata_json: Record<string, unknown>;
}

export interface AdminLeadItem {
  lead_id: string;
  name: string;
  phone: string;
  email?: string | null;
  status: string;
  consultant_id?: string | null;
  consultant_name?: string | null;
  interested_vehicle_ids: string[];
  preferred_contact_time?: string | null;
  showroom_id?: string | null;
  showroom_name?: string | null;
  /** Showroom, or "Khu vực …" for a lead offered to a city team. */
  area?: string | null;
  assignment_reason?: string | null;
  source?: string | null;
  classification?: LeadClassification | null;
  test_drive_confirmed?: boolean | null;
  created_at: string;
  updated_at: string;
}

/** Staff notice about one lead; text and claim state come from the lead. */
export interface StaffNotification {
  id: string;
  kind: 'lead_pool' | 'lead_assigned' | 'lead_no_team' | 'lead_unclaimed';
  lead_id: string;
  created_at: string;
  read_at: string | null;
  customer_name: string;
  vehicle_names: string[];
  showroom_id: string | null;
  showroom_name: string | null;
  /** Showroom, or "Khu vực …" for a lead routed to a city team. */
  area?: string | null;
  source: string | null;
  lead_status: string;
  /** open: nobody owns it yet · mine: you own it · taken: someone else does */
  state: 'open' | 'mine' | 'taken';
  owner_name: string | null;
  assigned_at: string | null;
  can_claim: boolean;
}

/** GET /staff/leads/pool: open offers (consultant) or leads to assign (admin), not capped. */
export interface StaffLeadPool {
  items: Array<StaffNotification & { lead_created_at: string | null }>;
}

export interface StaffNotificationList {
  items: StaffNotification[];
  unread: number;
}

export interface AdminConsultantItem {
  id: string;
  username: string;
  active: boolean;
  assigned_lead_count: number;
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  showroom_id?: string | null;
  showroom_name?: string | null;
  city?: string | null;
  open_lead_count?: number;
  completed_lead_count?: number;
  last_login_at?: string | null;
}

export interface AdminCustomerItem {
  id: string;
  username: string;
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  active: boolean;
  lead_count: number;
  created_at?: string | null;
  last_login_at?: string | null;
}

export interface PerformanceSummary {
  total: number;
  open: number;
  new: number;
  claimed: number;
  consulted: number;
  completed: number;
  lost: number;
  /** Leads classified "Tiềm năng cao". */
  hot: number;
  test_drive_confirmed: number;
  completion_rate: number;
}

export interface SystemOverview {
  funnel: ConversionMetrics;
  status_counts: Record<string, number>;
  showrooms: Array<PerformanceSummary & { id: string; name: string; city: string; city_name: string; consultants: number; test_drives: number }>;
  unrouted: PerformanceSummary;
  consultants: Array<PerformanceSummary & { id: string; name: string; showroom_id?: string | null; showroom_name?: string | null }>;
  sources: Record<string, number>;
  assignment_reasons: Record<string, number>;
  customers: number;
  unassigned_leads: number;
  trend: Array<{ date: string; leads: number; test_drives: number }>;
}


/** GET /admin/analytics/vehicles — per-model interest, this period vs the previous one. */
export interface VehicleTrendItem {
  vehicle_id: string;
  name: string;
  leads: number;
  previous_leads: number;
  change: number;
  /** null when the previous period had no lead (no base to compare). */
  change_rate: number | null;
  share: number;
  test_drives: number;
  previous_test_drives: number;
  completed: number;
  completion_rate: number;
  /** Leads per equal bucket of the period (`bucket_days` long), oldest first. */
  series: number[];
}

export interface VehicleTrends {
  days: number;
  period: { start: string; end: string };
  previous_period: { start: string; end: string };
  bucket_days: number;
  bucket_starts: string[];
  totals: { leads: number; previous_leads: number; test_drives: number; completed: number };
  vehicles: VehicleTrendItem[];
}

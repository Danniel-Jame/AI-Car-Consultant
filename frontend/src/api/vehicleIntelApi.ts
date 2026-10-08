/** Vehicle Intelligence API — separate namespace from the Sales Advisor chat API. */
import { request } from '../lib/api';

export interface VerifiedFact {
  field: string;
  value: string | number | null;
  unit?: string | null;
  measurement_standard?: string | null;
}

export interface VerifiedFeature {
  code: string;
  name: string;
  available: boolean;
  value?: string | null;
}

export interface IntelSource {
  id: string;
  name: string;
}

export interface ExplainPartResponse {
  part_id: string;
  title: string;
  vehicle_id: string;
  vehicle_name?: string | null;
  variant_id: string;
  variant_name?: string | null;
  verified_facts: VerifiedFact[];
  verified_features: VerifiedFeature[];
  unverified_count: number;
  sources: IntelSource[];
  ai_explanation?: string | null;
  ai_model?: string | null;
  cached: boolean;
  suggested_actions: string[];
}

export interface CompareSide {
  vehicle_id: string;
  vehicle_name?: string | null;
  variant_id: string;
  variant_name?: string | null;
  verified_facts: VerifiedFact[];
  verified_features: VerifiedFeature[];
  unverified_count: number;
}

export interface ComparePartResponse {
  part_id: string;
  title: string;
  left: CompareSide;
  right: CompareSide;
  common_present: string[];
  only_left: string[];
  only_right: string[];
  ai_explanation?: string | null;
  suggested_actions: string[];
}

export interface ExperienceQA {
  question: string;
  answer: string;
}

export interface QueryPartResponse extends ExplainPartResponse {
  answer?: string | null;
}

export interface IntelOptions {
  signal?: AbortSignal;
}

export function explainPart(
  vehicleId: string,
  variantId: string,
  partId: string,
  opts: IntelOptions = {},
): Promise<ExplainPartResponse> {
  return request<ExplainPartResponse>('/vehicle-intelligence/explain-part', {
    method: 'POST',
    auth: false,
    body: { vehicle_id: vehicleId, variant_id: variantId, part_id: partId },
    timeoutMs: 60000,
    signal: opts.signal,
  });
}

export function comparePart(
  vehicleId: string,
  variantId: string,
  partId: string,
  otherVehicleId: string,
  otherVariantId: string,
  opts: IntelOptions = {},
): Promise<ComparePartResponse> {
  return request<ComparePartResponse>('/vehicle-intelligence/compare-part', {
    method: 'POST',
    auth: false,
    body: {
      vehicle_id: vehicleId,
      variant_id: variantId,
      part_id: partId,
      other_vehicle_id: otherVehicleId,
      other_variant_id: otherVariantId,
    },
    timeoutMs: 90000,
    signal: opts.signal,
  });
}

export function queryPart(
  vehicleId: string,
  variantId: string,
  partId: string,
  question: string,
  history: ExperienceQA[],
  opts: IntelOptions = {},
): Promise<QueryPartResponse> {
  return request<QueryPartResponse>('/vehicle-intelligence/query', {
    method: 'POST',
    auth: false,
    body: {
      vehicle_id: vehicleId,
      variant_id: variantId,
      part_id: partId,
      question,
      history,
    },
    timeoutMs: 90000,
    signal: opts.signal,
  });
}

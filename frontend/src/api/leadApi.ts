/**
 * Customer lead handoff + test-drive (customer JWT) and consultant
 * lead/HITL workflow (consultant JWT). Field names match LeadCreate/
 * TestDriveCreate/ReviewUpdate exactly — backend wins.
 */
import { request } from '../lib/api';
import type {
  ConsultantLeadContext,
  LeadCreate,
  LeadResponse,
  LeadStatus,
  ReviewResponse,
  ReviewStatus,
  TestDriveCreate,
  TestDriveResponse,
} from '../types/api';

export function createLead(payload: LeadCreate): Promise<LeadResponse> {
  return request<LeadResponse>('/leads', { method: 'POST', body: payload });
}

export function createTestDrive(payload: TestDriveCreate): Promise<TestDriveResponse> {
  return request<TestDriveResponse>('/test-drive-requests', { method: 'POST', body: payload });
}

// --- Consultant ---

export function listAssignedLeads(status?: LeadStatus): Promise<LeadResponse[]> {
  return request<LeadResponse[]>('/consultant/leads', { query: { status: status ?? undefined } });
}

export function updateLeadStatus(leadId: string, status: LeadStatus): Promise<LeadResponse> {
  return request<LeadResponse>(`/consultant/leads/${encodeURIComponent(leadId)}`, {
    method: 'PATCH',
    body: { status },
  });
}

export function getLeadContext(leadId: string): Promise<ConsultantLeadContext> {
  return request<ConsultantLeadContext>(`/consultant/leads/${encodeURIComponent(leadId)}/customer`);
}

export function getReview(leadId: string): Promise<ReviewResponse> {
  return request<ReviewResponse>(`/consultant/leads/${encodeURIComponent(leadId)}/review`);
}

export function submitReview(
  leadId: string,
  payload: { status: ReviewStatus; approved_variant_ids?: string[]; consultant_note?: string },
): Promise<ReviewResponse> {
  return request<ReviewResponse>(`/consultant/leads/${encodeURIComponent(leadId)}/review`, {
    method: 'PATCH',
    body: payload,
  });
}

export type { LeadCreate, LeadResponse, LeadStatus, ReviewResponse, TestDriveCreate, TestDriveResponse };

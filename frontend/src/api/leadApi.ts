/**
 * Customer lead handoff + test-drive (customer JWT) and consultant
 * lead/HITL workflow (consultant JWT). Field names match LeadCreate/
 * TestDriveCreate/ReviewUpdate exactly — backend wins.
 */
import { request } from '../lib/api';
import { track } from '../lib/monitoring';
import type {
  LeadClassification,
  ConsultantLeadContext,
  CustomerLeadItem,
  LeadCreate,
  LeadHistoryItem,
  LeadResponse,
  LeadStatus,
  ReviewResponse,
  ReviewStatus,
  TestDriveCreate,
  TestDriveQueueItem,
  TestDriveResponse,
  TestDriveStatus,
} from '../types/api';

export function createLead(payload: LeadCreate): Promise<LeadResponse> {
  return request<LeadResponse>('/leads', { method: 'POST', body: payload })
    .then((r) => { track('lead_submitted'); return r; });
}

export function createTestDrive(payload: TestDriveCreate): Promise<TestDriveResponse> {
  return request<TestDriveResponse>('/test-drive-requests', { method: 'POST', body: payload })
    .then((r) => { track('test_drive_booked'); return r; });
}

export function myLeads(): Promise<CustomerLeadItem[]> {
  return request<CustomerLeadItem[]>('/leads/mine');
}

// --- Consultant ---

export function listAssignedLeads(status?: LeadStatus): Promise<LeadResponse[]> {
  return request<LeadResponse[]>('/consultant/leads', { query: { status: status ?? undefined } });
}

/** Outcome fields stored with a stage change: "consulted" needs a classification, "completed" the test-drive decision. */
export interface LeadOutcome {
  classification?: LeadClassification;
  consultation_note?: string;
  test_drive_confirmed?: boolean;
}

export function updateLeadStatus(leadId: string, status: LeadStatus, outcome: LeadOutcome = {}): Promise<LeadResponse> {
  return request<LeadResponse>(`/consultant/leads/${encodeURIComponent(leadId)}`, {
    method: 'PATCH',
    body: { status, ...outcome },
  });
}

export function getLeadHistory(leadId: string): Promise<LeadHistoryItem[]> {
  return request<LeadHistoryItem[]>(`/consultant/leads/${encodeURIComponent(leadId)}/history`);
}

export function updateTestDriveStatus(driveId: string, status: TestDriveStatus): Promise<TestDriveResponse> {
  return request<TestDriveResponse>(`/consultant/leads/test-drives/${encodeURIComponent(driveId)}`, {
    method: 'PATCH',
    body: { status },
  });
}

export function scheduleTestDrive(driveId: string): Promise<TestDriveResponse> {
  return request<TestDriveResponse>(`/consultant/leads/test-drives/${encodeURIComponent(driveId)}/schedule`, {
    method: 'POST',
  });
}

export function listTestDrives(status?: TestDriveStatus): Promise<TestDriveQueueItem[]> {
  return request<TestDriveQueueItem[]>('/consultant/leads/test-drives', {
    query: { status: status ?? undefined },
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

export type { LeadCreate, LeadResponse, LeadStatus, ReviewResponse, TestDriveCreate, TestDriveQueueItem, TestDriveResponse };

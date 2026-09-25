/**
 * Lead API Client
 * Handles lead submission and retrieval
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export interface LeadData {
  name: string;
  phone: string;
  email?: string;
  consent_given: boolean;
  budget_max_vnd?: number;
  passenger_count?: number;
  usage_modes?: string[];
  daily_distance_km?: number;
  shortlisted_vehicle_ids?: string[];
  preferred_contact_time?: string;
  notes?: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email?: string;
  consent_given: boolean;
  budget_max_vnd?: number;
  passenger_count?: number;
  usage_modes?: string[];
  daily_distance_km?: number;
  shortlisted_vehicle_ids?: string[];
  preferred_contact_time?: string;
  notes?: string;
  status: string;
  created_at: string;
  updated_at: string;
  session_id?: string;
  source?: string;
  assigned_to?: string;
}

/**
 * Submit a new lead
 */
export async function submitLead(data: LeadData): Promise<Lead> {
  const response = await fetch(`${API_BASE}/leads`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(`Failed to submit lead: ${response.status}`);
  }

  return response.json();
}

/**
 * Get lead by ID
 */
export async function getLead(leadId: string): Promise<Lead> {
  const response = await fetch(`${API_BASE}/leads/${leadId}`);

  if (!response.ok) {
    throw new Error(`Failed to get lead: ${response.status}`);
  }

  return response.json();
}

/**
 * Update lead status (for consultant)
 */
export async function updateLeadStatus(
  leadId: string,
  status: string,
  assignedTo?: string
): Promise<Lead> {
  const response = await fetch(`${API_BASE}/leads/${leadId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      status,
      assigned_to: assignedTo,
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to update lead: ${response.status}`);
  }

  return response.json();
}

/**
 * Get all leads (for consultant dashboard)
 */
export async function getLeads(filters?: {
  status?: string;
  assigned_to?: string;
}): Promise<Lead[]> {
  const params = new URLSearchParams();
  if (filters?.status) params.append('status', filters.status);
  if (filters?.assigned_to) params.append('assigned_to', filters.assigned_to);

  const url = `${API_BASE}/leads${params.toString() ? `?${params.toString()}` : ''}`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Failed to get leads: ${response.status}`);
  }

  return response.json();
}

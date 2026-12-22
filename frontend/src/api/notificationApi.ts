/**
 * Staff notifications (consultant + admin JWT): the showroom lead pool.
 * A new lead is offered to every consultant of the chosen showroom; the
 * first `claimLead` wins (others get HTTP 409 and a live "taken" update).
 */
import { request, streamEvents } from '../lib/api';
import type { LeadResponse, StaffLeadPool, StaffNotification, StaffNotificationList } from '../types/api';

export function listNotifications(): Promise<StaffNotificationList> {
  return request<StaffNotificationList>('/staff/notifications');
}

/** No ids: mark everything read. Returns the remaining unread count. */
export function markNotificationsRead(ids?: string[]): Promise<{ unread: number }> {
  return request<{ unread: number }>('/staff/notifications/read', { method: 'POST', body: ids ? { ids } : {} });
}

/** Every lead still waiting for an owner that this staff member can act on, longest-waiting first. */
export function listLeadPool(): Promise<StaffLeadPool> {
  return request<StaffLeadPool>('/staff/leads/pool');
}

export function claimLead(leadId: string): Promise<LeadResponse> {
  return request<LeadResponse>(`/staff/leads/${encodeURIComponent(leadId)}/claim`, { method: 'POST' });
}

export type NotificationEvent =
  | { type: 'ready' }
  | { type: 'resync' }
  | { type: 'notification'; item: StaffNotification; unread: number }
  | { type: 'notification_removed'; id: string; unread: number };

export function openNotificationStream(onEvent: (event: NotificationEvent) => void, signal: AbortSignal): Promise<void> {
  return streamEvents('/staff/notifications/stream', (type, data) => {
    onEvent({ ...(data as object), type } as NotificationEvent);
  }, signal);
}

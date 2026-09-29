/** Customer profile — PostgreSQL is the source of truth. */
import { request } from '../lib/api';
import type { CustomerProfile } from '../types/api';

export function getProfile(): Promise<CustomerProfile> {
  return request<CustomerProfile>('/profile');
}

export function updateProfile(changes: Partial<CustomerProfile>): Promise<CustomerProfile> {
  return request<CustomerProfile>('/profile', { method: 'PATCH', body: changes });
}

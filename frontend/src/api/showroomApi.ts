/** Public showroom directory used by booking and consultation forms. */
import { request } from '../lib/api';
import type { CityCode, Showroom } from '../types/api';

export function listShowrooms(city?: CityCode): Promise<Showroom[]> {
  return request<Showroom[]>('/showrooms', { auth: false, query: { city } });
}

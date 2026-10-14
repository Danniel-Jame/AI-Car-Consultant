/**
 * First-run needs-profile setup: who sees it and when.
 *
 * A customer is sent to /onboarding right after signing in when the account is
 * new (just registered, or created in the last 7 days), its needs profile is
 * still empty, and the setup has not been finished or dismissed on this device.
 * The profile itself lives in the backend (GET/PATCH /profile); only the
 * "already shown" marker is local.
 */
import { getProfile } from '../api/profileApi';
import type { AuthUser, CustomerProfile } from '../types/api';

const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60 * 1000;
const seenKey = (userId: string) => `p088_onboarding_seen:${userId}`;

export function hasSeenOnboarding(userId: string): boolean {
  try {
    return localStorage.getItem(seenKey(userId)) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingSeen(userId: string): void {
  try {
    localStorage.setItem(seenKey(userId), '1');
  } catch {
    // storage unavailable: the empty-profile check still bounds re-prompts
  }
}

export function isNewAccount(user: AuthUser, now = Date.now()): boolean {
  if (!user.created_at) return false;
  const created = Date.parse(user.created_at);
  return Number.isFinite(created) && now - created < NEW_ACCOUNT_MS;
}

export function isProfileEmpty(p: CustomerProfile | null | undefined): boolean {
  if (!p) return true;
  return (
    p.budget_max_vnd == null &&
    p.seat_count == null &&
    p.family_size == null &&
    p.daily_distance_km == null &&
    p.usage == null &&
    (p.usage_modes?.length ?? 0) === 0 &&
    (p.priorities?.length ?? 0) === 0
  );
}

/** Decide after sign-in; any failure falls back to the normal landing page. */
export async function shouldOnboard(user: AuthUser, justRegistered = false): Promise<boolean> {
  if (user.role !== 'customer' || hasSeenOnboarding(user.id)) return false;
  if (!justRegistered && !isNewAccount(user)) return false;
  try {
    return isProfileEmpty(await getProfile());
  } catch {
    return false;
  }
}

/**
 * Onboarding questions and how each answer maps onto the backend needs profile
 * (src/models/recommendation_schemas.py CustomerProfile).
 */
import type { CustomerProfile, Priority, UsageType } from '../../types/api';

export type StepId = 'usage' | 'seats' | 'budget' | 'daily' | 'priorities';
export const STEPS: StepId[] = ['usage', 'seats', 'budget', 'daily', 'priorities'];

export const USAGE_OPTIONS: UsageType[] = ['city', 'family', 'long_distance', 'weekend_trip', 'mixed'];
export const SEAT_OPTIONS = [4, 5, 7] as const;
/** Upper bound (VND) of each budget tier; bands follow current catalog list prices. */
export const BUDGET_OPTIONS = [350_000_000, 600_000_000, 900_000_000, 1_200_000_000, 2_000_000_000] as const;
/** Representative km for each daily-distance band. */
export const DAILY_OPTIONS = [15, 35, 75, 150] as const;
/** Upper km bound of each daily band above (<20, 20–50, 50–100, >100). */
const DAILY_BAND_MAX = [19, 50, 100, Infinity] as const;
export const PRIORITY_OPTIONS: Priority[] = ['safety', 'range', 'budget', 'comfort', 'technology', 'cargo', 'performance'];
export const MAX_PRIORITIES = 3;

export interface Answers {
  usage: UsageType[];
  seats: number | null;
  budget: number | null;
  daily: number | null;
  priorities: Priority[];
}

export const EMPTY_ANSWERS: Answers = { usage: [], seats: null, budget: null, daily: null, priorities: [] };

export function isAnswered(answers: Answers, step: StepId): boolean {
  switch (step) {
    case 'usage': return answers.usage.length > 0;
    case 'seats': return answers.seats != null;
    case 'budget': return answers.budget != null;
    case 'daily': return answers.daily != null;
    case 'priorities': return answers.priorities.length > 0;
  }
}

/** Highlight the option closest to a stored value when the wizard is re-run. */
function nearestTier(value: number, tiers: readonly number[]): number {
  return tiers.find((t) => value <= t) ?? tiers[tiers.length - 1];
}

export function answersFromProfile(p: CustomerProfile): Answers {
  const seats = p.seat_count ?? p.family_size ?? null;
  const usage = (p.usage_modes?.length ? p.usage_modes : p.usage ? [p.usage] : [])
    .map((u) => (u === 'urban' ? 'city' : u))
    .filter((u, i, all): u is UsageType => USAGE_OPTIONS.includes(u as UsageType) && all.indexOf(u) === i);
  return {
    usage,
    seats: seats == null ? null : seats <= 4 ? 4 : seats <= 5 ? 5 : 7,
    budget: p.budget_max_vnd == null ? null : nearestTier(p.budget_max_vnd, BUDGET_OPTIONS),
    daily: p.daily_distance_km == null
      ? null
      : DAILY_OPTIONS[DAILY_BAND_MAX.indexOf(nearestTier(p.daily_distance_km, DAILY_BAND_MAX))],
    priorities: (p.priorities ?? []).filter((x) => PRIORITY_OPTIONS.includes(x)).slice(0, MAX_PRIORITIES),
  };
}

/**
 * Only questions the customer actually answered in this run are sent, so a
 * re-run never overwrites a precise value (e.g. a 950M budget set in chat)
 * with the tier it was merely highlighted as.
 */
export function profileChanges(answers: Answers, touched: ReadonlySet<StepId>): Partial<CustomerProfile> {
  const out: Partial<CustomerProfile> = {};
  if (touched.has('usage') && answers.usage.length) {
    out.usage_modes = answers.usage;
    out.usage = answers.usage[0];
  }
  if (touched.has('seats') && answers.seats != null) out.seat_count = answers.seats;
  if (touched.has('budget') && answers.budget != null) out.budget_max_vnd = answers.budget;
  if (touched.has('daily') && answers.daily != null) out.daily_distance_km = answers.daily;
  if (touched.has('priorities') && answers.priorities.length) out.priorities = answers.priorities;
  return out;
}

/** Car on the studio turntable: a size illustration of what the answers point at. */
export type StageModel = 'vf3' | 'vf6' | 'vf7' | 'vf8' | 'vf9';

export function stageModelFor(answers: Answers): StageModel {
  const byBudget: Record<number, StageModel> = {
    350_000_000: 'vf3', 600_000_000: 'vf6', 900_000_000: 'vf7', 1_200_000_000: 'vf8', 2_000_000_000: 'vf9',
  };
  const fromBudget = answers.budget != null ? byBudget[answers.budget] : undefined;
  if (answers.seats === 4) return 'vf3';
  if (answers.seats === 7) return 'vf9';
  if (answers.seats === 5) {
    if (fromBudget === 'vf3') return 'vf6';
    if (fromBudget === 'vf9') return 'vf8';
    return fromBudget ?? 'vf7';
  }
  return fromBudget ?? 'vf8';
}

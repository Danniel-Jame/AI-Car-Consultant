/**
 * Part snapshot builder — grounded AI payload from verified Part-API
 * data only. Present/absent come exclusively from VERIFIED variant
 * availability; everything else counts as unverified. Unknown values
 * are never rendered as 0 / No / False by callers.
 */
import type { VehicleParts } from '../api/catalogApi';

export type PartEntry = VehicleParts['parts'][number];
export type PartSpecEntry = PartEntry['specs'][number];

export interface PartSnapshot {
  partId: string;
  partName: string;
  present: string[];
  absent: string[];
  unverifiedCount: number;
  specs: string[];
}

function formatSpec(s: PartSpecEntry): string | null {
  const value =
    s.value_numeric !== null && s.value_numeric !== undefined
      ? s.value_numeric.toLocaleString('vi-VN')
      : s.value_text ?? null;
  if (value === null || value === '') return null;
  const unit = s.unit ? ` ${s.unit}` : '';
  const std = s.measurement_standard ? ` (${s.measurement_standard})` : '';
  return `${s.field}: ${value}${unit}${std}`;
}

/** Build the grounded AI payload from verified API data only. */
export function buildPartSnapshot(part: PartEntry): PartSnapshot {
  const present: string[] = [];
  const absent: string[] = [];
  let unverifiedCount = 0;
  for (const f of part.features ?? []) {
    const status = String(
      (f as { verification_status?: string }).verification_status ?? 'MISSING',
    ).toUpperCase();
    const available = (f as { available?: boolean | null }).available;
    if (status === 'VERIFIED' && available === true) present.push(f.name);
    else if (status === 'VERIFIED' && available === false) absent.push(f.name);
    else unverifiedCount += 1;
  }
  const specs: string[] = [];
  for (const s of part.specs ?? []) {
    const line = formatSpec(s);
    if (line) specs.push(line);
  }
  return { partId: part.id, partName: part.name, present, absent, unverifiedCount, specs };
}

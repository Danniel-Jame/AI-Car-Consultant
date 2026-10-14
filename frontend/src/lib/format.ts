/**
 * Central presentation helpers — the ONLY place that attaches units.
 * UNKNOWN (null/undefined/'') renders as 'Chưa công bố', never 0.
 * Do not invent conversions; formatters only shape known semantics.
 */

export const UNKNOWN = 'Chưa có dữ liệu';

export function isKnown(v: unknown): boolean {
  return v !== null && v !== undefined && v !== '';
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

export function formatPriceVnd(v: unknown): string {
  const n = num(v);
  if (n === null) return UNKNOWN;
  if (n >= 1_000_000_000) {
    const rounded = Math.round((n / 1_000_000_000) * 10) / 10;
    return `${rounded.toLocaleString('vi-VN')} tỷ`;
  }
  return `${Math.round(n / 1_000_000).toLocaleString('vi-VN')} triệu`;
}

export function formatPricePair(min: unknown, max: unknown): string {
  const a = num(min);
  const b = num(max);
  if (a === null) return UNKNOWN;
  if (b === null || b === a) return formatPriceVnd(a);
  return `${formatPriceVnd(a)} — ${formatPriceVnd(b)}`;
}

export function formatDistanceKm(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Math.round(n).toLocaleString('vi-VN')} km`;
}

export function formatBatteryKwh(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Number(n.toFixed(2)).toLocaleString('vi-VN')} kWh`;
}

export function formatPowerKw(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Number(n.toFixed(1)).toLocaleString('vi-VN')} kW`;
}

export function formatTorqueNm(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Math.round(n).toLocaleString('vi-VN')} Nm`;
}

export function formatSeats(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Math.round(n)} chỗ`;
}

export function formatLengthMm(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Math.round(n).toLocaleString('vi-VN')} mm`;
}

export function formatWeightKg(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Math.round(n).toLocaleString('vi-VN')} kg`;
}

export function formatVolumeL(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Math.round(n).toLocaleString('vi-VN')} L`;
}

export function formatChargingMinutes(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${Math.round(n)} phút`;
}

export function formatPowerHp(v: unknown): string {
  const n = num(v);
  return n === null ? UNKNOWN : `≈ ${Math.round(n).toLocaleString('vi-VN')} mã lực`;
}

export function formatPercentage(v: unknown, digits = 1): string {
  const n = num(v);
  return n === null ? UNKNOWN : `${(n * 100).toFixed(digits)}%`;
}

/** Human-readable labels for backend enums (never raw snake_case). */
const USAGE_LABELS: Record<string, string> = {
  family: 'Gia đình',
  city: 'Đô thị',
  urban: 'Nội đô',
  long_distance: 'Đường dài',
  mixed: 'Đa dụng',
  weekend_trip: 'Cuối tuần',
};

const CHARGING_LABELS: Record<string, string> = {
  home: 'Sạc tại nhà',
  workplace: 'Sạc tại nơi làm việc',
  public_only: 'Chỉ trạm công cộng',
  home_and_workplace: 'Nhà + nơi làm việc',
};

export function usageLabel(v: string | null | undefined): string {
  if (!isKnown(v)) return UNKNOWN;
  return USAGE_LABELS[v as string] ?? (v as string);
}

export function chargingLabel(v: string | null | undefined): string {
  if (!isKnown(v)) return UNKNOWN;
  return CHARGING_LABELS[v as string] ?? (v as string);
}

type TFn = (key: string, opts?: Record<string, unknown>) => string;

/** Locale-aware wrappers — pass the `t` from useTranslation. */
export function usageLabelT(v: string | string[] | null | undefined, t: TFn): string {
  if (Array.isArray(v)) {
    const items = v.map((x) => usageLabelT(x, t)).filter(Boolean);
    return items.length > 0 ? items.join(', ') : t('profile.unknown');
  }
  if (!isKnown(v)) return t('profile.unknown');
  const key = v as string;
  return t(`usage.${key}`, { defaultValue: USAGE_LABELS[key] ?? key });
}

export function chargingLabelT(v: string | null | undefined, t: TFn): string {
  if (!isKnown(v)) return t('profile.unknown');
  const key = v as string;
  return t(`charging.${key}`, { defaultValue: CHARGING_LABELS[key] ?? key });
}

/** Vietnamese labels for catalog fact attributes (never raw snake_case). */
const FACT_LABELS: Record<string, string> = {
  list_price_vnd: 'Giá niêm yết',
  range_km: 'Tầm hoạt động',
  battery_capacity_kwh: 'Dung lượng pin',
  length_mm: 'Chiều dài',
  width_mm: 'Chiều rộng',
  height_mm: 'Chiều cao',
  wheelbase_mm: 'Chiều dài cơ sở',
  ground_clearance_mm: 'Khoảng sáng gầm',
  max_power_kw: 'Công suất tối đa',
  max_power_hp_derived: 'Công suất (mã lực, xấp xỉ)',
  max_torque_nm: 'Mô-men xoắn cực đại',
  ac_max_kw: 'Sạc AC tối đa',
  dc_max_kw: 'Sạc DC tối đa',
  fast_charge_10_70_min: 'Sạc nhanh 10→70%',
  cargo_capacity_l: 'Khoang hành lý',
  curb_weight_kg: 'Khối lượng không tải',
};

export function factLabel(attribute: string): string {
  return FACT_LABELS[attribute] ?? attribute;
}

/** Format a catalog fact value using its own unit (no invented conversion). */
export function formatFactValue(attribute: string, value: number | string | null | undefined, unit?: string | null): string {
  if (!isKnown(value)) return UNKNOWN;
  switch (attribute) {
    case 'list_price_vnd':
      return formatPriceVnd(value);
    case 'battery_capacity_kwh':
      return formatBatteryKwh(value);
    case 'range_km':
      return formatDistanceKm(value);
    case 'max_power_kw':
    case 'ac_max_kw':
    case 'dc_max_kw':
      return formatPowerKw(value);
    case 'max_power_hp_derived':
      return formatPowerHp(value);
    case 'max_torque_nm':
      return formatTorqueNm(value);
    case 'fast_charge_10_70_min':
      return formatChargingMinutes(value);
    case 'cargo_capacity_l':
      return formatVolumeL(value);
    case 'curb_weight_kg':
      return formatWeightKg(value);
    case 'length_mm':
    case 'width_mm':
    case 'height_mm':
    case 'wheelbase_mm':
    case 'ground_clearance_mm':
      return formatLengthMm(value);
    default: {
      if (typeof value === 'number') return `${value.toLocaleString('vi-VN')}${unit ? ` ${unit}` : ''}`;
      return `${value}${unit ? ` ${unit}` : ''}`;
    }
  }
}

/** Short, readable request code: the last six characters of a lead id (`#E2FDF3`); staff keep the full id. */
export function shortRequestCode(id: string): string {
  return `#${id.slice(-6).toUpperCase()}`;
}

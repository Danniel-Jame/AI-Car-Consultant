/**
 * Central presentation helpers — the ONLY place that attaches units.
 * UNKNOWN (null/undefined/'') renders as 'Chưa công bố', never 0.
 * Do not invent conversions; formatters only shape known semantics.
 *
 * Bilingual: every formatter accepts an optional `lang` ('vi' | 'en',
 * defaults to 'vi' so existing call sites keep Vietnamese). Components that
 * render in the current UI language should pass `i18n.language` (or
 * `t` wrappers below) so EN mode shows "VND 900M", "5 seats", "12 min"
 * with en-US grouping instead of Vietnamese units.
 */

export type UILang = 'vi' | 'en';

export function toUILang(v: unknown): UILang {
  return typeof v === 'string' && v.toLowerCase().startsWith('en') ? 'en' : 'vi';
}

function localeOf(lang: UILang): string {
  return lang === 'en' ? 'en-US' : 'vi-VN';
}

export const UNKNOWN = 'Chưa có dữ liệu';

export function unknownLabel(lang: UILang = 'vi'): string {
  return lang === 'en' ? 'Not announced' : UNKNOWN;
}

export function isKnown(v: unknown): boolean {
  return v !== null && v !== undefined && v !== '';
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

export function formatPriceVnd(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  if (n === null) return unknownLabel(lang);
  const loc = localeOf(lang);
  if (n >= 1_000_000_000) {
    const rounded = Math.round((n / 1_000_000_000) * 10) / 10;
    return lang === 'en'
      ? `VND ${rounded.toLocaleString('en-US')}B`
      : `${rounded.toLocaleString(loc)} tỷ`;
  }
  return lang === 'en'
    ? `VND ${Math.round(n / 1_000_000).toLocaleString('en-US')}M`
    : `${Math.round(n / 1_000_000).toLocaleString(loc)} triệu`;
}

export function formatPricePair(min: unknown, max: unknown, lang: UILang = 'vi'): string {
  const a = num(min);
  const b = num(max);
  if (a === null) return unknownLabel(lang);
  if (b === null || b === a) return formatPriceVnd(a, lang);
  return `${formatPriceVnd(a, lang)} — ${formatPriceVnd(b, lang)}`;
}

export function formatDistanceKm(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  return n === null ? unknownLabel(lang) : `${Math.round(n).toLocaleString(localeOf(lang))} km`;
}

export function formatBatteryKwh(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  return n === null ? unknownLabel(lang) : `${Number(n.toFixed(2)).toLocaleString(localeOf(lang))} kWh`;
}

export function formatPowerKw(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  return n === null ? unknownLabel(lang) : `${Number(n.toFixed(1)).toLocaleString(localeOf(lang))} kW`;
}

export function formatTorqueNm(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  return n === null ? unknownLabel(lang) : `${Math.round(n).toLocaleString(localeOf(lang))} Nm`;
}

export function formatSeats(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  if (n === null) return unknownLabel(lang);
  return lang === 'en' ? `${Math.round(n)} seats` : `${Math.round(n)} chỗ`;
}

export function formatLengthMm(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  return n === null ? unknownLabel(lang) : `${Math.round(n).toLocaleString(localeOf(lang))} mm`;
}

export function formatWeightKg(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  return n === null ? unknownLabel(lang) : `${Math.round(n).toLocaleString(localeOf(lang))} kg`;
}

export function formatVolumeL(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  return n === null ? unknownLabel(lang) : `${Math.round(n).toLocaleString(localeOf(lang))} L`;
}

export function formatChargingMinutes(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  if (n === null) return unknownLabel(lang);
  return lang === 'en' ? `${Math.round(n)} min` : `${Math.round(n)} phút`;
}

export function formatPowerHp(v: unknown, lang: UILang = 'vi'): string {
  const n = num(v);
  if (n === null) return unknownLabel(lang);
  return lang === 'en'
    ? `≈ ${Math.round(n).toLocaleString('en-US')} hp`
    : `≈ ${Math.round(n).toLocaleString(localeOf(lang))} mã lực`;
}

export function formatPercentage(v: unknown, digits = 1, lang: UILang = 'vi'): string {
  const n = num(v);
  return n === null ? unknownLabel(lang) : `${(n * 100).toFixed(digits)}%`;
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

/** i18n-aware fact label — prefers the `fact.*` dictionary, falls back to Vietnamese. */
export function factLabelT(attribute: string, t: TFn): string {
  return t(`fact.${attribute}`, { defaultValue: FACT_LABELS[attribute] ?? attribute });
}

/** Format a catalog fact value using its own unit (no invented conversion). */
export function formatFactValue(attribute: string, value: number | string | null | undefined, unit?: string | null, lang: UILang = 'vi'): string {
  if (!isKnown(value)) return unknownLabel(lang);
  switch (attribute) {
    case 'list_price_vnd':
      return formatPriceVnd(value, lang);
    case 'battery_capacity_kwh':
      return formatBatteryKwh(value, lang);
    case 'range_km':
      return formatDistanceKm(value, lang);
    case 'max_power_kw':
    case 'ac_max_kw':
    case 'dc_max_kw':
      return formatPowerKw(value, lang);
    case 'max_power_hp_derived':
      return formatPowerHp(value, lang);
    case 'max_torque_nm':
      return formatTorqueNm(value, lang);
    case 'fast_charge_10_70_min':
      return formatChargingMinutes(value, lang);
    case 'cargo_capacity_l':
      return formatVolumeL(value, lang);
    case 'curb_weight_kg':
      return formatWeightKg(value, lang);
    case 'length_mm':
    case 'width_mm':
    case 'height_mm':
    case 'wheelbase_mm':
    case 'ground_clearance_mm':
      return formatLengthMm(value, lang);
    default: {
      if (typeof value === 'number') return `${value.toLocaleString(localeOf(lang))}${unit ? ` ${unit}` : ''}`;
      return `${value}${unit ? ` ${unit}` : ''}`;
    }
  }
}

/** Short, readable request code: the last six characters of a lead id (`#E2FDF3`); staff keep the full id. */
export function shortRequestCode(id: string): string {
  return `#${id.slice(-6).toUpperCase()}`;
}

/**
 * Vietnamese presentation labels for backend catalog taxonomies.
 * Backend codes/slugs stay the source of truth; this module only maps
 * them to display strings (feature names already arrive in Vietnamese).
 *
 * Bilingual: `*Vi` helpers keep Vietnamese fallbacks; `*T` wrappers take the
 * `t` from useTranslation and prefer the `bodyType.*` / `featCat.*` / `usage.*`
 * dictionaries so EN mode never leaks Vietnamese.
 */

const BODY_TYPE_VI: Record<string, string> = {
  MiniCar: 'Xe cỡ nhỏ',
  SUV: 'SUV',
  Crossover: 'Crossover',
  Sedan: 'Sedan',
  Hatchback: 'Hatchback',
  MPV: 'MPV',
  Van: 'Xe van',
  Pickup: 'Bán tải',
  Coupe: 'Coupe',
  Convertible: 'Mui trần',
  Wagon: 'Wagon',
};

const FEATURE_CATEGORY_VI: Record<string, string> = {
  safety: 'An toàn',
  adas: 'Hỗ trợ lái',
  comfort: 'Tiện nghi',
  powertrain: 'Vận hành',
  entertainment: 'Giải trí',
  infotainment: 'Giải trí',
  chassis: 'Khung gầm',
  connectivity: 'Kết nối',
  exterior: 'Ngoại thất',
  interior: 'Nội thất',
  unclassified: 'Chung',
};

export function bodyTypeVi(code: string): string {
  return BODY_TYPE_VI[code] ?? code;
}

type TFn = (key: string, opts?: Record<string, unknown>) => string;

export function bodyTypeT(code: string, t: TFn): string {
  return t(`bodyType.${code}`, { defaultValue: BODY_TYPE_VI[code] ?? code });
}

export function featureCategoryVi(slug: string): string {
  return FEATURE_CATEGORY_VI[slug] ?? slug;
}

export function featureCategoryT(slug: string, t: TFn): string {
  return t(`featCat.${slug}`, { defaultValue: FEATURE_CATEGORY_VI[slug] ?? slug });
}

const USAGE_LABELS: Record<string, string> = {
  city: 'Đi phố',
  urban: 'Đi phố',
  family: 'Gia đình',
  long_distance: 'Đường dài',
  mixed: 'Phố & đường dài',
  weekend_trip: 'Du lịch cuối tuần',
};

/** Customer-facing label for a usage mode code from the needs profile. */
export function usageLabel(code: string): string {
  return USAGE_LABELS[code] ?? code;
}

/** i18n-aware usage label — prefers `usage.*`, falls back to Vietnamese. */
export function usageLabelT(code: string, t: TFn): string {
  return t(`usage.${code}`, { defaultValue: USAGE_LABELS[code] ?? code });
}

/**
 * Vietnamese presentation labels for backend catalog taxonomies.
 * Backend codes/slugs stay the source of truth; this module only maps
 * them to display strings (feature names already arrive in Vietnamese).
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

export function featureCategoryVi(slug: string): string {
  return FEATURE_CATEGORY_VI[slug] ?? slug;
}

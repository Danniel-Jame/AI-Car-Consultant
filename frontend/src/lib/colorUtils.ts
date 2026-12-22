import type { VehicleColor } from '../types/api';

export const ROOF_VARIANT_TO_BASE: Record<string, string> = {
  // Minio Green
  minio_green_solar_ruby_body_infinity_blanc_roof: 'minio_green_solar_ruby',
  minio_green_rose_metallic_body_desat_silver_roof: 'minio_green_rose_metallic',
  minio_green_rose_metallic_body_aqua_blue_roof: 'minio_green_rose_metallic',
  minio_green_tropical_jade_body_desat_silver_roof: 'minio_green_tropical_jade',
  minio_green_tropical_jade_body_summer_yellow_roof: 'minio_green_tropical_jade',
  minio_green_jet_black_body_summer_yellow_roof: 'minio_green_jet_black',
  minio_green_desat_silver_body_jet_black_roof: 'minio_green_desat_silver',

  // VF 8 All New
  vf8an_solar_ruby_black_roof: 'vf8an_solar_ruby',
  vf8an_vitality_orange_black_roof: 'vf8an_vitality_orange',
  vf8an_vitality_orange_white_roof: 'vf8an_vitality_orange',
  vf8an_starburst_blue_white_roof: 'vf8an_starburst_blue',
  vf8an_mysterioso_purple_gray_roof: 'vf8an_mysterioso_purple',
  vf8an_jet_black_gray_roof: 'vf8an_jet_black',

  // VF 5
  vf5_summer_yellow_body_jet_black_roof: 'vf5_summer_yellow_body_jet_black_roof',
  vf5_sky_blue_infinity_blanc_roof: 'vf5_sky_blue_infinity_blanc_roof',
};

export function getBaseColorMapping(
  colorId: string,
  colorName: string,
): { baseId: string; cleanName: string; isRoofVariant: boolean } {
  // Explicit mappings for Minio Green
  if (colorId === 'minio_green_solar_ruby_body_infinity_blanc_roof') {
    return { baseId: 'minio_green_solar_ruby', cleanName: 'Solar Ruby', isRoofVariant: true };
  }
  if (
    colorId === 'minio_green_rose_metallic_body_desat_silver_roof' ||
    colorId === 'minio_green_rose_metallic_body_aqua_blue_roof'
  ) {
    return { baseId: 'minio_green_rose_metallic', cleanName: 'Rose Metallic', isRoofVariant: true };
  }
  if (
    colorId === 'minio_green_tropical_jade_body_desat_silver_roof' ||
    colorId === 'minio_green_tropical_jade_body_summer_yellow_roof'
  ) {
    return { baseId: 'minio_green_tropical_jade', cleanName: 'Tropical Jade', isRoofVariant: true };
  }
  if (colorId === 'minio_green_jet_black_body_summer_yellow_roof') {
    return { baseId: 'minio_green_jet_black', cleanName: 'Jet Black', isRoofVariant: true };
  }
  if (colorId === 'minio_green_desat_silver_body_jet_black_roof' || colorId === 'minio_green_desat_silver') {
    return { baseId: 'minio_green_desat_silver', cleanName: 'Desat Silver', isRoofVariant: false };
  }

  // Explicit mappings for VF 8 All New
  if (colorId === 'vf8an_solar_ruby_black_roof') {
    return { baseId: 'vf8an_solar_ruby', cleanName: 'Solar Ruby', isRoofVariant: true };
  }
  if (colorId === 'vf8an_vitality_orange_black_roof' || colorId === 'vf8an_vitality_orange_white_roof') {
    return { baseId: 'vf8an_vitality_orange', cleanName: 'Vitality Orange', isRoofVariant: true };
  }
  if (colorId === 'vf8an_starburst_blue_white_roof') {
    return { baseId: 'vf8an_starburst_blue', cleanName: 'Starburst Blue', isRoofVariant: true };
  }
  if (colorId === 'vf8an_mysterioso_purple_gray_roof') {
    return { baseId: 'vf8an_mysterioso_purple', cleanName: 'Mysterioso Purple', isRoofVariant: true };
  }
  if (colorId === 'vf8an_jet_black_gray_roof') {
    return { baseId: 'vf8an_jet_black', cleanName: 'Jet Black', isRoofVariant: true };
  }

  // Explicit mappings for VF 5
  if (colorId === 'vf5_summer_yellow_body_jet_black_roof') {
    return { baseId: 'vf5_summer_yellow_body_jet_black_roof', cleanName: 'Summer Yellow', isRoofVariant: false };
  }
  if (colorId === 'vf5_sky_blue_infinity_blanc_roof') {
    return { baseId: 'vf5_sky_blue_infinity_blanc_roof', cleanName: 'Sky Blue', isRoofVariant: false };
  }

  // Generic heuristic for 2-tone roof naming patterns across any other vehicles
  if (colorName.includes(' Body - ') || / - [A-Za-z0-9 ]+ Roof$/i.test(colorName)) {
    const clean = colorName.replace(/ Body\s*-.*$/i, '').replace(/\s*-[^-\n]*Roof$/i, '').trim();
    const isVariant = /_roof$/i.test(colorId) || colorId.includes('_body_');
    return { baseId: colorId, cleanName: clean, isRoofVariant: isVariant };
  }

  return { baseId: colorId, cleanName: colorName, isRoofVariant: false };
}

/**
 * Consolidates exterior color variants into their base colors to avoid cluttered cards,
 * while preserving access to roof variations within the base color gallery.
 */
export function consolidateColors(rawColors: VehicleColor[], preservePaintCombinations = false): VehicleColor[] {
  if (preservePaintCombinations) {
    return [...new Map(rawColors.map(color => [color.id, color])).values()];
  }
  const result: VehicleColor[] = [];
  const baseMap = new Map<string, number>();

  for (const c of rawColors) {
    const { baseId, cleanName, isRoofVariant } = getBaseColorMapping(c.id, c.name);

    if (baseMap.has(baseId)) {
      // Base color already present: if this was a standalone card and the existing one
      // didn't have an image but this one does, update it.
      const index = baseMap.get(baseId)!;
      if (!result[index].image_url && c.image_url) {
        result[index] = { ...result[index], image_url: c.image_url };
      }
      continue;
    }

    if (isRoofVariant) {
      // If the base color hasn't been added yet, add it with the base ID and clean name
      const entry: VehicleColor = {
        ...c,
        id: baseId,
        name: cleanName,
      };
      baseMap.set(baseId, result.length);
      result.push(entry);
    } else {
      const entry: VehicleColor = {
        ...c,
        id: baseId,
        name: cleanName,
      };
      baseMap.set(baseId, result.length);
      result.push(entry);
    }
  }

  return result;
}

export const MONO_ROOF_VI = 'Đồng màu thân xe';
export const MONO_ROOF_EN = 'Same as body';

export function getRoofLabel(colorName: string, lang: 'vi' | 'en' = 'vi'): string {
  const match = colorName.match(/(?:Body\s*-\s*|\s*-\s*)(.*?)\s*Roof/i);
  if (match) {
    const roofName = match[1].trim();
    return lang === 'en' ? `${roofName} roof` : `Nóc ${roofName}`;
  }
  return lang === 'en' ? MONO_ROOF_EN : MONO_ROOF_VI;
}

export interface ColorCombination {
  id: string;
  name: string;
  roofLabel: string;
  image_url: string | null;
  hex?: string | null;
}

export interface ColorGroup {
  baseId: string;
  baseName: string;
  swatchImage: string | null;
  combinations: ColorCombination[];
}

export function groupColors(rawColors: VehicleColor[]): ColorGroup[] {
  const groups = new Map<string, ColorGroup>();

  for (const c of rawColors) {
    const { baseId, cleanName } = getBaseColorMapping(c.id, c.name);
    let group = groups.get(baseId);
    if (!group) {
      group = {
        baseId,
        baseName: cleanName,
        swatchImage: c.image_url ?? null,
        combinations: [],
      };
      groups.set(baseId, group);
    }
    if (!group.swatchImage && c.image_url) {
      group.swatchImage = c.image_url;
    }

    group.combinations.push({
      id: c.id,
      name: c.name,
      roofLabel: getRoofLabel(c.name),
      image_url: c.image_url ?? null,
      hex: c.hex,
    });
  }

  // Sort combinations inside each group so that monotone ("Đồng màu thân xe") is first
  for (const group of groups.values()) {
    group.combinations.sort((a, b) => {
      const aMono = a.roofLabel === MONO_ROOF_VI || a.roofLabel === MONO_ROOF_EN;
      const bMono = b.roofLabel === MONO_ROOF_VI || b.roofLabel === MONO_ROOF_EN;
      if (aMono && !bMono) return -1;
      if (!aMono && bMono) return 1;
      return a.name.localeCompare(b.name, 'vi');
    });
  }

  return Array.from(groups.values());
}

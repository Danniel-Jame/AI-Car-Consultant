/** Approximate chip tints for VinFast paint names, used when a paint has no photo. */
const TINTS: Array<[RegExp, string]> = [
  [/infinity blanc|brahminy white|platinum white|trắng/i, '#f1f1ee'],
  [/jet black|imperial black|presidential black|đen/i, '#17181b'],
  [/zenith grey|neptune grey|stealth gr[ae]y|xám/i, '#6c6f73'],
  [/desat silver|armor silver|bạc/i, '#b9bdc1'],
  [/solar ruby|crimson|đỏ/i, '#b8202d'],
  [/summer yellow|yellow|vàng/i, '#f0c33a'],
  [/sky blue|aqua/i, '#86c6e4'],
  [/vinfast blue|starburst blue/i, '#1f5fbf'],
  [/deep ocean|moonlit ocean/i, '#1d3550'],
  [/rose|pink|hồng/i, '#e4b9c9'],
  [/urban mint|tropical jade|mint/i, '#a3c3aa'],
  [/ivy green/i, '#2f4a3a'],
  [/sunset orange|vitality orange|orange|cam/i, '#d9652b'],
  [/mysterioso purple|purple|tím/i, '#5a2a52'],
  [/be pebble|beige|be /i, '#d8c3a0'],
  [/brown|nâu/i, '#5a4234'],
];

export function paintTint(name: string): string {
  return TINTS.find(([pattern]) => pattern.test(name))?.[1] ?? '#9aa0a6';
}

// Mercedes-AMG Vietnam market paint colors (exterior)
export interface MercedesAMGPaint {
  id: string;
  label: string;
  vietnamese: string;
  hex: string;
  finish: 'solid' | 'metallic' | 'matte';
  price: number;
}

const MERCEDES_AMG_PAINTS_DATA: Record<string, MercedesAMGPaint> = {
  'obsidian-black': {
    id: 'obsidian-black',
    label: 'Obsidian Black',
    vietnamese: 'Đen Obsidian',
    hex: '#0d0d0d',
    finish: 'metallic',
    price: 0,
  },
  'polar-white': {
    id: 'polar-white',
    label: 'Polar White',
    vietnamese: 'Trắng Polar',
    hex: '#f5f5f0',
    finish: 'solid',
    price: 0,
  },
  'diamond-white': {
    id: 'diamond-white',
    label: 'Diamond White Bright',
    vietnamese: 'Trắng Diamond Bright',
    hex: '#fafafa',
    finish: 'metallic',
    price: 8500000,
  },
  'selenite-grey': {
    id: 'selenite-grey',
    label: 'Selenite Grey Magno',
    vietnamese: 'Xám Selenite Magno',
    hex: '#7a7f83',
    finish: 'matte',
    price: 12000000,
  },
  'graphite-grey': {
    id: 'graphite-grey',
    label: 'Graphite Grey Metallic',
    vietnamese: 'Xám Graphite Metallic',
    hex: '#4a4e52',
    finish: 'metallic',
    price: 8500000,
  },
  'iridium-silver': {
    id: 'iridium-silver',
    label: 'Iridium Silver Metallic',
    vietnamese: 'Bạc Iridium Metallic',
    hex: '#9a9ea3',
    finish: 'metallic',
    price: 8500000,
  },
  'high-tech-silver': {
    id: 'high-tech-silver',
    label: 'Hightech Silver Metallic',
    vietnamese: 'Bạc Hightech Metallic',
    hex: '#b8bcbf',
    finish: 'metallic',
    price: 8500000,
  },
  'patagonia-red': {
    id: 'patagonia-red',
    label: 'Patagonia Red Metallic',
    vietnamese: 'Đỏ Patagonia Metallic',
    hex: '#8b1a1a',
    finish: 'metallic',
    price: 8500000,
  },
  'hyacinth-red': {
    id: 'hyacinth-red',
    label: 'Hyacinth Red Metallic',
    vietnamese: 'Đỏ Hyacinth Metallic',
    hex: '#a52a2a',
    finish: 'metallic',
    price: 8500000,
  },
  'spectral-blue': {
    id: 'spectral-blue',
    label: 'Spectral Blue Metallic',
    vietnamese: 'Xanh Spectral Metallic',
    hex: '#1a3a5c',
    finish: 'metallic',
    price: 8500000,
  },
  'mojave-silver': {
    id: 'mojave-silver',
    label: 'Mojave Silver Metallic',
    vietnamese: 'Bạc Mojave Metallic',
    hex: '#a8acb0',
    finish: 'metallic',
    price: 8500000,
  },
  'manufaktur-opalite-white': {
    id: 'manufaktur-opalite-white',
    label: 'MANUFAKTUR Opalite White Bright',
    vietnamese: 'Trắng Opalite Bright (MANUFAKTUR)',
    hex: '#f8f8f5',
    finish: 'metallic',
    price: 25000000,
  },
  'manufaktur-graphite-grey': {
    id: 'manufaktur-graphite-grey',
    label: 'MANUFAKTUR Graphite Grey Magno',
    vietnamese: 'Xám Graphite Magno (MANUFAKTUR)',
    hex: '#4a4e52',
    finish: 'matte',
    price: 25000000,
  },
  'manufaktur-spectral-blue': {
    id: 'manufaktur-spectral-blue',
    label: 'MANUFAKTUR Spectral Blue Magno',
    vietnamese: 'Xanh Spectral Magno (MANUFAKTUR)',
    hex: '#1a3a5c',
    finish: 'matte',
    price: 25000000,
  },
};

export type MercedesAMGPaintId = keyof typeof MERCEDES_AMG_PAINTS_DATA;

export const MERCEDES_AMG_PAINTS = MERCEDES_AMG_PAINTS_DATA as Record<string, MercedesAMGPaint>;

export function getPaintById(id: string): MercedesAMGPaint | undefined {
  return MERCEDES_AMG_PAINTS[id];
}

export function getAllPaints(): MercedesAMGPaint[] {
  return Object.values(MERCEDES_AMG_PAINTS_DATA);
}
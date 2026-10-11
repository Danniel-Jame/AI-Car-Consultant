// Mercedes-AMG Vietnam market interior upholsteries
export interface MercedesAMGUpholstery {
  id: string;
  label: string;
  vietnamese: string;
  material: string;
  primaryColor: string;
  secondaryColor: string;
  stitchingColor: string;
  seatPattern: string;
  dashboardTrim: string;
  doorTrim: string;
  price: number;
  features: string[];
}

const MERCEDES_AMG_UPHOLSTERIES_DATA: Record<string, MercedesAMGUpholstery> = {
  'black-nappa': {
    id: 'black-nappa',
    label: 'Black Nappa Leather',
    vietnamese: 'Da Nappa Đen',
    material: 'nappa-leather',
    primaryColor: '#1a1a1a',
    secondaryColor: '#2d2d2d',
    stitchingColor: '#ffffff',
    seatPattern: 'diamond-quilted',
    dashboardTrim: 'carbon-fibre',
    doorTrim: 'black-nappa',
    price: 0,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats'],
  },
  'black-red-nappa': {
    id: 'black-red-nappa',
    label: 'Black/Red Nappa Leather',
    vietnamese: 'Da Nappa Đen/Đỏ',
    material: 'nappa-leather',
    primaryColor: '#1a1a1a',
    secondaryColor: '#8b1a1a',
    stitchingColor: '#ff3333',
    seatPattern: 'diamond-quilted',
    dashboardTrim: 'carbon-fibre',
    doorTrim: 'black-red-nappa',
    price: 12000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats', 'Red contrast stitching'],
  },
  'black-grey-nappa': {
    id: 'black-grey-nappa',
    label: 'Black/Grey Nappa Leather',
    vietnamese: 'Da Nappa Đen/Xám',
    material: 'nappa-leather',
    primaryColor: '#1a1a1a',
    secondaryColor: '#4a4e52',
    stitchingColor: '#b8bcbf',
    seatPattern: 'diamond-quilted',
    dashboardTrim: 'carbon-fibre',
    doorTrim: 'black-grey-nappa',
    price: 12000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats', 'Grey contrast stitching'],
  },
  'macchiato-beige-nappa': {
    id: 'macchiato-beige-nappa',
    label: 'Macchiato Beige/Black Nappa Leather',
    vietnamese: 'Da Nappa Beige Macchiato/Đen',
    material: 'nappa-leather',
    primaryColor: '#d4c4b0',
    secondaryColor: '#1a1a1a',
    stitchingColor: '#8b7355',
    seatPattern: 'diamond-quilted',
    dashboardTrim: 'open-pore-walnut',
    doorTrim: 'macchiato-beige-nappa',
    price: 18000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats', 'Open-pore walnut trim'],
  },
  'classic-red-nappa': {
    id: 'classic-red-nappa',
    label: 'Classic Red/Black Nappa Leather',
    vietnamese: 'Da Nappa Đỏ Classic/Đen',
    material: 'nappa-leather',
    primaryColor: '#8b1a1a',
    secondaryColor: '#1a1a1a',
    stitchingColor: '#ff3333',
    seatPattern: 'diamond-quilted',
    dashboardTrim: 'carbon-fibre',
    doorTrim: 'classic-red-nappa',
    price: 22000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats', 'Red seat belts'],
  },
  'saddle-brown-nappa': {
    id: 'saddle-brown-nappa',
    label: 'Saddle Brown/Black Nappa Leather',
    vietnamese: 'Da Nappa Nâu Saddle/Đen',
    material: 'nappa-leather',
    primaryColor: '#6b4423',
    secondaryColor: '#1a1a1a',
    stitchingColor: '#c4a680',
    seatPattern: 'diamond-quilted',
    dashboardTrim: 'open-pore-walnut',
    doorTrim: 'saddle-brown-nappa',
    price: 18000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats', 'Open-pore walnut trim'],
  },
  'titan-grey-nappa': {
    id: 'titan-grey-nappa',
    label: 'Titan Grey/Black Nappa Leather',
    vietnamese: 'Da Nappa Xám Titan/Đen',
    material: 'nappa-leather',
    primaryColor: '#4a4e52',
    secondaryColor: '#1a1a1a',
    stitchingColor: '#b8bcbf',
    seatPattern: 'diamond-quilted',
    dashboardTrim: 'carbon-fibre',
    doorTrim: 'titan-grey-nappa',
    price: 12000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats'],
  },
  'pearl-white-nappa': {
    id: 'pearl-white-nappa',
    label: 'Pearl White/Black Nappa Leather',
    vietnamese: 'Da Nappa Trắng Pearl/Đen',
    material: 'nappa-leather',
    primaryColor: '#f5f5f0',
    secondaryColor: '#1a1a1a',
    stitchingColor: '#1a1a1a',
    seatPattern: 'diamond-quilted',
    dashboardTrim: 'piano-black',
    doorTrim: 'pearl-white-nappa',
    price: 22000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats', 'Piano black trim'],
  },
  'manufaktur-black-exclusive': {
    id: 'manufaktur-black-exclusive',
    label: 'MANUFAKTUR Black Exclusive Nappa Leather',
    vietnamese: 'Da Nappa Đen Exclusive (MANUFAKTUR)',
    material: 'nappa-leather-exclusive',
    primaryColor: '#0d0d0d',
    secondaryColor: '#1a1a1a',
    stitchingColor: '#ffd700',
    seatPattern: 'exclusive-diamond',
    dashboardTrim: 'manufaktur-carbon',
    doorTrim: 'manufaktur-black-exclusive',
    price: 45000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats', 'Gold contrast stitching', 'MANUFAKTUR badge'],
  },
  'manufaktur-two-tone': {
    id: 'manufaktur-two-tone',
    label: 'MANUFAKTUR Two-Tone Nappa Leather',
    vietnamese: 'Da Nappa Hai Tông (MANUFAKTUR)',
    material: 'nappa-leather-exclusive',
    primaryColor: '#d4c4b0',
    secondaryColor: '#0d0d0d',
    stitchingColor: '#8b7355',
    seatPattern: 'exclusive-diamond',
    dashboardTrim: 'manufaktur-open-pore',
    doorTrim: 'manufaktur-two-tone',
    price: 52000000,
    features: ['AMG performance seats', 'Heated front seats', 'Ventilated front seats', 'Custom stitching pattern', 'MANUFAKTUR badge'],
  },
};

export type MercedesAMGUpholsteryId = keyof typeof MERCEDES_AMG_UPHOLSTERIES_DATA;

export const MERCEDES_AMG_UPHOLSTERIES = MERCEDES_AMG_UPHOLSTERIES_DATA as Record<string, MercedesAMGUpholstery>;

export function getUpholsteryById(id: string): MercedesAMGUpholstery | undefined {
  return MERCEDES_AMG_UPHOLSTERIES[id];
}

export function getAllUpholsteries(): MercedesAMGUpholstery[] {
  return Object.values(MERCEDES_AMG_UPHOLSTERIES_DATA);
}

export function formatPriceVND(price: number): string {
  if (price === 0) return 'Tiêu chuẩn';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(price);
}
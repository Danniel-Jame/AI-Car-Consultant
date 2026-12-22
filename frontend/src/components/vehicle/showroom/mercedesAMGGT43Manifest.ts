// Mercedes-AMG GT 43 4MATIC+ (Vietnam market) - Spin Manifest Placeholder
// NOTE: This is a placeholder structure. Actual 36-frame sequences per color
// need to be sourced from Mercedes media assets (evaluation only).
// Frame naming convention: /vehicles/mercedes-amg-gt43/spin/{colorId}/frame_{00-35}.webp

import type { SpinManifest } from './mercedesSpin';

export const mercedesAMGGT43Manifest: SpinManifest = {
  vehicleId: 'mercedes-amg-gt43',
  vehicleName: 'Mercedes-AMG GT 43 4MATIC+',
  modelCode: 'X290',
  frameCount: 36,
  angleStep: 10,
  colors: [
    {
      id: 'obsidian-black',
      name: 'Obsidian Black',
      label: 'Đen Obsidian',
      hex: '#0d0d0d',
      finish: 'metallic',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/obsidian-black/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/obsidian-black.webp',
    },
    {
      id: 'polar-white',
      name: 'Polar White',
      label: 'Trắng Polar',
      hex: '#f5f5f0',
      finish: 'solid',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/polar-white/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/polar-white.webp',
    },
    {
      id: 'diamond-white',
      name: 'Diamond White Bright',
      label: 'Trắng Diamond Bright',
      hex: '#fafafa',
      finish: 'metallic',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/diamond-white/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/diamond-white.webp',
    },
    {
      id: 'selenite-grey',
      name: 'Selenite Grey Magno',
      label: 'Xám Selenite Magno',
      hex: '#7a7f83',
      finish: 'matte',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/selenite-grey/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/selenite-grey.webp',
    },
    {
      id: 'graphite-grey',
      name: 'Graphite Grey Metallic',
      label: 'Xám Graphite Metallic',
      hex: '#4a4e52',
      finish: 'metallic',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/graphite-grey/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/graphite-grey.webp',
    },
    {
      id: 'iridium-silver',
      name: 'Iridium Silver Metallic',
      label: 'Bạc Iridium Metallic',
      hex: '#9a9ea3',
      finish: 'metallic',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/iridium-silver/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/iridium-silver.webp',
    },
    {
      id: 'patagonia-red',
      name: 'Patagonia Red Metallic',
      label: 'Đỏ Patagonia Metallic',
      hex: '#8b1a1a',
      finish: 'metallic',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/patagonia-red/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/patagonia-red.webp',
    },
    {
      id: 'spectral-blue',
      name: 'Spectral Blue Metallic',
      label: 'Xanh Spectral Metallic',
      hex: '#1a3a5c',
      finish: 'metallic',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/spectral-blue/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/spectral-blue.webp',
    },
    {
      id: 'manufaktur-opalite-white',
      name: 'MANUFAKTUR Opalite White Bright',
      label: 'Trắng Opalite Bright (MANUFAKTUR)',
      hex: '#f8f8f5',
      finish: 'metallic',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/manufaktur-opalite-white/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/manufaktur-opalite-white.webp',
    },
    {
      id: 'manufaktur-spectral-blue',
      name: 'MANUFAKTUR Spectral Blue Magno',
      label: 'Xanh Spectral Magno (MANUFAKTUR)',
      hex: '#1a3a5c',
      finish: 'matte',
      frames: Array.from({ length: 36 }, (_, i) =>
        `/vehicles/mercedes-amg-gt43/spin/manufaktur-spectral-blue/frame_${String(i).padStart(2, '0')}.webp`
      ),
      poster: '/vehicles/mercedes-amg-gt43/poster/manufaktur-spectral-blue.webp',
    },
  ],
  interior: {
    cabinImage: '/vehicles/mercedes-amg-gt43/interior/cabin.webp',
    upholsteryImages: {
      'black-nappa': '/vehicles/mercedes-amg-gt43/interior/upholstery/black-nappa.webp',
      'black-red-nappa': '/vehicles/mercedes-amg-gt43/interior/upholstery/black-red-nappa.webp',
      'black-grey-nappa': '/vehicles/mercedes-amg-gt43/interior/upholstery/black-grey-nappa.webp',
      'macchiato-beige-nappa': '/vehicles/mercedes-amg-gt43/interior/upholstery/macchiato-beige-nappa.webp',
      'classic-red-nappa': '/vehicles/mercedes-amg-gt43/interior/upholstery/classic-red-nappa.webp',
      'saddle-brown-nappa': '/vehicles/mercedes-amg-gt43/interior/upholstery/saddle-brown-nappa.webp',
      'titan-grey-nappa': '/vehicles/mercedes-amg-gt43/interior/upholstery/titan-grey-nappa.webp',
      'pearl-white-nappa': '/vehicles/mercedes-amg-gt43/interior/upholstery/pearl-white-nappa.webp',
      'manufaktur-black-exclusive': '/vehicles/mercedes-amg-gt43/interior/upholstery/manufaktur-black-exclusive.webp',
      'manufaktur-two-tone': '/vehicles/mercedes-amg-gt43/interior/upholstery/manufaktur-two-tone.webp',
    },
  },
};
/**
 * Photographs for the onboarding stage: one scene per question, and the car the
 * answers point at for the finish. All are full-resolution shots already in
 * public/vehicles/crawl.
 */
import type { StageModel, StepId } from './steps';

export interface Scene {
  src: string;
  /** Model pictured, shown as a small tag on the photo. */
  model: string;
  /** CSS object-position keeping the car in frame on a tall panel. */
  focus: string;
}

const PHOTO = '/vehicles/crawl';

/** Each question gets a scene that fits it: the city, the family, the showroom, the open road, the cabin. */
export const SCREEN_SCENES: Record<'welcome' | StepId, Scene> = {
  welcome: { src: `${PHOTO}/vf9/exterior-reviewed-20261008-1.webp`, model: 'VF 9', focus: '46% 60%' },
  usage: { src: `${PHOTO}/vf8/vf8_lai_xe_do_thi_do.webp`, model: 'VF 8', focus: '52% 62%' },
  seats: { src: `${PHOTO}/vf_mpv7/vf_mpv_7_trang_banner_gia_dinh.webp`, model: 'VF MPV 7', focus: '60% 70%' },
  budget: { src: `${PHOTO}/vf8/vf_8_the_he_moi_xanh_phoi_vang_dong_showroom_goc_truoc.webp`, model: 'VF 8', focus: '45% 55%' },
  daily: { src: `${PHOTO}/vf9/exterior-reviewed-20261008-4.webp`, model: 'VF 9', focus: '56% 60%' },
  priorities: { src: `${PHOTO}/vf9/interior-20261007-1.webp`, model: 'VF 9', focus: '45% 50%' },
};

/** The finish: the car the answers point at, with its real body length. */
export const MODEL_SCENES: Record<StageModel, Scene & { lengthMm: number }> = {
  vf3: { src: `${PHOTO}/vf3/exterior-reviewed-20261008-2.webp`, model: 'VF 3', focus: '42% 62%', lengthMm: 3190 },
  vf6: { src: `${PHOTO}/vf6/exterior-reviewed-20261008-2.webp`, model: 'VF 6', focus: '75% 65%', lengthMm: 4238 },
  vf7: { src: `${PHOTO}/vf7/exterior-reviewed-20261008-1.webp`, model: 'VF 7', focus: '50% 62%', lengthMm: 4545 },
  vf8: { src: `${PHOTO}/vf8/vf_8_do_ngoai_canh_goc_truoc.webp`, model: 'VF 8', focus: '50% 60%', lengthMm: 4750 },
  vf9: { src: `${PHOTO}/vf9/exterior-reviewed-20261008-3.webp`, model: 'VF 9', focus: '55% 62%', lengthMm: 5118 },
};

const preloaded = new Set<string>();
export function preloadScene(scene: Scene) {
  if (preloaded.has(scene.src)) return;
  preloaded.add(scene.src);
  const img = new Image();
  img.decoding = 'async';
  img.src = scene.src;
}

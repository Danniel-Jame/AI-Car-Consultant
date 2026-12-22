/**
 * Curated high-resolution lifestyle / editorial banners for each vehicle model.
 * One wide, real photograph of the vehicle itself per model for the full-bleed test-drive CTA.
 * Reviewed 2026-10-11: no close-ups, cut-outs, posters with text, or other models.
 */

export const VEHICLE_HERO_BANNERS: Record<string, string> = {
  vf3: '/vehicles/crawl/vf3/exterior-reviewed-20261008-3.webp',
  vf5: '/vehicles/crawl/vf5/vf5_editorial_banner.webp',
  vf6: '/vehicles/crawl/vf6/vf_6_xanh_duong_banner_chuyen_dong.webp',
  vf7: '/vehicles/crawl/vf7/vf7_bottom_banner.webp',
  vf8: '/vehicles/crawl/vf8/vf8_bottom_banner.webp',
  vf8_all_new: '/vehicles/crawl/vf8_all_new/vf8an_white_banner.webp',
  vf9: '/vehicles/crawl/vf9/vf_9_xam_banner_chuyen_dong.webp',
  ecvan: '/vehicles/crawl/ecvan/ec_van_cam_ngoai_that_do_thi.webp',
  vf2: '/vehicles/crawl/vf2/exterior-reviewed-20261008-5.webp',
  vf_mpv7: '/vehicles/crawl/vf_mpv7/vf_mpv_7_trang_banner_gia_dinh.webp',
  minio_green: '/vehicles/crawl/minio_green/exterior-reviewed-20261008-1.webp',
  herio_green: '/vehicles/crawl/herio_green/herio_green_editorial_banner.webp',
  nerio_green: '/vehicles/crawl/nerio_green/nerio_green_trang_bac_studio_goc_truoc.webp',
  limo_green: '/vehicles/crawl/limo_green/exterior-reviewed-20261008-3.webp',
  vfe34: '/vehicles/crawl/vfe34/vf_e34_trang_ngoai_canh_goc_truoc.webp',
  lac_hong_800s: '/vehicles/crawl/lac_hong_800s/lac_hong_800s_xanh_navy_goc_truoc.webp',
  lac_hong_900s: '/vehicles/crawl/lac_hong_900s/lac_hong_900s_vang_champagne_goc_truoc.webp',
  lac_hong_900lx: '/vehicles/crawl/lac_hong_900lx/lac_hong_900_lx_den_goc_truoc_cheo.webp',
  vf_wild: '/vehicles/crawl/vf_wild/exterior-desert-side.webp',
  vinbus: '/vehicles/crawl/vinbus/vinbus_official_hero.webp',
};

export function getVehicleHeroBanner(vehicleId: string, fallback?: string): string {
  return VEHICLE_HERO_BANNERS[vehicleId] ?? fallback ?? '/images/services/test-drive.jpg';
}

/**
 * Design-banner overrides where the catalogue's editorial image is unsuitable
 * (podium shot, baked-in ad copy, rear close-up). Reviewed 2026-10-11.
 */
export const VEHICLE_POSTER_OVERRIDES: Record<string, string> = {
  vf9: '/vehicles/crawl/vf9/exterior-reviewed-20261008-4.webp',
  vfe34: '/vehicles/crawl/vfe34/vf_e34_trang_ngoai_canh_goc_truoc_truc_dien.webp',
  vf_mpv7: '/vehicles/crawl/vf_mpv7/exterior-reviewed-20261008-4.webp',
};

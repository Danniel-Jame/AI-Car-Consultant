/**
 * Vehicle Detail — VEYRA-inspired immersive showroom.
 * All facts from backend VariantDetail; media via VehicleImage adapter.
 * No invented hotspots: semantic detail sections instead.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { useAsync } from 'react-use';
import { getVehicle, listVehicleVariants } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { vehicleImageFor } from '../lib/media';
import {
  formatBatteryKwh,
  formatDistanceKm,
  formatPriceVnd,
  formatSeats as formatSeatsLang,
  toUILang,
  type UILang,
} from '../lib/format';
import { getRoofLabel } from '../lib/colorUtils';
import { apiErrorMessage } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { fadeUp, galleryImage } from '../lib/motion';
import type { VariantDetail } from '../types/api';
import { ShowcaseCard } from '../components/vehicle/ShowcaseCard';
import { VehicleMediaViewer, type MediaMode } from '../components/vehicle/showroom/VehicleMediaViewer';
import { TurntableComingSoon } from '../components/vehicle/showroom/TurntableComingSoon';
import { Turntable360 } from '../components/vehicle/showroom/Turntable360';

/** Provenances that are studio renders rather than photographs. */
/** Filename hints for scenic exterior photography vs studio/showroom/detail shots. */
const SCENE_PHOTO = /ngoai_canh|exterior-reviewed|banner|lifestyle|do_thi|duong|bien|sa_mac|desert|night|cam_trai|chuyen_dong/i;
const STUDIO_PHOTO = /studio|showroom|trien_lam|chi_tiet|detail|compare|configurator/i;
const RENDER_PROVENANCE = new Set(['official_configurator_render', 'official_configurator_360', 'official_capture_verified', 'official_order_color_render', 'official_launch_palette']);

/** Vehicles with an official 36-frame exterior turntable (shop.vinfastauto.com). */
const OFFICIAL_360 = new Set(['vf3', 'vf6', 'vf7', 'vf8', 'vf9', 'vfe34']);

/** AI feature art (FLUX.1-schnell, free HF Space) by technology type; keys match getTechAsset types. */
const FEATURE_ART_KEYS = [
  'abs', 'ebd', 'esc', 'camera360', 'tcs', 'brakeAssist', 'regeneration', 'cruiseControl', 'blindSpot', 'rearCamera',
  'parkingSensor', 'hsa', 'lighting', 'battery', 'motor', 'charging', 'airbag', 'suspension', 'cockpit', 'seats',
] as const;
const FEATURE_ART: Record<string, string> = Object.fromEntries(FEATURE_ART_KEYS.map((key) => [key, `/images/features/${key}.webp`]));
const FEATURE_ART_ALIAS: Record<string, string> = { brake: 'brakeAssist', adas: 'parkingSensor', comfort: 'seats', gear: 'cockpit', rearScreen: 'cockpit' };

/** Higgsfield reveal clips for the editorial banner; the still poster stays as fallback. */
const EDITORIAL_VIDEOS: Record<string, string> = {
  vf3: '/videos/vf3-editorial.mp4',
  vf9: '/videos/vf9-white-hud.mp4',
};
import { useVehicleExperience } from '../store/vehicleExperienceStore';
import { listVehicles } from '../api/catalogApi';
import { TestDriveBanner } from '../components/layout/TestDriveBanner';
import { SectionRail, type RailSection } from '../components/layout/SectionRail';
import { getVehicleHeroBanner, VEHICLE_POSTER_OVERRIDES } from '../lib/vehicleBanners';
import { canonicalMediaUrl, imageInfo, isSharp } from '../lib/imageQuality';
import { consolidateColors, groupColors, type ColorGroup } from '../lib/colorUtils';
import { galleryFrames, mediaBelongsToVehicle } from '../lib/vehicleDetailMedia';
import { paintTint } from '../lib/paintTint';
import localMedia from '../data/vehicleMedia.json';
import { useCinematicVideo } from '../lib/cinematicVideo';
import { useSectionPager } from '../lib/sectionPager';
import './VehicleDetail.css';

function formatCatalogFact(f: { value_numeric?: number | null; value_text?: string | null; unit?: string | null }, lang: UILang = 'vi'): string {
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  const value = f.value_text ?? (f.value_numeric == null ? '' : Number(f.value_numeric).toLocaleString(locale, { maximumFractionDigits: 2 }));
  const unit = f.unit === 'airbags' ? '' : f.unit;
  return `${value}${unit && value !== unit ? ` ${unit}` : ''}`;
}

/** Number set large with its unit set small, e.g. 110 kW. */
function FactValue({ fact, lang = 'vi' }: { fact: { value_numeric?: number | null; value_text?: string | null; unit?: string | null }; lang?: UILang }) {
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  const value = fact.value_text ?? (fact.value_numeric == null ? '' : Number(fact.value_numeric).toLocaleString(locale, { maximumFractionDigits: 1 }));
  const unit = fact.unit === 'airbags' ? 'túi' : fact.unit;
  return <>{value}{unit && value !== unit && <span className="vdetail__fact-unit">{unit}</span>}</>;
}

/** Sections the right-hand rail can jump to; only those present on the page are shown. */
const pageSections: RailSection[] = [
  { label: 'Tổng quan', selector: '#vehicle-overview' },
  { label: 'Thông số', selector: '#vehicle-technical' },
  { label: 'Không gian 3D', selector: '#vehicle-3d' },
  { label: 'Tính năng', selector: '#vehicle-highlights' },
  { label: 'Trang bị', selector: '#vehicle-equipment' },
  { label: 'Thiết kế', selector: '#vehicle-poster' },
  { label: 'Lái thử', selector: '#vehicle-testdrive' },
  { label: 'Xe liên quan', selector: '#vehicle-related' },
];

/** Models without published variants (Lạc Hồng): overview, 3D frame, "no information yet". */
const referenceSections: RailSection[] = [
  { label: 'Tổng quan', selector: '#vehicle-overview' },
  { label: 'Không gian 3D', selector: '#vehicle-3d' },
  { label: 'Thông tin mẫu xe', selector: '#vehicle-noinfo' },
];

/**
 * Related vehicles: presentational proximity only (same seats, then
 * nearest price) — NOT a recommendation ranking; the engine owns ranking.
 */
function RelatedVehicles({ currentId, seatCount, price }: { currentId: string; seatCount: number | null; price: number }) {
  const { t } = useTranslation();
  const catalog = useAsync(() => listVehicles({ page_size: 20 }), []);
  const items = useMemo(() => {
    const all = (catalog.value?.items ?? []).filter((v) => v.id !== currentId);
    const sameSeat = all.filter((v) => v.variants.some((x) => x.seat_count === seatCount));
    const rest = all.filter((v) => !v.variants.some((x) => x.seat_count === seatCount));
    const byPrice = (a: (typeof all)[number], b: (typeof all)[number]) =>
      Math.abs(Math.min(...a.variants.map((x) => x.price_vnd)) - price) -
      Math.abs(Math.min(...b.variants.map((x) => x.price_vnd)) - price);
    return [...sameSeat.sort(byPrice), ...rest.sort(byPrice)].slice(0, 3);
  }, [catalog.value, currentId, seatCount, price]);
  if (catalog.loading || items.length === 0) return null;
  return (
    <section id="vehicle-related" aria-label={t('vehicle.related')}>
      <h2>{t('vehicle.related')}</h2>
      <div className="vdetail__related">
        {items.map((v) => {
          const prices = v.variants.map((x) => x.price_vnd);
          return (
            <ShowcaseCard
              key={v.id}
              vehicleId={v.id}
              name={v.name}
              variantCount={v.variants.length}
              minPrice={Math.min(...prices)}
            />
          );
        })}
      </div>
    </section>
  );
}

export function VehicleDetail() {
  const { vehicleId = '' } = useParams();
  return <VehicleDetailContent key={vehicleId} />;
}

function VehicleDetailContent() {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const { vehicleId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const updateUiContext = useAppStore((s) => s.updateUiContext);

  const detail = useAsync(async () => {
    const [vehicle, variants] = await Promise.all([getVehicle(vehicleId), listVehicleVariants(vehicleId)]);
    // Backend nests variant *summaries* in the vehicle payload; full
    // facts/features come from the variants listing.
    return { ...vehicle, variants };
  }, [vehicleId]);
  const variantId = searchParams.get('variant');
  const colorId = searchParams.get('color');
  const [galleryId, setGalleryId] = useState<string | null>(null);
  const [activeSpecGroupId, setActiveSpecGroupId] = useState<string | null>(null);
  const [mediaView, setMediaView] = useState<string>('exterior');
  const [mediaMode, setMediaMode] = useState<MediaMode>('image');
  const pageRef = useRef<HTMLDivElement>(null);
  const editorialVideoRef = useCinematicVideo(true);
  useSectionPager(pageRef, !detail.loading);

  const vehicle = detail.value ?? null;
  const variant: VariantDetail | null = useMemo(() => {
    if (!vehicle) return null;
    return vehicle.variants.find((v) => v.id === variantId) ?? vehicle.variants[0] ?? null;
  }, [vehicle, variantId]);
  const sortedVariants = useMemo(
    () => [...(vehicle?.variants ?? [])].sort((a, b) => a.seat_count - b.seat_count || a.name.localeCompare(b.name, 'vi')),
    [vehicle],
  );
  const fallbackAssets = localMedia.filter(asset => asset.vehicle_id === vehicleId &&
    (!variant || !asset.variant_ids.length || asset.variant_ids.some(id => id === variant.id)));
  const availableColors = consolidateColors([...(vehicle?.colors ?? []), ...(variant?.colors ?? [])], true)
    .filter(c => !variant || !c.variant_ids?.length || c.variant_ids.includes(variant.id))
    .map(c => ({ ...c, image_url: c.image_url && mediaBelongsToVehicle(c.image_url, vehicleId) ? canonicalMediaUrl(c.image_url) :
      fallbackAssets.find(asset => asset.asset_type === 'VEHICLE_COLOR' && asset.color_code === c.id)?.url
      // No colour render: borrow the best real photo of the same paint.
      ?? fallbackAssets.filter(asset => asset.color_code === c.id && ['VEHICLE_EXTERIOR', 'EDITORIAL', 'LIFESTYLE'].includes(asset.asset_type))
        .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))[0]?.url
      ?? null }));
  const colors = availableColors.filter(c => c.color_type === 'exterior');
  const interiorColors = availableColors.filter(c => c.color_type === 'interior');
  const colorGroups = useMemo(() => groupColors(colors), [colors]);
  const selectedColor = colors.find((c) => c.id === colorId) ?? colors.find((c) => c.image_url) ?? colors[0];
  const selectedGroup = colorGroups.find(g => g.combinations.some(c => c.id === selectedColor?.id)) ?? colorGroups[0];
  // Catalog rows may mis-case a file name; serve every photo under its real spelling.
  const assets = useMemo(() => (variant?.assets ?? []).map((a) => ({ ...a, url: canonicalMediaUrl(a.url) })), [variant]);
  const interiorGallery = galleryFrames(assets, null, { vehicleId, colorId: selectedColor?.id, view: 'interior', fallbackAssets });
  const exteriorGallery = galleryFrames(assets,
    selectedColor ? selectedColor.image_url : vehicle?.primary_image_url ?? vehicleImageFor(vehicleId),
    { vehicleId, colorId: selectedColor?.id, view: 'exterior', fallbackAssets });
  const visibleGallery = mediaView === 'interior' ? interiorGallery : exteriorGallery;
  const galleryAsset = visibleGallery.find((a) => a.id === galleryId);
  const heroUrl = (galleryAsset ?? visibleGallery[0])?.url;

  // Performance first, then size, then practicality; the hero is the most telling metric available.
  const technicalOrder = [
    'max_power_kw', 'dc_max_kw', 'max_torque_nm', 'drivetrain',
    'length_mm', 'width_mm', 'height_mm', 'wheelbase_mm', 'ground_clearance_mm',
    'cargo_capacity_l', 'airbag_count',
  ];
  const technicalFacts = (variant?.facts ?? [])
    .filter((f) => f.verification_status === 'verified' && technicalOrder.includes(f.attribute) && (f.value_numeric != null || f.value_text))
    .sort((a, b) => technicalOrder.indexOf(a.attribute) - technicalOrder.indexOf(b.attribute))
    .slice(0, 8);
  const heroFact = technicalFacts.find((f) => ['max_power_kw', 'dc_max_kw', 'max_torque_nm'].includes(f.attribute));
  const restFacts = technicalFacts.filter((f) => f !== heroFact);
  // Stretch the last tile so the 4-column grid never ends with an empty cell.
  const usedCells = (heroFact ? 4 : 0) + restFacts.length;
  const lastSpan = usedCells % 4 === 0 ? 1 : 4 - (usedCells % 4) + 1;
  const technicalLabels: Record<string, string> = {
    length_mm: 'Chiều dài', width_mm: 'Chiều rộng', height_mm: 'Chiều cao', wheelbase_mm: 'Chiều dài cơ sở',
    ground_clearance_mm: 'Khoảng sáng gầm', max_power_kw: 'Công suất tối đa', max_torque_nm: 'Mô-men xoắn',
    drivetrain: 'Dẫn động', airbag_count: 'Túi khí', cargo_capacity_l: 'Khoang chứa đồ', dc_max_kw: 'Sạc nhanh DC',
    battery_capacity_kwh: 'Dung lượng pin', battery_usable_kwh: 'Dung lượng pin khả dụng', seat_count: 'Số chỗ',
    range_km: 'Tầm hoạt động', ac_max_kw: 'Sạc AC', fast_charge_10_70_min: 'Sạc nhanh 10–70%', curb_weight_kg: 'Khối lượng không tải',
  };
  const fallbackSpecRows = (variant?.facts ?? []).filter((f) => f.verification_status === 'verified' && technicalLabels[f.attribute] && f.attribute !== 'list_price_vnd' && (f.value_numeric != null || f.value_text)).map((f) => ({
    id: f.attribute,
    label: technicalLabels[f.attribute],
    value: formatCatalogFact(f, lang),
  }));
  const specGroups = (variant?.spec_groups?.length ? variant.spec_groups : [{ id: 'verified-facts', label: 'Thông số đã xác minh', rows: fallbackSpecRows }]).filter((group) => group.rows.length > 0);
  const activeSpecGroup = specGroups.find((group) => group.id === activeSpecGroupId) ?? specGroups[0];
  // Photos of this vehicle only, widest landscape shots first (no AI concepts, no colour renders).
  const ownPhotos = useMemo(() => {
    const seen = new Set<string>();
    const rank = (view?: string) => ['scene', 'front_34', 'side', 'rear_34', 'front', 'rear', 'dashboard', 'cockpit', 'seats_front', 'seats_rear', 'cargo', 'detail'].indexOf(view ?? '') >>> 0;
    return assets
      .filter((a) => mediaBelongsToVehicle(a.url, vehicleId) && a.metadata_json?.provenance !== 'ai_concept'
        && ['VEHICLE_EXTERIOR', 'EDITORIAL', 'LIFESTYLE', 'VEHICLE_DETAIL_HERO', 'VEHICLE_INTERIOR'].includes(a.asset_type))
      .filter((a) => !seen.has(a.url) && seen.add(a.url))
      .map((a) => {
        // Real file size and sharpness (imageMeta); catalog metadata rarely has dimensions.
        const info = imageInfo(a.url);
        const width = info?.width ?? (Number(a.metadata_json?.width) || 0);
        const height = info?.height ?? (Number(a.metadata_json?.height) || 0);
        const sharpness = info?.effective ?? 0;
        const wide = sharpness >= 1200 && height > 0 && width / height >= 1.45;
        // Studio cut-outs and colour renders repeat one angle; real photography reads better as card art.
        const render = RENDER_PROVENANCE.has(a.metadata_json?.provenance ?? '');
        // Wide-angle shots with surroundings (road, city, nature) read better in large panels than
        // studio/showroom or close-up shots.
        const scene = a.asset_type === 'LIFESTYLE' || a.asset_type === 'EDITORIAL' || a.metadata_json?.view === 'scene'
          || (SCENE_PHOTO.test(a.url) && !STUDIO_PHOTO.test(a.url));
        return { url: a.url, interior: a.asset_type === 'VEHICLE_INTERIOR', view: a.metadata_json?.view, sharpness, wide, render, scene, rank: rank(a.metadata_json?.view) };
      })
      .sort((a, b) => Number(a.render) - Number(b.render) || Number(b.wide) - Number(a.wide)
        || Number(a.view === 'detail') - Number(b.view === 'detail') || b.sharpness - a.sharpness || a.rank - b.rank);
  }, [assets, vehicleId]);
  const editorialAsset = assets.find((a) => a.asset_type === 'EDITORIAL')
    ?? fallbackAssets.find((a) => a.asset_type === 'EDITORIAL');
  // The design banner is full-bleed: only a sharp, wide photo of this vehicle may fill it.
  const BLEED_SHARPNESS = 1600;
  const sharpWide = ownPhotos.filter((p) => !p.interior && !p.render && p.wide);
  const posterOverride = VEHICLE_POSTER_OVERRIDES[vehicleId];
  const posterUrl = (isSharp(posterOverride, BLEED_SHARPNESS) ? posterOverride : undefined)
    ?? (isSharp(editorialAsset?.url, BLEED_SHARPNESS, 1.45) ? editorialAsset?.url : undefined)
    ?? sharpWide.find((p) => p.sharpness >= BLEED_SHARPNESS)?.url
    ?? posterOverride ?? sharpWide[0]?.url
    ?? editorialAsset?.url ?? getVehicleHeroBanner(vehicleId) ?? exteriorGallery[0]?.url;
  const editorialVideo = EDITORIAL_VIDEOS[vehicleId];
  // The test-drive CTA sits right after the design banner, so it must show a different photo.
  // Curated banner first while it is sharp enough for the full-width frame, else this vehicle's sharpest wide photo.
  const curatedCta = getVehicleHeroBanner(vehicleId);
  const ctaUrl = curatedCta !== posterUrl && isSharp(curatedCta, 1500)
    ? curatedCta
    : sharpWide.find((p) => p.url !== posterUrl)?.url ?? (curatedCta !== posterUrl ? curatedCta : undefined) ?? curatedCta;
  // Spec tabs show real photography of this vehicle: cabin groups an interior shot, every other group a
  // different wide exterior shot, never repeating the design banner or the test-drive CTA photo.
  const specPhotos = useMemo(() => {
    const taken = new Set([posterUrl, ctaUrl].filter(Boolean));
    // Spec art fills a large panel: photos with under ~1400px of real detail (cabin ~1200px) visibly blur there.
    // Unmeasured photos are left out; with no sharp photo the panel falls back to the design banner.
    const pool = ownPhotos.filter((p) => !p.render && !taken.has(p.url) && p.sharpness >= (p.interior ? 1200 : 1400));
    const exterior = pool.filter((p) => !p.interior).sort((a, b) => Number(b.scene) - Number(a.scene));
    return { exterior, interior: pool.filter((p) => p.interior) };
  }, [ownPhotos, posterUrl, ctaUrl]);
  const specGroupIndex = Math.max(0, specGroups.findIndex((group) => group.id === activeSpecGroup?.id));
  const specIsCabin = /interior|nội thất|tiện nghi|comfort|giải trí|infotainment/i.test(`${activeSpecGroup?.id ?? ''} ${activeSpecGroup?.label ?? ''}`);

  function selectColor(id: string) {
    const next = new URLSearchParams(searchParams);
    next.set('color', id);
    if (variant) next.set('variant', variant.id);
    setGalleryId(null);
    setMediaView('exterior');
    setMediaMode('image');
    setSearchParams(next, { replace: true });
  }

  function selectBaseGroup(group: ColorGroup) {
    if (group.combinations.some(c => c.id === selectedColor?.id)) return;
    const target = group.combinations.find(c => c.id === group.baseId) ?? group.combinations[0];
    if (target) selectColor(target.id);
  }

  function selectVariant(id: string) {
    const next = new URLSearchParams(searchParams);
    next.set('variant', id);
    const nextVariant = vehicle?.variants.find((v) => v.id === id);
    if (![...(vehicle?.colors ?? []), ...(nextVariant?.colors ?? [])].some(c => c.id === selectedColor?.id && (!c.variant_ids?.length || c.variant_ids.includes(id)))) next.delete('color');
    setGalleryId(null);
    setMediaView('exterior');
    setMediaMode('image');
    setSearchParams(next, { replace: true });
  }

  // Distinct 2-image variants for each key technology category, rotated across vehicles to eliminate visual repetition
  const TECH_IMAGE_VARIANTS: Record<string, string[]> = {
    tcs: ['/images/tech/tcs-1.webp', '/images/tech/tcs-2.webp'],
    parkingSensor: ['/images/tech/parking-sensor-1.webp', '/images/tech/parking-sensor-2.webp'],
    abs: ['/images/tech/abs-1.webp', '/images/tech/abs-2.webp'],
    ebd: ['/images/tech/ebd-1.webp', '/images/tech/ebd-2.webp'],
    esc: ['/images/tech/esc-1.webp', '/images/tech/esc-2.webp'],
    hsa: ['/images/tech/hsa-1.webp', '/images/tech/hsa-2.webp'],
    camera360: ['/images/tech/camera360-1.webp', '/images/tech/camera360-2.webp'],
    rearCamera: ['/images/tech/rear-camera-1.webp', '/images/tech/rear-camera-2.webp'],
    blindSpot: ['/images/tech/blind-spot-1.webp', '/images/tech/blind-spot-2.webp'],
    regeneration: ['/images/tech/regeneration-1.webp', '/images/tech/regeneration-2.webp'],
    brakeAssist: ['/images/tech/brake-assist-1.webp', '/images/tech/brake-assist-2.webp'],
    cruiseControl: ['/images/tech/cruise-control-1.webp', '/images/tech/cruise-control-2.webp'],
    suspension: ['/images/tech/fsd-suspension-1.webp', '/images/tech/fsd-suspension-2.webp'],
    lighting: ['/images/tech/lighting-1.webp', '/images/tech/lighting-2.webp'],
    battery: ['/images/tech/battery-1.webp', '/images/tech/battery-2.webp'],
    motor: ['/images/tech/motor-1.webp', '/images/tech/motor-2.webp'],
  };

  // Feature highlights: select key verified features across distinct engineering categories
  // (ADAS / Driver Assistance, Safety / Brakes, Powertrain / Battery, Lighting, Cockpit / Comfort).
  // Each category is paired with 2 distinct photorealistic engineering renders randomized across vehicle detail pages.
  const highlights = useMemo(() => {
    const allFeatures = variant?.features ?? [];
    if (allFeatures.length === 0) return [];

    const pickTechImage = (techType: string, slotIndex: number): string => {
      const variants = TECH_IMAGE_VARIANTS[techType];
      if (!variants || variants.length === 0) return '';
      // Seed with vehicle.id char codes so adjacent vehicles alternate variants, preventing repetition
      const vSeed = (vehicle?.id || 'vf')
        .split('')
        .reduce((sum, char) => sum + char.charCodeAt(0), 0);
      const variantIdx = Math.abs(vSeed + slotIndex) % variants.length;
      return variants[variantIdx];
    };

    const getTechAsset = (
      f: { name?: string | null; code?: string | null; category?: string | null },
      slotIndex: number = 0,
    ): { image: string; type: string } | null => {
      const code = f.code || '';
      const text = `${code} ${f.name || ''} ${f.category || ''}`.toLowerCase();

      // Model-specific authentic VinFast photography when available
      if (vehicle?.id === 'vf9') {
        if (text.includes('vô lăng') || text.includes('tay lái')) {
          return { image: '/vehicles/crawl/vf9/vf9_int_bento_3.webp', type: 'cockpit' };
        }
        if (text.includes('ghế') || text.includes('hàng ghế') || text.includes('thương gia') || text.includes('captain')) {
          return { image: '/vehicles/crawl/vf9/vf9_int_bento_5.webp', type: 'comfort' };
        }
        if (text.includes('giải trí') || text.includes('màn hình sau')) {
          return { image: '/vehicles/crawl/vf9/vf9_int_bento_2.webp', type: 'rearScreen' };
        }
        if (text.includes('đèn') || text.includes('headlight') || text.includes('matrix')) {
          return { image: '/vehicles/crawl/vf9/vf9_ext_detail_2.webp', type: 'lighting' };
        }
      }
      if (vehicle?.id === 'vf8' || vehicle?.id === 'vf8_all_new') {
        if (text.includes('cần số') || text.includes('nút bấm') || text.includes('prnd')) {
          return { image: '/vehicles/crawl/vf8/vf8_int_detail_2.webp', type: 'gear' };
        }
        if (text.includes('khoang lái') || text.includes('màn hình')) {
          return { image: '/vehicles/crawl/vf8/vf8_int_detail_4.webp', type: 'cockpit' };
        }
      }
      if (vehicle?.id === 'vf7') {
        if (text.includes('khoang lái') || text.includes('táp lô') || text.includes('tap lo') || text.includes('màn hình')) {
          return { image: '/vehicles/crawl/vf7/vf_7_noi_that_vo_lang_tap_lo.webp', type: 'cockpit' };
        }
      }
      if (vehicle?.id === 'vf3') {
        if (text.includes('khoang lái') || text.includes('táp lô') || text.includes('màn hình') || text.includes('nội thất')) {
          return { image: '/vehicles/crawl/vf3/vf3_interior_cockpit.webp', type: 'cockpit' };
        }
      }
      if (vehicle?.id === 'vf5') {
        if (text.includes('khoang lái') || text.includes('màn hình')) {
          return { image: '/vehicles/crawl/vf5/vf5_interior_screen.webp', type: 'cockpit' };
        }
      }

      if (code === 'tcs' || code === 'traction_control' || text.includes('lực kéo') || text.includes('tcs') || text.includes('traction control')) {
        return { image: pickTechImage('tcs', slotIndex), type: 'tcs' };
      }
      if (code === 'rear_parking_assist' || code === 'rear_parking_sensor' || text.includes('đỗ xe phía sau') || text.includes('cảm biến sau') || text.includes('cảm biến đỗ xe')) {
        return { image: pickTechImage('parkingSensor', slotIndex), type: 'parkingSensor' };
      }
      if (code === 'esc' || code === 'esp' || text.includes('cân bằng điện tử') || text.includes('esc') || text.includes('esp')) {
        return { image: pickTechImage('esc', slotIndex), type: 'esc' };
      }
      if (code === 'hill_start_assist' || code === 'hsa' || code === 'hac' || text.includes('khởi hành ngang dốc') || text.includes('hỗ trợ khởi hành')) {
        return { image: pickTechImage('hsa', slotIndex), type: 'hsa' };
      }
      if (text.includes('fsd') || text.includes('selective damping') || text.includes('treo thích ứng') || text.includes('hệ thống treo')) {
        return { image: pickTechImage('suspension', slotIndex), type: 'suspension' };
      }
      if (code === 'camera_360' || text.includes('camera 360') || text.includes('cam 360')) {
        return { image: pickTechImage('camera360', slotIndex), type: 'camera360' };
      }
      if (code === 'rear_camera' || text.includes('camera lùi') || text.includes('cam lùi')) {
        return { image: pickTechImage('rearCamera', slotIndex), type: 'rearCamera' };
      }
      if (code === 'blind_spot_warning' || code === 'blind_spot_indicator' || text.includes('điểm mù') || text.includes('blind spot')) {
        return { image: pickTechImage('blindSpot', slotIndex), type: 'blindSpot' };
      }
      if (code === 'brake_assist' || code === 'ba' || code === 'emergency_braking_assist' || text.includes('hỗ trợ phanh') || text.includes('phanh khẩn cấp')) {
        return { image: pickTechImage('brakeAssist', slotIndex), type: 'brakeAssist' };
      }
      if (code === 'cruise_control' || code === 'adaptive_cruise_control' || text.includes('ga tự động') || text.includes('cruise control')) {
        return { image: pickTechImage('cruiseControl', slotIndex), type: 'cruiseControl' };
      }
      if (code === 'abs' || text.includes('chống bó cứng')) {
        return { image: pickTechImage('abs', slotIndex), type: 'abs' };
      }
      if (code === 'ebd' || text.includes('phân phối lực phanh')) {
        return { image: pickTechImage('ebd', slotIndex), type: 'ebd' };
      }
      if (text.includes('phanh tái tạo') || text.includes('regenerative_braking') || text.includes('tái sinh')) {
        return { image: pickTechImage('regeneration', slotIndex), type: 'regeneration' };
      }
      if (text.includes('phanh') || text.includes('brake')) {
        return { image: pickTechImage('brakeAssist', slotIndex), type: 'brake' };
      }
      if (text.includes('đèn') || text.includes('headlight') || text.includes('matrix') || text.includes('drl') || text.includes('led')) {
        return { image: pickTechImage('lighting', slotIndex), type: 'lighting' };
      }
      if (text.includes('ghế') || text.includes('seat')) {
        return { image: '', type: 'seats' };
      }
      if (text.includes('túi khí') || text.includes('airbag')) {
        return { image: '', type: 'airbag' };
      }
      if (text.includes('sạc') || text.includes('charging') || text.includes('dc_fast')) {
        return { image: '', type: 'charging' };
      }
      if (text.includes('pin') || text.includes('battery') || text.includes('sạc nhanh') || text.includes('sạc ac') || text.includes('dc_fast') || text.includes('bms') || text.includes('nhiệt')) {
        return { image: pickTechImage('battery', slotIndex), type: 'battery' };
      }
      if (text.includes('động cơ') || text.includes('motor') || text.includes('truyền động') || text.includes('dẫn động') || text.includes('powertrain') || text.includes('axle')) {
        return { image: pickTechImage('motor', slotIndex), type: 'motor' };
      }
      if (text.includes('không dây') || text.includes('wireless')) {
        return { image: '/images/tech/smart-cockpit.jpg', type: 'cockpit' };
      }
      if (text.includes('adas') || text.includes('camera') || text.includes('radar') || text.includes('cảm biến') || text.includes('sensor') || text.includes('hỗ trợ lái') || text.includes('biển báo') || text.includes('làn')) {
        return { image: pickTechImage('parkingSensor', slotIndex), type: 'adas' };
      }
      if (text.includes('màn hình') || text.includes('cockpit') || text.includes('giải trí') || text.includes('trợ lý') || text.includes('carplay') || text.includes('âm thanh') || text.includes('tiện nghi') || text.includes('comfort') || text.includes('ghế') || text.includes('dẫn đường') || text.includes('navigation')) {
        return { image: '/images/tech/smart-cockpit.jpg', type: 'cockpit' };
      }
      return null;
    };

    // Each tile shows AI art of the technology itself (shared by every model that has it),
    // never a photo of this car; features without art are left out. The grid adapts to 1–6 tiles.
    const artFor = (f: (typeof allFeatures)[0]) => {
      const type = getTechAsset(f, 0)?.type ?? '';
      return FEATURE_ART[FEATURE_ART_ALIAS[type] ?? type];
    };
    const priorityCategories = [
      'tcs', 'parkingSensor', 'camera360', 'rearCamera', 'abs', 'ebd', 'esc', 'hsa', 'blindSpot',
      'regeneration', 'brakeAssist', 'cruiseControl', 'suspension', 'lighting', 'battery', 'charging', 'motor', 'airbag', 'cockpit', 'seats',
    ];
    const picked: Array<(typeof allFeatures)[0] & { image: string }> = [];
    const usedArt = new Set<string>();
    const add = (f: (typeof allFeatures)[0]) => {
      const art = artFor(f);
      if (!art || usedArt.has(art) || picked.some((p) => p.code === f.code)) return;
      usedArt.add(art);
      picked.push({ ...f, image: art });
    };
    for (const targetType of priorityCategories) {
      if (picked.length >= 6) break;
      const match = allFeatures.find((f) => getTechAsset(f, 0)?.type === targetType && artFor(f) && !usedArt.has(artFor(f)!));
      if (match) add(match);
    }
    for (const f of allFeatures) {
      if (picked.length >= 6) break;
      add(f);
    }
    return picked;
  }, [variant, vehicle]);
  // Spec photos also skip the feature tiles' photos, so no picture repeats down the page.
  const tilePhotos = new Set(highlights.map((h) => h.image));
  const freshPhotos = (list: typeof specPhotos.exterior) => {
    const fresh = list.filter((p) => !tilePhotos.has(p.url));
    return fresh.length ? fresh : list;
  };
  const specList = specIsCabin && specPhotos.interior.length ? freshPhotos(specPhotos.interior)
    : specPhotos.exterior.length ? freshPhotos(specPhotos.exterior) : [];
  // Too few sharp exterior photos: reuse the sharp design banner / CTA photo rather than show a cabin
  // shot under "Ngoại thất" or a blurry picture.
  const specFallback = [posterUrl, ctaUrl].filter((url): url is string => Boolean(url));
  const specVisual = specList.length ? specList[specGroupIndex % specList.length].url
    : specFallback.length ? specFallback[specGroupIndex % specFallback.length] : null;

  useEffect(() => {
    updateUiContext({ page: 'vehicle_detail', vehicleId, variantId: variant?.id ?? null, variantIds: [], search: '' });
    // Separate experience context (Vehicle Intelligence state, not chat state).
    useVehicleExperience.getState().resetExperience(vehicleId, variant?.id ?? null);
  }, [vehicleId, variant, updateUiContext]);

  if (detail.loading) {
    return (
      <div className="vdetail-loading">
        <Spinner size={40} label={t('vehicle.loading')} />
      </div>
    );
  }
  if (detail.error || !vehicle) {
    return (
      <EmptyState
        icon="🚗"
        title={t('vehicle.notFound')}
        description={detail.error ? apiErrorMessage(detail.error) : undefined}
        action={
          <Link to="/catalog">
            <Button variant="primary">{t('vehicle.back')}</Button>
          </Link>
        }
      />
    );
  }

  if (!variant) {
    const referenceColor = selectedColor;
    const referenceGroups = colorGroups;
    const referenceGroup = selectedGroup;
    const interiorPhotos = interiorGallery;
    const referenceInterior = interiorPhotos.find((frame) => frame.id === galleryId) ?? interiorPhotos[0];
    const exteriorPhotos = exteriorGallery;
    const referenceExterior = exteriorPhotos.find((frame) => frame.id === galleryId) ?? exteriorPhotos[0];
    const referenceFrame = mediaView === 'interior' ? referenceInterior : referenceExterior;
    const status: Record<string, string> = {
      CURRENT: 'Đang mở bán',
      UPCOMING: 'Chưa mở bán',
      ANNOUNCED: 'Chưa mở bán',
      SPECIAL_ORDER: 'Chưa mở bán',
      HISTORICAL_REFERENCE: 'Mẫu tham khảo',
      DISCONTINUED: 'Đã ngừng bán',
    };
    return (
      <motion.div ref={pageRef} className="vdetail" variants={fadeUp} initial="hidden" animate="show">
        <SectionRail sections={referenceSections} />
        <div className="vdetail__top" id="vehicle-overview">
        <div className="vdetail__hero vdetail__hero--no-variant">
          <div className="vdetail__intro"><p className="v-eyebrow">{t('vehicle.catalogCrumb')} / {vehicle.name}</p><h1 className="v-h1 vdetail__title">{vehicle.name}</h1>
            <p className="v-lede">{vehicle.description ?? 'Thông tin phiên bản và thông số kỹ thuật đang được cập nhật.'}</p>
            <span className={`inv-item__status inv-item__status--${(vehicle.lifecycle_status ?? '').toLowerCase()}`}>{status[vehicle.lifecycle_status ?? ''] ?? 'Thông tin đang cập nhật'}</span>
          </div>
          <div className="vdetail__stage vdetail__stage--no-variant">{referenceFrame ? <img src={referenceFrame.url} alt={referenceFrame.label} className="vdetail__photo" loading="eager" fetchPriority="high" decoding="async" /> : <div className="vdetail__media-missing"><strong>Ảnh đang cập nhật</strong></div>}
            {referenceFrame?.illustrative && <span className="vdetail__concept-note">Phác họa AI · không phải ảnh xe thật</span>}
            {(mediaView === 'interior' ? interiorPhotos : exteriorPhotos).length > 1 && <div className="vdetail__media-strip" aria-label={`Ảnh ${mediaView === 'interior' ? 'nội thất' : 'ngoại thất'}`}>{(mediaView === 'interior' ? interiorPhotos : exteriorPhotos).map((frame, index) => <button type="button" key={frame.id} aria-label={frame.label || `Ảnh ${index + 1}`} aria-pressed={frame.id === referenceFrame.id} onClick={() => setGalleryId(frame.id)}><span className="vdetail__thumb-photo" style={{ backgroundImage: `url(${frame.url})` }} /></button>)}</div>}
          </div>
        <section className="vdetail__config" aria-label="Cấu hình xe"><div className="vdetail__config-heading"><div><span className="v-eyebrow">CẤU HÌNH XE</span><h2>Chọn góc xem</h2></div></div>
          <div className="vdetail__config-scroll">
          {referenceGroups.length > 0 && <div className="vdetail__config-group"><h3>Màu ngoại thất{referenceGroup && <> · <span className="vdetail__paint-name">{referenceGroup.baseName}</span></>}</h3><div className="vdetail__paint-options">{referenceGroups.map((g) => {
            const isGroupActive = referenceGroup?.baseId === g.baseId;
            return (
              <button
                type="button"
                className="vdetail__paint"
                key={g.baseId}
                title={g.baseName}
                aria-pressed={isGroupActive}
                onClick={() => {
                  const target = g.combinations.find(c => c.id === g.baseId) ?? g.combinations[0];
                  if (target) {
                    const next = new URLSearchParams(searchParams);
                    next.set('color', target.id);
                    setGalleryId(null);
                    setMediaView('exterior');
                    setSearchParams(next, { replace: true });
                  }
                }}
              >
                <span className="vdetail__paint-chip" style={{ '--paint': paintTint(g.baseName) } as React.CSSProperties} aria-hidden="true" />
                <span className="sr-only">{g.baseName}</span>
              </button>
            );
          })}</div>
          {referenceGroup && referenceGroup.combinations.length > 1 && (
            <div className="vdetail__roof-options" role="radiogroup" aria-label="Tùy chọn phối màu nóc">
              <span className="vdetail__roof-title">Phối màu thân / nóc:</span>
              <div className="vdetail__roof-buttons">
                {referenceGroup.combinations.map((comb) => (
                  <button
                    key={comb.id}
                    type="button"
                    className={`vdetail__roof-btn${referenceColor?.id === comb.id ? ' is-active' : ''}`}
                    aria-pressed={referenceColor?.id === comb.id}
                    onClick={() => {
                      const next = new URLSearchParams(searchParams);
                      next.set('color', comb.id);
                      setGalleryId(null);
                      setMediaView('exterior');
                      setSearchParams(next, { replace: true });
                    }}
                  >
                    {getRoofLabel(comb.name, lang)}
                  </button>
                ))}
              </div>
            </div>
          )}
          </div>}
          </div>
          <div className="vdetail__config-group"><h3>Góc xem</h3><div className="vdetail__view-options" role="group" aria-label="Chọn góc xem xe"><button type="button" aria-pressed={mediaView === 'exterior'} onClick={() => { setMediaView('exterior'); setGalleryId(null); }}>Ngoại thất ({exteriorPhotos.length})</button><button type="button" aria-pressed={mediaView === 'interior'} onClick={() => { setMediaView('interior'); setGalleryId(null); }}>Nội thất ({interiorPhotos.length})</button></div>
          </div>
        </section>
        </div>
        </div>
        <div id="vehicle-3d"><TurntableComingSoon vehicleName={vehicle.name} /></div>
        <section id="vehicle-noinfo" className="vdetail__noinfo" aria-labelledby="vdetail-noinfo-title">
          <div className="vdetail__noinfo-studio" aria-hidden="true"><span className="turntable__grid" /></div>
          <h2 className="vdetail__noinfo-title" id="vdetail-noinfo-title">
            {'Chưa có thông tin'.split('').map((ch, i) => (
              <span key={i} style={{ '--i': i } as React.CSSProperties}>{ch === ' ' ? ' ' : ch}</span>
            ))}
          </h2>
          <p>Thông số kỹ thuật và giá bán {vehicle.name} sẽ được cập nhật ngay khi VinFast công bố chính thức.</p>
        </section>
      </motion.div>
    );
  }

  // Price is the headline number: it sits in its own card beside the name, the rest share one row.
  const keySpecs = [
    { label: t('catalog.seats'), value: formatSeatsLang(variant.seat_count, lang) },
    ...(variant.range_km != null ? [{ label: t('vehicle.range'), value: formatDistanceKm(variant.range_km, lang) }] : []),
    ...(variant.battery_kwh != null ? [{ label: t('vehicle.battery'), value: formatBatteryKwh(variant.battery_kwh, lang) }] : []),
  ];
  // formatPriceVnd returns one string ("900 triệu" / "VND 900M"): split on the
  // LAST space so the big number and small unit style correctly in both languages.
  const priceStr = variant ? formatPriceVnd(variant.price_vnd, lang) : '';
  const priceCut = priceStr.lastIndexOf(' ');
  const priceHead = priceCut > 0 ? priceStr.slice(0, priceCut) : priceStr;
  const priceUnit = priceCut > 0 ? priceStr.slice(priceCut + 1) : '';

  return (
    <motion.div ref={pageRef} className="vdetail" variants={fadeUp} initial="hidden" animate="show">
      <div className="vdetail__top" id="vehicle-overview">
      {/* Editorial intro */}
      <div className="vdetail__hero">
      <div className="vdetail__intro vdetail__intro--center">
        <div>
          <p className="v-eyebrow">{t('vehicle.catalogCrumb')} / {vehicle.name}</p>
          {vehicle.lifecycle_status === 'DISCONTINUED' && (
            <p className="vdetail__discontinued" role="note">
              <span className="inv-item__status inv-item__status--discontinued">Đã ngừng bán</span>
              Mẫu xe này không còn được VinFast phân phối mới. Giá và thông số chỉ để tham khảo.
            </p>
          )}
          <div className="vdetail__title-row">
            <h1 className="v-h1 vdetail__title">{vehicle.name}</h1>
            <div className="vdetail__price" aria-label={`${t('common.priceFrom')} ${priceStr}`}>
              <span className="vdetail__price-label">{t('common.priceFrom')}</span>
              <strong className="vdetail__price-value tnum">
                {priceHead}
                <small>{priceUnit}</small>
              </strong>
            </div>
          </div>
          {vehicle.description && <p className="v-lede">{vehicle.description}</p>}
          <dl className="vdetail__summary" aria-label={t('vehicle.specs')}>
            {keySpecs.map((spec) => <div key={spec.label}><dd className="tnum">{spec.value}</dd><dt>{spec.label}</dt></div>)}
          </dl>
        </div>
      </div>

{/* Media stage with floating verified metrics.
          VehicleMediaViewer boundary: IMAGE mode today; future 360/3D modes
          mount here without changing surrounding layout. */}
        <VehicleMediaViewer
          vehicleId={vehicle.id}
          variantId={variant.id}
          showModeTabs={false}
          hasInteriorAssets={assets.some((a) => a.asset_type === 'VEHICLE_INTERIOR')}
          mode={mediaMode}
          onModeChange={(m) => {
            setMediaMode(m);
            useVehicleExperience.getState().setContext({ mediaMode: m });
          }}
          exploreProps={{ vehicleName: vehicle.name, variantName: variant.name }}
        >
      <section
        className="vdetail__stage"
        aria-label={`Hình ảnh ${variant.name}`}
        data-vehicle-id={vehicle.id}
        data-variant-id={variant.id}
        data-viewer-mode="image"
      >
        {heroUrl ? <AnimatePresence mode="wait" initial={false}>
          <motion.img
            key={heroUrl}
            src={heroUrl}
            alt={mediaView === 'interior' ? (galleryAsset ?? interiorGallery[0])?.label ?? `Nội thất ${vehicle.name}` : galleryAsset?.label ?? (selectedColor ? `${vehicle.name} — ${selectedColor.name}` : vehicle.name)}
            className={`vdetail__photo${selectedColor?.image_url ? ' vdetail__photo--color' : ''}`}
            fetchPriority="high"
            data-asset="hero"
            variants={galleryImage}
            initial="hidden"
            animate="show"
            exit="exit"
            onError={(e) => {
              const image = e.currentTarget;
              const fallback = selectedColor ? null : vehicle.primary_image_url ?? vehicleImageFor(vehicle.id);
              if (fallback && image.src !== new URL(fallback, window.location.href).href) image.src = fallback;
            }}
          />
        </AnimatePresence> : <div className="vdetail__media-missing"><strong>Ảnh {mediaView === 'interior' ? 'nội thất' : `màu ${selectedColor?.name ?? 'ngoại thất'}`} đang cập nhật</strong></div>}
        {(galleryAsset ?? visibleGallery[0])?.illustrative && <span className="vdetail__concept-note">Phác họa AI · không phải ảnh xe thật</span>}
        {mediaMode === 'image' && visibleGallery.length > 1 && <div className="vdetail__media-strip" aria-label={`Ảnh ${mediaView === 'interior' ? 'nội thất' : 'ngoại thất'}`}>
          {visibleGallery.map((a) => <button type="button" key={a.id} aria-pressed={a.id === (galleryId ?? visibleGallery[0]?.id)} aria-label={a.label} onClick={() => setGalleryId(a.id)}><span className="vdetail__thumb-photo" style={{ backgroundImage: `url(${a.url})` }} /></button>)}
        </div>}
      </section>
      </VehicleMediaViewer>

        <section className="vdetail__config" aria-label="Cấu hình xe" data-vehicle-id={vehicle.id} data-variant-id={variant.id}>
          <div className="vdetail__config-heading">
            <div><span className="v-eyebrow">CẤU HÌNH XE</span><h2>Phiên bản & màu</h2></div>
          </div>
          <div className="vdetail__config-scroll">
          <div className="vdetail__config-group">
            <h3>{t('lead.version')}</h3>
            <div className="vdetail__variant-options" role="tablist" aria-label={t('lead.version')}>
              {sortedVariants.map((v) => <button key={v.id} type="button" role="tab" aria-selected={v.id === variant.id} className={`vdetail__variant${v.id === variant.id ? ' is-active' : ''}`} onClick={() => selectVariant(v.id)}>{v.name}</button>)}
            </div>
          </div>
          {colorGroups.length > 0 && <div className="vdetail__config-group">
            <h3>Màu ngoại thất{selectedGroup && <> · <span className="vdetail__paint-name">{selectedGroup.baseName}</span></>}</h3>
            <div className="vdetail__paint-options">
              {colorGroups.map((g) => {
                const isGroupActive = selectedGroup?.baseId === g.baseId;
                return (
                  <button
                    className="vdetail__paint"
                    type="button"
                    key={g.baseId}
                    title={g.baseName}
                    aria-pressed={isGroupActive}
                    onClick={() => selectBaseGroup(g)}
                  >
                    <span className="vdetail__paint-chip" style={{ '--paint': paintTint(g.baseName) } as React.CSSProperties} aria-hidden="true" />
                    <span className="sr-only">{g.baseName}</span>
                  </button>
                );
              })}
            </div>

            {selectedGroup && selectedGroup.combinations.length > 1 && (
              <div className="vdetail__roof-options" role="radiogroup" aria-label="Tùy chọn phối màu nóc">
                <span className="vdetail__roof-title">Phối màu thân / nóc:</span>
                <div className="vdetail__roof-buttons">
                  {selectedGroup.combinations.map((comb) => (
                    <button
                      key={comb.id}
                      type="button"
                      className={`vdetail__roof-btn${selectedColor?.id === comb.id ? ' is-active' : ''}`}
                      aria-pressed={selectedColor?.id === comb.id}
                      onClick={() => selectColor(comb.id)}
                    >
                      {getRoofLabel(comb.name, lang)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>}
          </div>
          <div className="vdetail__config-group">
            <h3>Góc xem</h3>
            <div className="vdetail__view-options" role="group" aria-label="Chọn góc xem xe">
              <button type="button" aria-pressed={mediaView === 'exterior' && mediaMode === 'image'} onClick={() => { setMediaView('exterior'); setGalleryId(null); setMediaMode('image'); }}>Ngoại thất ({exteriorGallery.length})</button>
              <button type="button" aria-pressed={mediaView === 'interior' && mediaMode === 'image'} onClick={() => { setMediaView('interior'); setGalleryId(null); setMediaMode('image'); }}>Nội thất ({interiorGallery.length})</button>
            </div>

            {mediaView === 'interior' && interiorColors.length > 0 && <div className="vdetail__interior-colors" aria-label="Màu nội thất đã xác minh">{interiorColors.map((c) => <span key={c.id}>{c.name}</span>)}</div>}
          </div>
        </section>
      </div>
      </div>

      <SectionRail sections={pageSections} />

      <section id="vehicle-technical" className="vdetail__technical-intro" aria-label="Thông số kỹ thuật tiêu biểu">
        <div className="vdetail__technical-heading"><h2>Thông số kỹ thuật tiêu biểu</h2><span className="vdetail__technical-variant">{variant.name}</span></div>
        {technicalFacts.length > 0 && <dl className={`vdetail__technical-grid${heroFact ? '' : ' vdetail__technical-grid--flat'}`}>
          {heroFact && <div className="vdetail__technical-hero"><dt>{technicalLabels[heroFact.attribute]}</dt><dd><FactValue fact={heroFact} lang={lang} /></dd></div>}
          {restFacts.map((f, index) => <div key={f.attribute} style={index === restFacts.length - 1 && lastSpan > 1 ? { gridColumn: `span ${lastSpan}` } : undefined}><dt>{technicalLabels[f.attribute]}</dt><dd><FactValue fact={f} lang={lang} /></dd></div>)}
        </dl>}
      </section>

      {OFFICIAL_360.has(vehicle.id) ? <div id="vehicle-3d">
        <Turntable360 vehicleName={vehicle.name} manifestUrl={`/data/showroom/${vehicle.id}.official360.json`} />
      </div> : (
      <div id="vehicle-3d">
        <TurntableComingSoon vehicleName={vehicle.name} />
      </div>
      )}

      {/* Tính năng nổi bật — fixed-geometry cards (image + text never shift) */}
      {highlights.length > 0 && (
        <motion.section id="vehicle-highlights" aria-label={t('vehicle.features')} className="vdetail__specs" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}>
          <span className="v-eyebrow">{t('vehicle.highlightsEyebrow')}</span>
          <h2 className="v-h2">{t('vehicle.features')}</h2>
          <div className="vdetail__highlights" data-count={highlights.length}>
            {highlights.map((f) => (
              <article key={f.code} className="vdetail__highlight">
                <div className="vdetail__highlight-media">
                  {f.image && <img src={f.image} alt="" loading="lazy" className="vdetail__highlight-img" />}
                </div>
                <div className="vdetail__highlight-body">
                  <strong>{f.name}</strong>
                </div>
              </article>
            ))}
          </div>
        </motion.section>
      )}

      {activeSpecGroup && <motion.section id="vehicle-equipment" aria-label="Thông số theo nhóm" className="vdetail__specs vdetail__spec-showcase" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.1 }}>
        <div className="vdetail__spec-header"><h2>Cấu hình & trang bị</h2></div>
        <div className="vdetail__spec-tabs" role="tablist" aria-label="Nhóm thông số">
          {specGroups.map((group) => <button key={group.id} type="button" role="tab" id={`spec-tab-${group.id}`} aria-controls="vehicle-spec-panel" aria-selected={activeSpecGroup.id === group.id} onClick={() => setActiveSpecGroupId(group.id)}>{group.label}</button>)}
        </div>
        <div className="vdetail__spec-content">
          <div className="vdetail__spec-visual" style={specVisual ? { backgroundImage: `linear-gradient(0deg, rgba(7, 18, 34, .72), transparent 60%), url(${specVisual})` } : undefined}><span>{vehicle.name}</span></div>
          <div className="vdetail__spec-panel" role="tabpanel" id="vehicle-spec-panel" aria-labelledby={`spec-tab-${activeSpecGroup.id}`}><h3>{activeSpecGroup.label}</h3><dl className="vdetail__rows">{activeSpecGroup.rows.map((row) => <div className="vdetail__row" key={row.id}><dt>{row.label}</dt><dd>{row.value ?? (vehicle.lifecycle_status === 'ANNOUNCED' || vehicle.lifecycle_status === 'UPCOMING' ? t('common.notAnnounced') : 'Không công bố')}</dd></div>)}</dl></div>
        </div>
      </motion.section>}

      {posterUrl && (
        <section
          id="vehicle-poster"
          className="vdetail__editorial-banner"
          aria-label={`Không gian ${vehicle.name}`}
          style={{ backgroundImage: editorialVideo ? `url(${posterUrl})` : `linear-gradient(90deg, rgba(4, 13, 26, .83), rgba(4, 13, 26, .12) 76%), url(${posterUrl})` }}
        >
          {editorialVideo && <>
            <video ref={editorialVideoRef} className="vdetail__editorial-video" src={editorialVideo} poster={posterUrl} muted playsInline preload="metadata" aria-hidden="true" />
            <span className="vdetail__editorial-shade" aria-hidden="true" />
          </>}
          <div>
            <span>{vehicle.name}{posterUrl === editorialAsset?.url && editorialAsset?.metadata_json?.provenance === 'ai_concept' ? ' · Phác họa AI' : ''}</span>
            <h2>{`Khám phá ${vehicle.name} qua từng góc nhìn.`}</h2>
          </div>
        </section>
      )}

      <TestDriveBanner vehicleId={vehicle.id} variantId={variant.id} imageUrl={ctaUrl} />
      <RelatedVehicles currentId={vehicle.id} seatCount={variant.seat_count} price={variant.price_vnd} />
    </motion.div>
  );
}

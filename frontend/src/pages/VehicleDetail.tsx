/**
 * Vehicle Detail — VEYRA-inspired immersive showroom.
 * All facts from backend VariantDetail; media via VehicleImage adapter.
 * No invented hotspots: semantic detail sections instead.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { useAsync } from 'react-use';
import { getVehicle, listVehicleVariants } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { formatSeats, vehicleImageFor } from '../lib/media';
import {
  formatBatteryKwh,
  formatDistanceKm,
  formatPriceVnd,
} from '../lib/format';
import { apiErrorMessage } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { fadeUp, galleryImage } from '../lib/motion';
import type { VariantAsset, VariantDetail } from '../types/api';
import { ShowcaseCard } from '../components/vehicle/ShowcaseCard';
import { VehicleMediaViewer, type MediaMode, type SemanticViewConfig } from '../components/vehicle/showroom/VehicleMediaViewer';
import { SemanticVehicleViewer } from '../components/vehicle/showroom/SemanticVehicleViewer';
import { useVehicleExperience } from '../store/vehicleExperienceStore';
import { listVehicles } from '../api/catalogApi';
import { TestDriveBanner } from '../components/layout/TestDriveBanner';
import './VehicleDetail.css';

function formatCatalogFact(f: { value_numeric?: number | null; value_text?: string | null; unit?: string | null }): string {
  const value = f.value_text ?? (f.value_numeric == null ? '' : Number(f.value_numeric).toLocaleString('vi-VN', { maximumFractionDigits: 2 }));
  const unit = f.unit === 'airbags' ? '' : f.unit;
  return `${value}${unit && value !== unit ? ` ${unit}` : ''}`;
}

type GalleryFrame = { id: string; url: string; label: string; illustrative?: boolean };
const interiorConcepts: Record<string, string> = {
  ecvan: '/vehicles/crawl/ecvan/interior-concept-ai.png',
  nerio_green: '/vehicles/crawl/nerio_green/interior-concept-ai.png',
  lac_hong_800s: '/vehicles/crawl/lac_hong_800s/interior-concept-ai.png',
  lac_hong_900s: '/vehicles/crawl/lac_hong_900s/interior-concept-ai.png',
};
const additionalInteriorViews: Record<string, GalleryFrame[]> = {
  vf3: [
    { id: 'vf3-rear-hatch-concept', url: '/vehicles/crawl/vf3/interior-concept-rear-hatch.webp', label: 'Phác họa AI · nhìn từ cửa sau vào khoang xe', illustrative: true },
    { id: 'vf3-driver-door-concept', url: '/vehicles/crawl/vf3/interior-concept-driver-door.webp', label: 'Phác họa AI · góc cửa lái và bảng điều khiển', illustrative: true },
    { id: 'vf3-rear-bench-concept', url: '/vehicles/crawl/vf3/interior-concept-rear-bench.webp', label: 'Phác họa AI · hàng ghế sau từ cửa bên', illustrative: true },
  ],
};
const additionalColorViews: Record<string, GalleryFrame[]> = {
  vf2_infinity_blanc: [
    { id: 'vf2-white-city', url: '/vehicles/crawl/vf2/exterior-reviewed-20261008-3.webp', label: 'VF 2 Infinity Blanc trên phố' },
    { id: 'vf2-white-lake', url: '/vehicles/crawl/vf2/exterior-reviewed-20261008-5.webp', label: 'VF 2 Infinity Blanc bên hồ' },
  ],
  vf_mpv7_introspective_brown: [
    { id: 'mpv7-brown-rear', url: '/vehicles/crawl/vf_mpv7/exterior-reviewed-20261008-2.webp', label: 'VF MPV 7 Introspective Brown nhìn chéo từ sau' },
    { id: 'mpv7-brown-front', url: '/vehicles/crawl/vf_mpv7/exterior-reviewed-20261008-4.webp', label: 'VF MPV 7 Introspective Brown nhìn chéo từ trước' },
  ],
  minio_green_rose_metallic: [
    { id: 'minio-rose-lake', url: '/vehicles/crawl/minio_green/exterior-reviewed-20261008-1.webp', label: 'Minio Green Rose Metallic bên hồ' },
    { id: 'minio-rose-studio', url: '/vehicles/crawl/minio_green/exterior-reviewed-20261008-5.webp', label: 'Minio Green Rose Metallic trong không gian trưng bày' },
  ],
  minio_green_tropical_jade: [
    { id: 'minio-jade-driveway', url: '/vehicles/crawl/minio_green/exterior-reviewed-20261008-3.webp', label: 'Minio Green Tropical Jade nhìn chéo trước trên lối đi' },
    { id: 'minio-jade-street', url: '/vehicles/crawl/minio_green/exterior-reviewed-20261008-4.webp', label: 'Minio Green Tropical Jade nhìn chéo trước trên phố' },
  ],
  vf6_solar_ruby: [
    { id: 'vf6-solar-ruby-coast-1', url: '/vehicles/crawl/vf6/exterior-reviewed-20261008-2.webp', label: 'VF 6 Solar Ruby bên đường ven biển' },
    { id: 'vf6-solar-ruby-coast-2', url: '/vehicles/crawl/vf6/exterior-reviewed-20261008-5.webp', label: 'VF 6 Solar Ruby nhìn chéo phía trước' },
  ],
  vf6_infinity_blanc: [
    { id: 'vf6-white-country', url: '/vehicles/crawl/vf6/exterior-reviewed-20261008-1.webp', label: 'VF 6 Infinity Blanc trên đường sỏi đồng cỏ' },
    { id: 'vf6-white-mountain', url: '/vehicles/crawl/vf6/exterior-reviewed-20261008-6.webp', label: 'VF 6 Infinity Blanc trên đường đèo núi' },
  ],
  vf7_zenith_grey: [
    { id: 'vf7-grey-villa', url: '/vehicles/crawl/vf7/exterior-reviewed-20261008-1.webp', label: 'VF 7 Zenith Grey trong khuôn viên biệt thự' },
    { id: 'vf7-grey-highway', url: '/vehicles/crawl/vf7/exterior-reviewed-20261008-4.webp', label: 'VF 7 Zenith Grey nhìn chéo sau trên cao tốc' },
  ],
  vf7_solar_ruby: [
    { id: 'vf7-red-night', url: '/vehicles/crawl/vf7/exterior-reviewed-20261008-5.webp', label: 'VF 7 Solar Ruby chạy đêm trong đô thị' },
    { id: 'vf7-red-ramp', url: '/vehicles/crawl/vf7/vf7_hero_banner.webp', label: 'VF 7 Solar Ruby trên đường uốn lượn nhìn từ trên cao' },
  ],
  vf9_jet_black: [
    { id: 'vf9-black-driveway', url: '/vehicles/crawl/vf9/exterior-reviewed-20261008-2.webp', label: 'VF 9 Jet Black nhìn từ trên xuống trong sân biệt thự' },
    { id: 'vf9-black-pool', url: '/vehicles/crawl/vf9/exterior-reviewed-20261008-3.webp', label: 'VF 9 Jet Black bên hồ nước biệt thự' },
  ],
  vf9_solar_ruby: [
    { id: 'vf9-ruby-road', url: '/vehicles/crawl/vf9/exterior-reviewed-20261008-4.webp', label: 'VF 9 Solar Ruby nhìn chéo trước trên đường ngoại ô' },
    { id: 'vf9-ruby-overhead', url: '/vehicles/crawl/vf9/vf9_bottom_banner.webp', label: 'VF 9 Solar Ruby nhìn từ trên cao phía sau trên cao tốc' },
  ],
  vf3_summer_yellow: [
    { id: 'vf3-summer-yellow-rear', url: '/vehicles/crawl/vf3/exterior-reviewed-20261008-1.webp', label: 'VF 3 Summer Yellow nhìn chéo từ sau' },
    { id: 'vf3-summer-yellow-front', url: '/vehicles/crawl/vf3/exterior-reviewed-20261008-3.webp', label: 'VF 3 Summer Yellow nhìn chéo từ trước' },
  ],
  vf3_solar_ruby: [
    { id: 'vf3-solar-ruby-front-ai', url: '/vehicles/crawl/vf3/vf3_solar_ruby_front_ai.webp', label: 'Phác họa AI · VF 3 Solar Ruby nhìn chéo từ trước', illustrative: true },
    { id: 'vf3-solar-ruby-rear-ai', url: '/vehicles/crawl/vf3/vf3_solar_ruby_rear_ai.webp', label: 'Phác họa AI · VF 3 Solar Ruby nhìn chéo từ sau', illustrative: true },
  ],
  vf5_solar_ruby: [
    { id: 'vf5-red-studio', url: '/vehicles/crawl/vf5/aac90732d0d95b76.webp', label: 'VF 5 Solar Ruby trong không gian trưng bày' },
    { id: 'vf5-red-city-concept', url: '/vehicles/crawl/vf5/exterior-city-concept-ai.png', label: 'Phác họa AI · VF 5 Solar Ruby trong đêm đô thị', illustrative: true },
  ],
  vf_wild_solar_ruby: [
    { id: 'vf-wild-red-dust', url: '/vehicles/crawl/vf_wild/exterior-dust-rear.webp', label: 'VF Wild Solar Ruby vượt qua cồn cát, nhìn từ sau' },
    { id: 'vf-wild-red-canyon', url: '/vehicles/crawl/vf_wild/exterior-canyon-rear.webp', label: 'VF Wild Solar Ruby trên đường hẻm núi, nhìn chéo từ sau' },
  ],
  vf_wild_stealth_gray: [
    { id: 'vf-wild-gray-desert', url: '/vehicles/crawl/vf_wild/exterior-desert-side.webp', label: 'VF Wild Stealth Gray lướt trên cồn cát' },
    { id: 'vf-wild-gray-river', url: '/vehicles/crawl/general/banner_vf_wild_hero.webp', label: 'VF Wild Stealth Gray vượt suối địa hình' },
  ],
  herio_green_solar_ruby: [
    { id: 'herio-ruby-studio', url: '/vehicles/crawl/herio_green/exterior-reviewed-20261008-2.webp', label: 'Herio Green Solar Ruby trong không gian studio' },
    { id: 'herio-ruby-showroom', url: '/vehicles/crawl/herio_green/exterior-reviewed-20261008-3.webp', label: 'Herio Green Solar Ruby trên sàn trưng bày' },
  ],
};
const referenceColorImages: Record<string, string> = {
  vfe34_vinfast_blue: '/vehicles/crawl/vfe34/vfe34_vinfast_blue.webp',
  vfe34_deep_ocean: '/vehicles/crawl/vfe34/vfe34_deep_ocean.webp',
  vfe34_brahminy_white: '/vehicles/crawl/vfe34/vfe34_brahminy_white.webp',
  vfe34_desat_silver: '/vehicles/crawl/vfe34/vfe34_desat_silver.webp',
};
function galleryFrames(items: VariantAsset[], fallback: string | null, illustrative = false): GalleryFrame[] {
  const seen = new Set<string>();
  const frames: GalleryFrame[] = items.filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  }).map((item, index) => ({ id: item.id ?? `${item.url}-${index}`, url: item.url, label: item.metadata_json?.alt_text ?? `Ảnh ${index + 1}`, illustrative: item.metadata_json?.provenance === 'ai_concept' }));
  if (frames.length === 0 && fallback) frames.push({ id: fallback, url: fallback, label: illustrative ? 'Phác họa nội thất bằng AI' : 'Ảnh xe', illustrative });
  return frames;
}

const detailSections = [
  { id: 'vehicle-technical', label: 'Thông số tiêu biểu' },
  { id: 'vehicle-3d', label: 'Không gian 3D' },
  { id: 'vehicle-equipment', label: 'Cấu hình & trang bị' },
];

function DetailNavigation() {
  return <nav className="vdetail__section-nav" aria-label="Đi tới nội dung xe">{detailSections.map((section) =>
    <button key={section.id} type="button" onClick={() => document.getElementById(section.id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })}>{section.label}</button>
  )}</nav>;
}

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
    <section aria-label={t('vehicle.related')}>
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
  const { t } = useTranslation();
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

  const vehicle = detail.value ?? null;
  const variant: VariantDetail | null = useMemo(() => {
    if (!vehicle) return null;
    return vehicle.variants.find((v) => v.id === variantId) ?? vehicle.variants[0] ?? null;
  }, [vehicle, variantId]);
  const sortedVariants = useMemo(
    () => [...(vehicle?.variants ?? [])].sort((a, b) => a.seat_count - b.seat_count || a.name.localeCompare(b.name, 'vi')),
    [vehicle],
  );
  const colors = (variant?.colors ?? vehicle?.colors ?? []).filter((c) => c.color_type === 'exterior' && (!c.variant_ids?.length || c.variant_ids.includes(variant?.id ?? '')));
  const interiorColors = (variant?.colors ?? vehicle?.colors ?? []).filter((c) => c.color_type === 'interior' && (!c.variant_ids?.length || c.variant_ids.includes(variant?.id ?? '')));
  const selectedColor = colors.find((c) => c.id === colorId) ?? colors.find((c) => c.image_url) ?? colors[0];
  const assets = useMemo(() => variant?.assets ?? [], [variant]);
  const hero = assets.find((a) => a.asset_type === 'VEHICLE_DETAIL_HERO');
  const gallery = assets.filter((a) => ['CATALOG_PRIMARY', 'VEHICLE_DETAIL_HERO', 'VEHICLE_INTERIOR', 'VEHICLE_EXTERIOR', 'VEHICLE_COLOR', 'LIFESTYLE', 'FEATURE_IMAGE', 'TECHNICAL'].includes(a.asset_type) && (a.metadata_json?.width ?? 800) >= 600);
  const interiorGallery = [...galleryFrames(gallery.filter((a) => a.asset_type === 'VEHICLE_INTERIOR').sort((a, b) =>
    Number(a.metadata_json?.provenance === 'ai_concept') - Number(b.metadata_json?.provenance === 'ai_concept') ||
    (a.sort_order ?? 999) - (b.sort_order ?? 999)), interiorConcepts[vehicleId] ?? null, !!interiorConcepts[vehicleId]), ...(additionalInteriorViews[vehicleId] ?? [])];
  const selectedPaintAssets = gallery.filter((a) => a.asset_type === 'VEHICLE_COLOR' && a.color_code === selectedColor?.id);
  const uncoloredExteriorAssets = gallery.filter((a) => a.asset_type !== 'VEHICLE_INTERIOR' && a.asset_type !== 'VEHICLE_COLOR' && !a.color_code);
  const exteriorGallery = selectedColor
    ? [...galleryFrames(selectedPaintAssets, selectedColor.image_url ?? null), ...(additionalColorViews[selectedColor.id] ?? [])]
    : galleryFrames(uncoloredExteriorAssets, vehicle?.primary_image_url ?? vehicleImageFor(vehicleId) ?? null);
  const visibleGallery = mediaView === 'interior' ? interiorGallery : exteriorGallery;
  const galleryAsset = visibleGallery.find((a) => a.id === galleryId);
  const heroUrl = (galleryAsset ?? visibleGallery[0])?.url;

  /* Semantic view configuration - generic support for vehicles with real semantic maps */
  const semanticViews = useMemo((): SemanticViewConfig[] => {
    if (!vehicle) return [];
    const vehicleId = vehicle.id;
    const views: SemanticViewConfig[] = [];

    // Check if exterior semantic map exists for this vehicle
    const exteriorMapFile = `${vehicleId}.exterior.semantic.json`;
    views.push({ id: 'exterior', label: 'Ngoại thất', type: 'exterior', semanticMapFile: exteriorMapFile });

    // Add interior semantic view only if the interior banner image exists and interior map exists
    if (assets.some((a) => a.asset_type === 'VEHICLE_INTERIOR')) {
      const interiorMapFile = `${vehicleId}.interior.semantic.json`;
      views.push({ id: 'interior', label: 'Nội thất', type: 'interior', semanticMapFile: interiorMapFile });
    }
    return views;
  }, [vehicle, assets]);

  const technicalFacts = (variant?.facts ?? []).filter((f) => f.verification_status === 'verified' && [
    'length_mm', 'width_mm', 'height_mm', 'wheelbase_mm', 'ground_clearance_mm',
    'max_power_kw', 'max_torque_nm', 'drivetrain', 'airbag_count', 'cargo_capacity_l', 'dc_max_kw',
  ].includes(f.attribute) && (f.value_numeric != null || f.value_text)).slice(0, 8);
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
    value: formatCatalogFact(f),
  }));
  const specGroups = (variant?.spec_groups?.length ? variant.spec_groups : [{ id: 'verified-facts', label: 'Thông số đã xác minh', rows: fallbackSpecRows }]).filter((group) => group.rows.length > 0);
  const activeSpecGroup = specGroups.find((group) => group.id === activeSpecGroupId) ?? specGroups[0];
  const bannerAsset = assets.find((asset) => asset.asset_type === 'VEHICLE_EXTERIOR' && asset.metadata_json?.provenance !== 'ai_concept');
  const specVisuals = [...new Set(assets.filter((asset) => ['VEHICLE_EXTERIOR', 'VEHICLE_INTERIOR', 'VEHICLE_DETAIL_HERO', 'LIFESTYLE'].includes(asset.asset_type) && (asset.metadata_json?.width ?? 800) >= 600).map((asset) => asset.url))];
  const specVisual = selectedColor
    ? exteriorGallery[specGroups.findIndex((group) => group.id === activeSpecGroup?.id) % exteriorGallery.length]?.url
    : specVisuals[specGroups.findIndex((group) => group.id === activeSpecGroup?.id) % specVisuals.length] ?? vehicle?.primary_image_url ?? vehicleImageFor(vehicleId);
  const editorialFrame = selectedColor ? exteriorGallery.find((frame) => frame.illustrative) ?? exteriorGallery[0] : null;
  const editorialUrl = editorialFrame?.url ?? (!selectedColor ? bannerAsset?.url : null);
  function selectVariant(id: string) {
    const next = new URLSearchParams(searchParams);
    next.set('variant', id);
    const nextVariant = vehicle?.variants.find((v) => v.id === id);
    if (!nextVariant?.colors?.some((c) => c.id === colorId)) next.delete('color');
    setGalleryId(null);
    setSearchParams(next, { replace: true });
  }

  // Feature highlights: select key verified features across distinct engineering categories
  // (ADAS / Driver Assistance, Safety / Brakes, Powertrain / Battery, Lighting, Cockpit / Comfort).
  // Each category is paired with high-definition engineering CAD layouts or authentic component images.
  const highlights = useMemo(() => {
    const interiorAsset = assets.find((a) => a.asset_type === 'VEHICLE_INTERIOR')?.url;
    const cover = selectedColor?.image_url ?? hero?.url ?? vehicle?.primary_image_url ?? null;
    const allFeatures = variant?.features ?? [];
    if (allFeatures.length === 0) return [];

    const getTechAsset = (f: { name?: string | null; code?: string | null; category?: string | null }): { image: string; type: string } | null => {
      const text = `${f.code || ''} ${f.name || ''} ${f.category || ''}`.toLowerCase();
      if (f.code === 'camera_360' || text.includes('camera 360') || text.includes('cam 360')) {
        return { image: '/images/tech/surround-camera-v2.webp', type: 'camera360' };
      }
      if (f.code === 'rear_camera' || text.includes('camera lùi') || text.includes('cam lùi')) {
        return { image: '/images/tech/rear-camera-v2.webp', type: 'rearCamera' };
      }
      if (text.includes('không dây') || text.includes('wireless')) {
        return { image: '/images/tech/smart-cockpit.jpg', type: 'cockpit' };
      }
      if (f.code === 'abs' || text.includes('chống bó cứng')) {
        return { image: '/images/tech/abs-wheel-v2.webp', type: 'abs' };
      }
      if (f.code === 'ebd' || text.includes('phân phối lực phanh')) {
        return { image: '/images/tech/ebd-brake-cutaway-v2.webp', type: 'ebd' };
      }
      if (text.includes('phanh tái tạo') || text.includes('regenerative_braking')) {
        return { image: '/images/tech/regenerative-braking-concept-20261008.png', type: 'regeneration' };
      }
      if (text.includes('phanh') || text.includes('brake') || text.includes('abs') || text.includes('ebd')) {
        return { image: '/images/tech/ebd-brake-cutaway-v2.webp', type: 'brake' };
      }
      if (text.includes('đèn') || text.includes('headlight') || text.includes('matrix') || text.includes('drl') || text.includes('led')) {
        return { image: '/images/tech/headlight-road-v2.webp', type: 'lighting' };
      }
      if (text.includes('pin') || text.includes('battery') || text.includes('sạc nhanh') || text.includes('sạc ac') || text.includes('dc_fast') || text.includes('bms') || text.includes('nhiệt')) {
        return { image: '/images/tech/battery-pack.jpg', type: 'battery' };
      }
      if (text.includes('adas') || text.includes('camera') || text.includes('radar') || text.includes('cảm biến') || text.includes('sensor') || text.includes('hỗ trợ lái') || text.includes('đỗ xe') || text.includes('điểm mù') || text.includes('biển báo') || text.includes('làn')) {
        return { image: '/images/tech/adas-sensor.jpg', type: 'adas' };
      }
      if (text.includes('động cơ') || text.includes('motor') || text.includes('truyền động') || text.includes('dẫn động') || text.includes('powertrain') || text.includes('axle')) {
        return { image: '/images/tech/electric-motor.jpg', type: 'motor' };
      }
      if (text.includes('màn hình') || text.includes('cockpit') || text.includes('giải trí') || text.includes('trợ lý') || text.includes('carplay') || text.includes('âm thanh') || text.includes('tiện nghi') || text.includes('comfort') || text.includes('ghế') || text.includes('dẫn đường') || text.includes('navigation')) {
        return { image: '/images/tech/smart-cockpit.jpg', type: 'cockpit' };
      }
      return null;
    };

    // Show distinct technical systems without reusing a picture for unrelated features.
    const selected: Array<{ feature: (typeof allFeatures)[0]; image: string }> = [];
    const priorityCategories = ['camera360', 'rearCamera', 'abs', 'ebd', 'lighting', 'adas', 'regeneration', 'cockpit', 'battery', 'motor', 'brake'];

    for (const targetType of priorityCategories) {
      if (selected.length >= 6) break;
      const match = allFeatures.find((f) => {
        const info = getTechAsset(f);
        return info && info.type === targetType && !selected.some((s) => s.feature.code === f.code || s.image === info.image);
      });
      if (match) {
        const info = getTechAsset(match)!;
        selected.push({ feature: match, image: info.image });
      }
    }

    // Fill available slots with distinct visuals only.
    if (selected.length < 6) {
      for (const f of allFeatures) {
        if (selected.length >= 6) break;
        if (selected.some((s) => s.feature.code === f.code)) continue;
        const info = getTechAsset(f);
        const image = info?.image ?? (f.category?.toLowerCase().includes('comfort') ? (interiorAsset ?? cover) : cover);
        if (image && !selected.some((item) => item.image === image)) {
          selected.push({ feature: f, image });
        }
      }
    }

    return selected.map((s) => ({
      ...s.feature,
      image: s.image,
    }));
  }, [variant, assets, hero, vehicle, selectedColor]);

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
    const rawReferenceColors = (vehicle.colors ?? []).filter((color) => color.color_type === 'exterior');
    const referenceColors = rawReferenceColors.map((color) => ({
      ...color,
      image_url: color.image_url ?? referenceColorImages[color.id] ?? null,
    }));
    const referenceColor = referenceColors.find((color) => color.id === colorId) ?? referenceColors.find((color) => color.image_url);
    const referenceInteriors: Record<string, string[]> = {
      vfe34: ['/vehicles/crawl/vfe34/interior-20261007-1.jpg'],
      lac_hong_900lx: [1, 2, 3].map((index) => `/vehicles/crawl/lac_hong_900lx/interior-20261007-${index}.jpg`),
    };
    const interiorPhotos = galleryFrames((referenceInteriors[vehicle.id] ?? []).map((url) => ({ url, asset_type: 'VEHICLE_INTERIOR' })), interiorConcepts[vehicle.id] ?? null, !!interiorConcepts[vehicle.id]);
    const referenceInterior = interiorPhotos.find((frame) => frame.id === galleryId) ?? interiorPhotos[0];
    const exteriorPhotos = galleryFrames([], referenceColor?.image_url ?? (vehicle.id === 'vfe34' ? vehicleImageFor(vehicle.id) : null) ?? vehicle.primary_image_url ?? vehicleImageFor(vehicle.id) ?? null);
    const referenceExterior = exteriorPhotos.find((frame) => frame.id === galleryId) ?? exteriorPhotos[0];
    const referenceFrame = mediaView === 'interior' ? referenceInterior : referenceExterior;
    const status: Record<string, string> = {
      CURRENT: 'Đang mở bán', UPCOMING: 'Sắp mở bán', ANNOUNCED: 'Sắp mở bán',
      SPECIAL_ORDER: 'Đặt hàng riêng', HISTORICAL_REFERENCE: 'Mẫu tham khảo',
    };
    return (
      <motion.div className="vdetail" variants={fadeUp} initial="hidden" animate="show">
        <div className="vdetail__top">
        <div className="vdetail__hero vdetail__hero--no-variant">
          <div className="vdetail__intro"><p className="v-eyebrow">{t('vehicle.catalogCrumb')} / {vehicle.name}</p><h1 className="v-h1 vdetail__title">{vehicle.name}</h1>
            <p className="v-lede">{vehicle.description ?? 'Thông tin phiên bản và thông số kỹ thuật đang được cập nhật.'}</p>
            <span className="inv-item__status">{status[vehicle.lifecycle_status ?? ''] ?? 'Thông tin đang cập nhật'}</span>
          </div>
          <div className="vdetail__stage vdetail__stage--no-variant">{referenceFrame ? <img src={referenceFrame.url} alt={referenceFrame.label} className="vdetail__photo" /> : <div className="vdetail__media-missing"><strong>Ảnh đang cập nhật</strong><span>Chưa có hình ảnh được xác minh cho {vehicle.name}.</span></div>}
            {referenceFrame?.illustrative && <span className="vdetail__concept-note">Phác họa AI · không phải ảnh xe thật</span>}
            {(mediaView === 'interior' ? interiorPhotos : exteriorPhotos).length > 1 && <div className="vdetail__media-strip" aria-label={`Ảnh ${mediaView === 'interior' ? 'nội thất' : 'ngoại thất'}`}>{(mediaView === 'interior' ? interiorPhotos : exteriorPhotos).map((frame, index) => <button type="button" key={frame.id} aria-label={frame.label || `Ảnh ${index + 1}`} aria-pressed={frame.id === referenceFrame.id} onClick={() => setGalleryId(frame.id)}><span className="vdetail__thumb-photo" style={{ backgroundImage: `url(${frame.url})` }} /></button>)}</div>}
          </div>
        <section className="vdetail__config" aria-label="Cấu hình xe"><div className="vdetail__config-heading"><div><span className="v-eyebrow">CẤU HÌNH XE</span><h2>Chọn góc xem</h2></div></div>
          <div className="vdetail__config-scroll">
          {referenceColors.length > 0 && <div className="vdetail__config-group"><h3>Màu ngoại thất</h3><div className="vdetail__paint-options">{referenceColors.map((c) => <button type="button" className="vdetail__paint" key={c.id} title={c.name} aria-pressed={referenceColor?.id === c.id} onClick={() => { const next = new URLSearchParams(searchParams); next.set('color', c.id); setGalleryId(null); setMediaView('exterior'); setSearchParams(next, { replace: true }); }}>{c.image_url && <img src={c.image_url} alt="" loading="lazy" />}<span>{c.name}</span>{!c.image_url && <small>Ảnh đang cập nhật</small>}</button>)}</div></div>}
          </div>
          <div className="vdetail__config-group"><h3>Góc xem</h3><div className="vdetail__view-options" role="group" aria-label="Chọn góc xem xe"><button type="button" aria-pressed={mediaView === 'exterior'} onClick={() => { setMediaView('exterior'); setGalleryId(null); }}>Ngoại thất ({exteriorPhotos.length})</button><button type="button" aria-pressed={mediaView === 'interior'} onClick={() => { setMediaView('interior'); setGalleryId(null); }}>Nội thất ({interiorPhotos.length})</button></div>
          </div>
        </section>
        </div>
        </div>
        <section className="vdetail__3d" aria-label={`Không gian 3D ${vehicle.name}`}><div className="vdetail__3d-heading"><span className="v-eyebrow">SẮP RA MẮT</span><h2>Không gian trải nghiệm 3D</h2><p>Khu vực dành cho mô hình 3D của {vehicle.name}</p></div><div className="vdetail__3d-frame" aria-label="Khung trống dành cho mô hình 3D"><span>3D</span></div></section>
        <section className="vdetail__specs"><h2 className="v-h2">Thông tin mẫu xe</h2><p>Phiên bản và thông số chi tiết của mẫu xe này sẽ được bổ sung khi có dữ liệu xác thực.</p>
          <Link to="/catalog"><Button variant="secondary">{t('vehicle.back')}</Button></Link>
        </section>
      </motion.div>
    );
  }

  const keySpecs = [
    { label: t('common.priceFrom'), value: formatPriceVnd(variant.price_vnd) },
    { label: t('catalog.seats'), value: formatSeats(variant.seat_count) },
    ...(variant.range_km != null ? [{ label: t('vehicle.range'), value: formatDistanceKm(variant.range_km) }] : []),
    ...(variant.battery_kwh != null ? [{ label: t('vehicle.battery'), value: formatBatteryKwh(variant.battery_kwh) }] : []),
  ];

  return (
    <motion.div className="vdetail" variants={fadeUp} initial="hidden" animate="show">
      <div className="vdetail__top">
      {/* Editorial intro */}
      <div className="vdetail__hero">
      <div className="vdetail__intro vdetail__intro--center">
        <div>
          <p className="v-eyebrow">{t('vehicle.catalogCrumb')} / {vehicle.name}</p>
          <h1 className="v-h1 vdetail__title">{vehicle.name}</h1>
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
            alt={mediaView === 'interior' ? (galleryAsset ?? interiorGallery[0])?.label ?? `Nội thất ${vehicle.name}` : galleryAsset?.label ?? (selectedColor ? `${vehicle.name} — ${selectedColor.name}` : hero?.metadata_json?.alt_text ?? vehicle.name)}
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
        </AnimatePresence> : <div className="vdetail__media-missing"><strong>Ảnh {mediaView === 'interior' ? 'nội thất' : `màu ${selectedColor?.name ?? 'ngoại thất'}`} đang cập nhật</strong><span>Chưa có hình ảnh phù hợp cho {vehicle.name}.</span></div>}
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
          {colors.length > 0 && <div className="vdetail__config-group">
            <h3>Màu ngoại thất</h3>
            <div className="vdetail__paint-options">
              {colors.map((c) => <button className="vdetail__paint" type="button" key={c.id} title={c.name} aria-pressed={selectedColor?.id === c.id} onClick={() => { const next = new URLSearchParams(searchParams); next.set('color', c.id); next.set('variant', variant.id); setGalleryId(null); setMediaView('exterior'); setMediaMode('image'); setSearchParams(next, { replace: true }); }}>
                {c.image_url && <img src={c.image_url} alt="" loading="lazy" />}
                <span>{c.name}</span>
                {!c.image_url && <small>Ảnh đang cập nhật</small>}
              </button>)}
            </div>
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

      <DetailNavigation />

      <section id="vehicle-technical" className="vdetail__technical-intro" aria-label="Thông số kỹ thuật tiêu biểu">
        <div className="vdetail__technical-heading"><span className="v-eyebrow">DỮ LIỆU ĐÃ XÁC MINH</span><h2>Thông số kỹ thuật tiêu biểu</h2><p>Chi tiết theo phiên bản {variant.name}. Chọn từng nhóm bên dưới để xem thêm cấu hình và trang bị.</p></div>
        {technicalFacts.length > 0 ? <dl className="vdetail__technical-grid">{technicalFacts.map((f) => <div key={f.attribute}><dt>{technicalLabels[f.attribute]}</dt><dd>{formatCatalogFact(f)}</dd></div>)}</dl> : <p className="vdetail__technical-empty">Thông số kỹ thuật chi tiết đang được đối chiếu với nguồn chính thức.</p>}
      </section>

      {/* Dedicated 3D / Interactive Experience Section — hosts Semantic Vehicle Experience (Tier 1) */}
      <section id="vehicle-3d" className="vdetail__3d" aria-label={`Không gian trải nghiệm ${vehicle.name}`}>
        <div className="vdetail__3d-heading">
          <span className="v-eyebrow">SẮP RA MẮT</span>
          <h2>Không gian trải nghiệm 3D</h2>
          <p>Khu vực dành cho mô hình 3D của {vehicle.name} · {variant.name}</p>
        </div>
        {semanticViews.length > 0 ? (
          <>
            <div className="vdetail__3d-view-selector" role="tablist" aria-label={t('showroom.semanticViewLabel')}>
              {semanticViews.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={mediaView === v.id}
                  className={`v-pillbtn vdetail__3d-view-tab${mediaView === v.id ? ' is-active' : ''}`}
                  onClick={() => {
                    setMediaView(v.id);
                    setGalleryId(null);
                    setMediaMode('image');
                  }}
                >
                  {t(`showroom.semanticView.${v.id}`, { defaultValue: v.label })}
                </button>
              ))}
            </div>
            <SemanticVehicleViewer
              vehicleId={vehicle.id}
              vehicleName={vehicle.name}
              variantId={variant.id}
              variantName={variant.name}
              view={mediaView === 'interior' ? 'interior' : 'exterior'}
              semanticView={mediaView}
              availableSemanticViews={semanticViews}
            />
          </>
        ) : (
          <div className="vdetail__3d-frame" aria-label="Khung trống dành cho mô hình 3D">
            <span>3D</span>
            <p className="vdetail__3d-placeholder">{t('vehicle.3dComingSoon')}</p>
          </div>
        )}
      </section>

      {/* Tính năng nổi bật — fixed-geometry cards (image + text never shift) */}
      {highlights.length > 0 && (
        <motion.section aria-label={t('vehicle.features')} className="vdetail__specs" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}>
          <span className="v-eyebrow">{t('vehicle.highlightsEyebrow', { defaultValue: 'TRANG BỊ TIÊU BIỂU' })}</span>
          <h2 className="v-h2">{t('vehicle.features')}</h2>
          <div className="vdetail__highlights">
            {highlights.map((f) => (
              <article key={f.code} className="vdetail__highlight">
                <div className="vdetail__highlight-media">
                  {f.image && <img src={f.image} alt="" loading="lazy" className="vdetail__highlight-img" />}
                </div>
                <div className="vdetail__highlight-body">
                  <strong>{f.name}</strong>
                  {f.image.startsWith('/images/tech/') && <small>Hình minh họa công nghệ</small>}
                </div>
              </article>
            ))}
          </div>
        </motion.section>
      )}

      {activeSpecGroup && <motion.section id="vehicle-equipment" aria-label="Thông số theo nhóm" className="vdetail__specs vdetail__spec-showcase" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.1 }}>
        <div className="vdetail__spec-header"><h2>Cấu hình & trang bị</h2><p>Chọn từng nhóm để xem thông tin của {variant.name}.</p></div>
        <div className="vdetail__spec-tabs" role="tablist" aria-label="Nhóm thông số">
          {specGroups.map((group) => <button key={group.id} type="button" role="tab" id={`spec-tab-${group.id}`} aria-controls="vehicle-spec-panel" aria-selected={activeSpecGroup.id === group.id} onClick={() => setActiveSpecGroupId(group.id)}>{group.label}</button>)}
        </div>
        <div className="vdetail__spec-content">
          <div className="vdetail__spec-visual" style={{ backgroundImage: `linear-gradient(0deg, rgba(7, 18, 34, .72), transparent 60%), url(${specVisual})` }}><span>{vehicle.name}</span></div>
          <div className="vdetail__spec-panel" role="tabpanel" id="vehicle-spec-panel" aria-labelledby={`spec-tab-${activeSpecGroup.id}`}><h3>{activeSpecGroup.label}</h3><dl className="vdetail__rows">{activeSpecGroup.rows.map((row) => <div className="vdetail__row" key={row.id}><dt>{row.label}</dt><dd>{row.value ?? 'Chưa có thông tin'}</dd></div>)}</dl></div>
        </div>
      </motion.section>}

      {editorialUrl && <section className="vdetail__editorial-banner" aria-label={`Không gian ${vehicle.name}`} style={{ backgroundImage: `linear-gradient(90deg, rgba(4, 13, 26, .83), rgba(4, 13, 26, .12) 76%), url(${editorialUrl})` }}><div><span>{vehicle.name}{editorialFrame?.illustrative ? ' · Phác họa AI' : ''}</span><h2>{vehicle.description || `Khám phá ${vehicle.name} qua từng góc nhìn.`}</h2></div></section>}


      <TestDriveBanner variantId={variant.id} imageUrl={selectedColor?.image_url ?? hero?.url ?? vehicle.primary_image_url ?? undefined} />
      <RelatedVehicles currentId={vehicle.id} seatCount={variant.seat_count} price={variant.price_vnd} />
    </motion.div>
  );
}

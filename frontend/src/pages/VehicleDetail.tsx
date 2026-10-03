/**
 * Vehicle Detail — VEYRA-inspired immersive showroom.
 * All facts from backend VariantDetail; media via VehicleImage adapter.
 * No invented hotspots: semantic detail sections instead.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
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
import { fadeUp } from '../lib/motion';
import type { VariantDetail } from '../types/api';
import { Accordion } from '../components/ui/Accordion';
import { ShowcaseCard } from '../components/vehicle/ShowcaseCard';
import { listVehicles } from '../api/catalogApi';
import { TestDriveBanner } from '../components/layout/TestDriveBanner';
import './VehicleDetail.css';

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
  const navigate = useNavigate();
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
  const [galleryGroup, setGalleryGroup] = useState('all');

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
  const selectedColor = colors.find((c) => c.id === colorId);
  const assets = variant?.assets ?? [];
  const hero = assets.find((a) => a.asset_type === 'VEHICLE_DETAIL_HERO');
  const heroUrl = vehicle?.id === 'vfe34'
    ? vehicleImageFor(vehicle.id)
    : selectedColor?.image_url ?? hero?.url ?? vehicle?.primary_image_url ?? vehicleImageFor(vehicle?.id);
  const gallery = assets.filter((a) => ['VEHICLE_INTERIOR', 'VEHICLE_EXTERIOR', 'LIFESTYLE', 'FEATURE_IMAGE', 'TECHNICAL'].includes(a.asset_type));
  const visibleGallery = gallery.filter((a) => galleryGroup === 'all' || a.asset_type === galleryGroup);
  const galleryAsset = visibleGallery.find((a) => a.id === galleryId) ?? visibleGallery[0];
  function selectVariant(id: string) {
    const next = new URLSearchParams(searchParams);
    next.set('variant', id);
    const nextVariant = vehicle?.variants.find((v) => v.id === id);
    if (!nextVariant?.colors?.some((c) => c.id === colorId)) next.delete('color');
    setSearchParams(next, { replace: true });
  }

  // Feature highlights: first verified features from driver-assistance and
  // safety categories, then others — factual names only, real assets only.
  const highlights = useMemo(() => {
    const rank = (category: string) => {
      const c = (category || '').toLowerCase();
      if (c.includes('adas') || c.includes('hỗ trợ lái')) return 0;
      if (c.includes('safety') || c.includes('an toàn')) return 1;
      if (c.includes('comfort') || c.includes('tiện nghi')) return 2;
      return 3;
    };
    const interiorAsset = assets.find((a) => a.asset_type === 'VEHICLE_INTERIOR')?.url;
    const cover = hero?.url ?? vehicle?.primary_image_url ?? null;
    return [...(variant?.features ?? [])]
      .sort((a, b) => rank(a.category ?? '') - rank(b.category ?? ''))
      .slice(0, 3)
      .map((f) => {
        const c = (f.category || '').toLowerCase();
        const image = c.includes('comfort') || c.includes('tiện nghi') || c.includes('entertain') || c.includes('giải trí')
          ? (interiorAsset ?? cover)
          : cover;
        return { ...f, image };
      });
  }, [variant, assets, hero, vehicle]);

  useEffect(() => {
    updateUiContext({ page: 'vehicle_detail', vehicleId, variantId: variant?.id ?? null, variantIds: [], search: '' });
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
    const status: Record<string, string> = {
      CURRENT: 'Đang mở bán', UPCOMING: 'Sắp mở bán', ANNOUNCED: 'Sắp mở bán',
      SPECIAL_ORDER: 'Đặt hàng riêng', HISTORICAL_REFERENCE: 'Mẫu tham khảo',
    };
    return (
      <motion.div className="vdetail" variants={fadeUp} initial="hidden" animate="show">
        <div className="vdetail__hero vdetail__hero--no-variant">
          <div className="vdetail__intro"><p className="v-eyebrow">{t('vehicle.catalogCrumb')} / {vehicle.name}</p><h1 className="v-h1 vdetail__title">{vehicle.name}</h1>
            <p className="v-lede">{vehicle.description ?? 'Thông tin phiên bản và thông số kỹ thuật đang được cập nhật.'}</p>
            <span className="inv-item__status">{status[vehicle.lifecycle_status ?? ''] ?? 'Thông tin đang cập nhật'}</span>
          </div>
          <div className="vdetail__stage"><img src={vehicle.primary_image_url ?? vehicleImageFor(vehicle.id) ?? ''} alt={vehicle.name} className="vdetail__photo" /></div>
        </div>
        <section className="vdetail__specs"><h2 className="v-h2">Thông tin mẫu xe</h2><p>Phiên bản và thông số chi tiết của mẫu xe này sẽ được bổ sung khi có dữ liệu xác thực.</p>
          <Link to="/catalog"><Button variant="secondary">{t('vehicle.back')}</Button></Link>
        </section>
      </motion.div>
    );
  }

  return (
    <motion.div className="vdetail" variants={fadeUp} initial="hidden" animate="show">
      {/* Editorial intro */}
      <div className="vdetail__hero">
      <div className="vdetail__intro vdetail__intro--center">
        <div>
          <p className="v-eyebrow">{t('vehicle.catalogCrumb')} / {vehicle.name}</p>
          <h1 className="v-h1 vdetail__title">{vehicle.name}</h1>
          {vehicle.description && <p className="v-lede">{vehicle.description}</p>}
          <div className="vdetail__intro-actions">
            <Button variant="primary" onClick={() => navigate(`/compare?ids=${encodeURIComponent(variant.id)}`, { state: { autoPick: true } })}>
              {t('catalog.compare')}
            </Button>
            <Link to={`/test-drive?variant=${encodeURIComponent(variant.id)}`}>
              <Button variant="secondary">{t('vehicle.book', { defaultValue: 'Đặt lịch lái thử' })}</Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Variant selector — same pill language as the exterior-color picker */}
      {vehicle.variants.length > 1 && (
        <section className="vdetail__colors" aria-label={t('lead.version')}>
          <div><span className="v-eyebrow">{t('lead.version')}</span><h2>{variant.name}</h2></div>
          <div className="vdetail__color-options" role="tablist" aria-label={t('lead.version')}>
            {sortedVariants.map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={v.id === variant.id}
                aria-pressed={v.id === variant.id}
                className={`vdetail__variant${v.id === variant.id ? ' is-active' : ''}`}
                onClick={() => selectVariant(v.id)}
              >
                {v.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Media stage with floating verified metrics */}
      <section className="vdetail__stage" aria-label={`Hình ảnh ${variant.name}`}>
        <img
          key={heroUrl}
          src={heroUrl ?? ''}
          alt={selectedColor ? `${vehicle.name} — ${selectedColor.name}` : hero?.metadata_json?.alt_text ?? vehicle.name}
          className={`vdetail__photo${selectedColor?.image_url ? ' vdetail__photo--color' : ''}`}
          fetchPriority="high"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
        <dl className="vdetail__float" aria-label={t('vehicle.specs')}>
          {[
            { label: t('common.priceFrom'), value: formatPriceVnd(variant.price_vnd) },
            { label: t('catalog.seats'), value: formatSeats(variant.seat_count) },
            { label: t('vehicle.range'), value: formatDistanceKm(variant.range_km) },
            { label: t('vehicle.battery'), value: formatBatteryKwh(variant.battery_kwh) },
          ].map((m) => (
            <div key={m.label} className="vdetail__float-item">
              <dd className="tnum">{m.value}</dd>
              <dt>{m.label}</dt>
            </div>
          ))}
        </dl>
      </section>
      </div>

      {colors.length > 0 && <section className="vdetail__colors" aria-label="Màu ngoại thất">
        <div><span className="v-eyebrow">Màu ngoại thất</span><h2>{selectedColor?.name ?? 'Chọn màu của bạn'}</h2></div>
        <div className="vdetail__color-options">{colors.map((c) => <button type="button" key={c.id} aria-pressed={selectedColor?.id === c.id} onClick={() => { const next = new URLSearchParams(searchParams); next.set('color', c.id); next.set('variant', variant.id); setSearchParams(next, { replace: true }); }}>{c.name}</button>)}</div>
      </section>}

      <section className="vdetail__overview" aria-label={t('vehicle.specs')}>
        {galleryAsset ? <div className="vdetail__gallery">
          <div className="vdetail__gallery-tabs" aria-label="Loại hình ảnh">{[['all', 'Tất cả'], ['VEHICLE_INTERIOR', 'Nội thất'], ['LIFESTYLE', 'Ngoại thất']].filter(([id]) => id === 'all' || gallery.some((a) => a.asset_type === id)).map(([id, label]) => <button type="button" key={id} aria-pressed={galleryGroup === id} onClick={() => setGalleryGroup(id)}>{label}</button>)}</div>
          <img key={galleryAsset.url} src={galleryAsset.url} alt={galleryAsset.metadata_json?.alt_text ?? vehicle.name} width={galleryAsset.metadata_json?.width} height={galleryAsset.metadata_json?.height} loading="lazy" className="vdetail__gallery-main" />
          <div className="vdetail__thumbnails">{visibleGallery.map((a) => <button type="button" key={a.id ?? a.url} aria-pressed={a.url === galleryAsset.url} aria-label={a.metadata_json?.alt_text ?? 'Xem hình ảnh'} onClick={() => setGalleryId(a.id ?? null)}><img src={a.url} alt="" loading="lazy" /></button>)}</div>
        </div> : <div className="vdetail__gallery-slot">Chưa có dữ liệu hình ảnh bổ sung</div>}
        <div><span className="v-eyebrow">{t('vehicle.catalogCrumb')}</span><h2 className="v-h2">{t('vehicle.specs')}</h2>
          <dl className="vdetail__summary">
            {[
              { label: t('common.priceFrom'), value: formatPriceVnd(variant.price_vnd) },
              { label: t('catalog.seats'), value: formatSeats(variant.seat_count) },
              { label: t('vehicle.range'), value: formatDistanceKm(variant.range_km) },
              { label: t('vehicle.battery'), value: formatBatteryKwh(variant.battery_kwh) },
            ].map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
          </dl>
        </div>
      </section>

      {/* Tính năng nổi bật — fixed-geometry cards (image + text never shift) */}
      {highlights.length > 0 && (
        <section aria-label={t('vehicle.features')} className="vdetail__specs">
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
                  <span>{t('vehicle.equippedOn', { v: variant.name, defaultValue: `Trang bị trên ${variant.name}` })}</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {!!variant.spec_groups?.length && <section aria-label="Thông số theo nhóm" className="vdetail__specs"><h2>Cấu hình & trang bị</h2>{variant.spec_groups.filter((g) => g.rows.length > 0).map((g) => <Accordion key={g.id} title={g.label}><dl className="vdetail__rows">{g.rows.map((r) => <div className="vdetail__row" key={r.id}><dt>{r.label}</dt><dd>{r.value ?? 'Chưa có thông tin'}</dd></div>)}</dl></Accordion>)}</section>}

      {/* Verified colors only — unverified rows never render (no invented swatches). */}
      {vehicle.colors?.some((c) => c.color_type === 'interior' && (!c.variant_ids?.length || c.variant_ids.includes(variant.id))) && (
        <section aria-label={t('vehicle.colors', { defaultValue: 'Màu sắc' })}>
          <h2>{t('vehicle.colors', { defaultValue: 'Màu sắc' })}</h2>
          <ul style={{ display: 'flex', flexWrap: 'wrap', gap: 8, listStyle: 'none', padding: 0, margin: 0 }}>
            {vehicle.colors.filter((c) => c.color_type === 'interior' && (!c.variant_ids?.length || c.variant_ids.includes(variant.id))).map((c) => (
              <li
                key={c.id}
                style={{ border: '1px solid var(--vf-line, #e5e7eb)', borderRadius: 999, padding: '6px 14px', fontSize: 13 }}
                title={t('vehicle.verifiedColor', { defaultValue: 'Màu đã xác minh' })}
              >
                {c.name}
              </li>
            ))}
          </ul>
        </section>
      )}

      <TestDriveBanner variantId={variant.id} imageUrl={hero?.url ?? vehicle.primary_image_url ?? undefined} />
      <RelatedVehicles currentId={vehicle.id} seatCount={variant.seat_count} price={variant.price_vnd} />
    </motion.div>
  );
}

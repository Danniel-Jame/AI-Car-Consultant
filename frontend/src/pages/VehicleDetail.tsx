/**
 * Vehicle Detail — VEYRA-inspired immersive showroom.
 * All facts from backend VariantDetail; media via VehicleImage adapter.
 * No invented hotspots: semantic detail sections instead.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAsync } from 'react-use';
import { getVehicle, listVehicleVariants } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { formatSeats, vehicleImageFor } from '../lib/media';
import {
  factLabel,
  formatBatteryKwh,
  formatDistanceKm,
  formatFactValue,
  formatPriceVnd,
  formatSeats as formatSeatsNew,
} from '../lib/format';
import { apiErrorMessage } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { LeadHandoffModal } from '../components/lead/LeadHandoffModal';
import { TestDriveModal } from '../components/lead/TestDriveModal';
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

/** Restrained geometric marker per feature group (no emoji soup). */
function groupIcon(title: string): string {
  const t = title.toLowerCase();
  if (t.includes('an toàn') || t.includes('safety') || t.includes('adas')) return '◆';
  if (t.includes('tiện nghi') || t.includes('comfort') || t.includes('nội thất')) return '●';
  if (t.includes('giải trí') || t.includes('entertain')) return '▲';
  if (t.includes('vận hành') || t.includes('performance') || t.includes('lái')) return '■';
  return '✦';
}

export function VehicleDetail() {
  const { t } = useTranslation();
  const { vehicleId = '' } = useParams();
  const navigate = useNavigate();
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const user = useAuthStore((s) => s.user);

  const detail = useAsync(async () => {
    const [vehicle, variants] = await Promise.all([getVehicle(vehicleId), listVehicleVariants(vehicleId)]);
    // Backend nests variant *summaries* in the vehicle payload; full
    // facts/features come from the variants listing.
    return { ...vehicle, variants };
  }, [vehicleId]);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [leadOpen, setLeadOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);

  const vehicle = detail.value ?? null;
  const variant: VariantDetail | null = useMemo(() => {
    if (!vehicle) return null;
    return vehicle.variants.find((v) => v.id === variantId) ?? vehicle.variants[0] ?? null;
  }, [vehicle, variantId]);

  const verifiedFacts = useMemo(
    () => (variant?.facts ?? []).filter((f) => f.verification_status === 'verified'),
    [variant],
  );

  // Feature cards grouped by backend category (names only — no invented copy)
  const featureGroups = useMemo(() => {
    const map = new Map<string, NonNullable<VariantDetail['features']>>();
    for (const f of variant?.features ?? []) {
      const key = f.category || 'Tính năng';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(f);
    }
    return [...map.entries()].map(([title, items]) => ({ title, items }));
  }, [variant]);

  // Semantic spec sections with aligned label/value rows.
  // Seat count lives on the variant row (not in facts) — prepended.
  const specGroups = useMemo(() => {
    const byAttr = new Map(verifiedFacts.map((f) => [f.attribute, f]));
    const pick = (...attrs: string[]) => attrs.filter((a) => byAttr.has(a));
    const row = (attribute: string) => {
      const f = byAttr.get(attribute)!;
      return {
        label: factLabel(attribute),
        value: formatFactValue(attribute, f.value_numeric ?? f.value_text, f.unit),
      };
    };
    const seatCount = variant?.seat_count;
    const groups = [
      {
        title: 'Kích thước & không gian',
        rows: [
          ...(seatCount !== null && seatCount !== undefined
            ? [{ label: 'Số chỗ ngồi', value: formatSeatsNew(seatCount) }]
            : []),
          ...pick('length_mm', 'width_mm', 'height_mm', 'wheelbase_mm', 'ground_clearance_mm', 'cargo_capacity_l').map(row),
        ],
      },
      { title: 'Pin & sạc', rows: pick('battery_capacity_kwh', 'range_km', 'ac_max_kw', 'dc_max_kw', 'fast_charge_10_70_min').map(row) },
      { title: 'Hiệu suất', rows: pick('max_power_kw', 'max_power_hp_derived', 'max_torque_nm').map(row) },
      { title: 'Giá', rows: pick('list_price_vnd').map(row) },
    ];
    return groups.filter((g) => g.rows.length > 0);
  }, [verifiedFacts, variant]);

  useEffect(() => {
    updateUiContext({ page: 'vehicle_detail', vehicleId, variantId: variant?.id ?? null });
  }, [vehicleId, variant, updateUiContext]);

  if (detail.loading) {
    return (
      <div className="vdetail-loading">
        <Spinner size={40} label={t('vehicle.loading')} />
      </div>
    );
  }
  if (detail.error || !vehicle || !variant) {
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

  return (
    <motion.div className="vdetail" variants={fadeUp} initial="hidden" animate="show">
      {/* Editorial intro */}
      <div className="vdetail__hero">
      <div className="vdetail__intro">
        <div>
          <p className="v-eyebrow">{t('vehicle.catalogCrumb')} / {vehicle.name}</p>
          <h1 className="v-h1">{vehicle.name}</h1>
          {vehicle.description && <p className="v-lede">{vehicle.description}</p>}
        </div>
        <div className="vdetail__intro-actions">
          <button type="button" className="v-btn" onClick={() => toggleAiDrawer(true)}>
            {t('catalog.ai')}
            <span className="v-btn__arrow" aria-hidden="true">✦</span>
          </button>
          <Link to={`/compare?ids=${variant.id}`} className="v-pillbtn">{t('nav.compare')}</Link>
          <Link to={`/tco?variant=${variant.id}`} className="v-pillbtn">TCO</Link>
          <button
            type="button"
            className="v-pillbtn"
            onClick={() => (user ? setDriveOpen(true) : navigate('/login'))}
          >
            {t('home.bookTest')}
          </button>
          <button
            type="button"
            className="v-pillbtn"
            onClick={() => (user ? setLeadOpen(true) : navigate('/login'))}
          >
            {t('lead.contact')}
          </button>
        </div>
      </div>

      {/* Variant selector */}
      {vehicle.variants.length > 1 && (
        <div className="vdetail__variants" role="tablist" aria-label={t('lead.version')}>
          {vehicle.variants.map((v) => (
            <button
              key={v.id}
              role="tab"
              aria-selected={v.id === variant.id}
              className={`vdetail__variant${v.id === variant.id ? ' is-active' : ''}`}
              onClick={() => setVariantId(v.id)}
            >
              {v.name}
            </button>
          ))}
        </div>
      )}

      {/* Media stage with floating verified metrics */}
      <section className="vdetail__stage" aria-label={`Hình ảnh ${variant.name}`}>
        <img
          src={vehicleImageFor(vehicle.id) ?? ''}
          alt={`${vehicle.name} ${variant.name}`}
          className="vdetail__photo"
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

      <section className="vdetail__overview" aria-label={t('vehicle.specs')}>
        <div className="vdetail__gallery-slot"><span>{t('homeEditorial.imagePending')}</span></div>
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

      {/* Features grouped by category — names only, no invented copy */}
      {variant.features.length > 0 && (
        <section aria-label={t('catalog.features')}>
          <h2>{t('vehicle.features')}</h2>
          {featureGroups.map((g) => (
            <div key={g.title} className="vdetail__fgroup">
              <h3>{t(`featCat.${g.title}`, { defaultValue: g.title })}</h3>
              <ul className="vdetail__fcards">
                {g.items.map((f) => (
                  <li key={f.code} className="vdetail__fcard">
                    <span aria-hidden="true" className="vdetail__ficon">{groupIcon(g.title)}</span>
                    <div>
                      <strong>{f.name}</strong>
                      {f.value && f.value !== 'included' && <p>{f.value}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {/* Semantic spec groups as accordions */}
      {specGroups.length > 0 && (
        <section aria-label={t('vehicle.techSpecs')}>
          <h2>{t('vehicle.techSpecs')}</h2>
          <div>
            {specGroups.map((g, i) => (
              <Accordion key={g.title} title={g.title} defaultOpen={i === 0}>
                <dl className="vdetail__rows">
                  {g.rows.map((r) => (
                    <div key={r.label} className="vdetail__row">
                      <dt>{r.label}</dt>
                      <dd className="tnum">{r.value}</dd>
                    </div>
                  ))}
                </dl>
              </Accordion>
            ))}
          </div>
        </section>
      )}

      {/* Verified colors only — unverified rows never render (no invented swatches). */}
      {vehicle.colors && vehicle.colors.length > 0 && (
        <section aria-label={t('vehicle.colors', { defaultValue: 'Màu sắc' })}>
          <h2>{t('vehicle.colors', { defaultValue: 'Màu sắc' })}</h2>
          <ul style={{ display: 'flex', flexWrap: 'wrap', gap: 8, listStyle: 'none', padding: 0, margin: 0 }}>
            {vehicle.colors.map((c) => (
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

      <TestDriveBanner variantId={variant.id} />
      <RelatedVehicles currentId={vehicle.id} seatCount={variant.seat_count} price={variant.price_vnd} />

      <LeadHandoffModal
        open={leadOpen}
        onClose={() => setLeadOpen(false)}
        vehicleId={vehicle.id}
        defaultVariantId={variant.id}
      />
      <TestDriveModal
        open={driveOpen}
        onClose={() => setDriveOpen(false)}
        vehicleId={vehicle.id}
        defaultVariantId={variant.id}
      />
    </motion.div>
  );
}

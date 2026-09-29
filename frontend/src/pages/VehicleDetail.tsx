/**
 * Vehicle Detail — VEYRA-inspired immersive showroom.
 * All facts from backend VariantDetail; media via VehicleImage adapter.
 * No invented hotspots: semantic detail sections instead.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAsync } from 'react-use';
import { getVehicle, listVehicleVariants } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { formatRange, formatSeats, formatVND, vehicleImageFor } from '../lib/media';
import {
  factLabel,
  formatBatteryKwh,
  formatDistanceKm,
  formatFactValue,
  formatPriceVnd,
  formatSeats as formatSeatsNew,
} from '../lib/format';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { LeadHandoffModal } from '../components/lead/LeadHandoffModal';
import { TestDriveModal } from '../components/lead/TestDriveModal';
import { fadeUp } from '../lib/motion';
import type { VariantDetail } from '../types/api';
import './VehicleDetail.css';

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
        <Spinner size={40} label="Đang tải thông tin xe…" />
      </div>
    );
  }
  if (detail.error || !vehicle || !variant) {
    return (
      <EmptyState
        icon="🚗"
        title="Không tìm thấy xe"
        description={detail.error ? apiErrorMessage(detail.error) : undefined}
        action={
          <Link to="/catalog">
            <Button variant="primary">Về danh mục xe</Button>
          </Link>
        }
      />
    );
  }

  return (
    <motion.div className="vdetail" variants={fadeUp} initial="hidden" animate="show">
      <nav className="vdetail__crumbs" aria-label="Breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span>/</span>
        <Link to="/catalog">Danh mục xe</Link>
        <span>/</span>
        <span>{vehicle.name}</span>
      </nav>

      <PageHead eyebrow={vehicle.brand} title={vehicle.name} subtitle={vehicle.description} />

      {/* Variant selector */}
      {vehicle.variants.length > 1 && (
        <div className="vdetail__variants" role="tablist" aria-label="Phiên bản">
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

      {/* Media stage */}
      <section className="vdetail__stage" aria-label={`Hình ảnh ${variant.name}`}>
        <img
          src={vehicleImageFor(vehicle.id) ?? ''}
          alt={`${vehicle.name} ${variant.name}`}
          className="vdetail__photo"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
        <div className="vdetail__stage-caption">
          <strong>{variant.name}</strong>
          <span>
            {formatVND(variant.price_vnd)} · {formatSeats(variant.seat_count)} · {formatRange(variant.range_km)}
          </span>
        </div>
      </section>

      {/* Key metrics — large human-readable values, data-backed only */}
      <section className="vdetail__specs" aria-label="Thông số chính">
        {[
          { label: 'Giá niêm yết', value: formatPriceVnd(variant.price_vnd), hint: 'Giá catalog' },
          { label: 'Số chỗ ngồi', value: formatSeats(variant.seat_count), hint: 'Không gian' },
          { label: 'Tầm hoạt động', value: formatDistanceKm(variant.range_km), hint: 'Một lần sạc' },
          { label: 'Dung lượng pin', value: formatBatteryKwh(variant.battery_kwh), hint: 'Pin cao áp' },
        ].map((s) => (
          <Card key={s.label} variant="outlined" padding="md" className="vdetail__spec">
            <strong className="vdetail__spec-value">{s.value}</strong>
            <span className="vdetail__spec-label">{s.label}</span>
            <small className="vdetail__spec-hint">{s.hint}</small>
          </Card>
        ))}
      </section>

      {/* Actions */}
      <section className="vdetail__actions">
        <Button variant="ai" onClick={() => toggleAiDrawer(true)} leadingIcon={<span>✦</span>}>
          Hỏi AI về xe này
        </Button>
        <Button variant="secondary" onClick={() => navigate(`/compare?ids=${variant.id}`)}>
          So sánh
        </Button>
        <Button variant="secondary" onClick={() => navigate(`/tco?variant=${variant.id}`)}>
          Tính chi phí (TCO)
        </Button>
        <Button variant="primary" onClick={() => (user ? setLeadOpen(true) : navigate('/login'))}>
          Liên hệ tư vấn
        </Button>
        <Button variant="secondary" onClick={() => (user ? setDriveOpen(true) : navigate('/login'))}>
          Đặt lái thử
        </Button>
      </section>

      {/* Features grouped by category — names only, no invented copy */}
      {variant.features.length > 0 && (
        <section aria-label="Tính năng">
          <h2>Tính năng nổi bật</h2>
          {featureGroups.map((g) => (
            <div key={g.title} className="vdetail__fgroup">
              <h3>{g.title}</h3>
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

      {/* Semantic spec groups with aligned rows */}
      {specGroups.length > 0 && (
        <section aria-label="Thông số kỹ thuật chi tiết">
          <h2>Thông số kỹ thuật</h2>
          <div className="vdetail__specgroups">
            {specGroups.map((g) => (
              <div key={g.title} className="vdetail__specgroup">
                <h3>{g.title}</h3>
                <dl>
                  {g.rows.map((r) => (
                    <div key={r.label} className="vdetail__row">
                      <dt>{r.label}</dt>
                      <dd className="tnum">{r.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
      )}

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

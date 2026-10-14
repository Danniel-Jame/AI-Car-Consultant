/**
 * Personalized recommendations — user-facing Vietnamese only.
 * Fit reasons are derived from verified candidate + profile data;
 * no raw engine strings, scores, or rankings are ever rendered.
 * With no stated need (e.g. a new account) the engine would still return its
 * default ranking, so the page asks for needs instead of showing "suggestions".
 */
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAsyncRetry } from 'react-use';
import { getRecommendations } from '../api/recommendationApi';
import { getProfile } from '../api/profileApi';
import { listVehicles } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { apiErrorMessage } from '../lib/api';
import { formatRange, formatSeats, formatVND } from '../lib/media';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';
import { VehicleImage } from '../components/vehicle/VehicleImage';
import { fadeUp, staggerParent } from '../lib/motion';
import type { CustomerProfile, RecommendationCandidate } from '../types/api';
import type { TFunction } from 'i18next';

const compactTrieu = (vnd: number) => `${Math.round(vnd / 1_000_000).toLocaleString('vi-VN')} triệu`;

/** Short Vietnamese fit reasons derived from data — never raw engine text. */
function fitReasons(c: RecommendationCandidate, profile: CustomerProfile | null, t: TFunction): string[] {
  const out: string[] = [];
  if (profile?.budget_max_vnd && c.price_vnd <= profile.budget_max_vnd) {
    out.push(t('recs.fitBudget', { v: compactTrieu(profile.budget_max_vnd), defaultValue: `Phù hợp trong ngân sách ${compactTrieu(profile.budget_max_vnd)}` }));
  }
  const needSeats = profile?.seat_count ?? profile?.family_size ?? null;
  if (needSeats && c.seat_count >= needSeats) {
    out.push(t('recs.fitSeats', { v: c.seat_count, defaultValue: `${c.seat_count} chỗ, đáp ứng nhu cầu đi lại` }));
  } else if (c.seat_count) {
    out.push(t('recs.spaceSeats', { v: c.seat_count, defaultValue: `Không gian ${c.seat_count} chỗ` }));
  }
  if (c.range_km) {
    out.push(t('recs.fitRange', { v: c.range_km, defaultValue: `Quãng đường ${c.range_km} km mỗi lần sạc` }));
  }
  return out.slice(0, 3);
}

/** True once the profile carries at least one criterion the engine can match on. */
function hasStatedNeeds(p: CustomerProfile): boolean {
  return Boolean(p.budget_max_vnd || p.seat_count || p.family_size || p.daily_distance_km || p.usage
    || p.usage_modes?.length || p.required_features?.length || p.priorities?.length);
}

export function Recommendations() {
  const { t } = useTranslation();
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const navigate = useNavigate();

  const data = useAsyncRetry(async () => {
    const [profile, catalog] = await Promise.all([getProfile(), listVehicles({ page_size: 50 })]);
    if (!hasStatedNeeds(profile)) return { rec: null, names: new Map<string, string>(), profile };
    const rec = await getRecommendations(profile);
    const names = new Map<string, string>();
    for (const v of catalog.items) {
      names.set(v.id, v.name);
      const prefix = v.name.replace(/\s+/g, '').toLowerCase();
      for (const x of v.variants) {
        const bare = x.name.replace(/\s+/g, '').toLowerCase();
        names.set(x.id, bare.startsWith(prefix) ? x.name : `${v.name} ${x.name}`);
      }
    }
    updateUiContext({ page: 'recommendations', vehicleId: null, variantId: null, variantIds: rec.candidates.slice(0, 3).map((c) => c.variant_id), search: '' });
    return { rec, names, profile };
  }, []);

  if (data.loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spinner size={40} label={t('recs.picking')} />
      </div>
    );
  }
  if (data.error || !data.value) {
    return (
      <EmptyState
        icon="🤖"
        title={t('recs.fail')}
        description={data.error ? apiErrorMessage(data.error) : undefined}
        action={<Button variant="primary" onClick={() => data.retry()}>{t('common.retry')}</Button>}
      />
    );
  }

  const { rec, names, profile } = data.value;
  if (!rec) {
    return (
      <EmptyState
        icon="✦"
        title={t('recs.noNeeds', { defaultValue: 'Chưa có nhu cầu để gợi ý' })}
        description={t('recs.noNeedsHint', { defaultValue: 'Hãy cho Vera biết ngân sách, số chỗ và cách bạn thường di chuyển, hoặc hoàn thiện hồ sơ. Gợi ý sẽ xuất hiện ngay sau đó.' })}
        action={
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button variant="ai" onClick={() => toggleAiDrawer(true)}>{t('recs.tellVera', { defaultValue: 'Kể nhu cầu với Vera' })}</Button>
            <Link to="/profile"><Button variant="secondary">{t('recs.completeProfile')}</Button></Link>
          </div>
        }
      />
    );
  }
  if (rec.candidates.length === 0) {
    return (
      <EmptyState
        icon="🔍"
        title={t('recs.empty')}
        description={rec.conflicts.map((c) => c.message).join(' ') || t('recs.emptyHint')}
        action={
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <Link to="/profile"><Button variant="primary">{t('recs.completeProfile')}</Button></Link>
            <Button variant="ai" onClick={() => toggleAiDrawer(true)}>{t('recs.askAi')}</Button>
          </div>
        }
      />
    );
  }

  const [primary, ...rest] = rec.candidates;
  const label = (c: RecommendationCandidate) => names.get(c.variant_id) ?? names.get(c.vehicle_id) ?? c.variant_id;

  const actionsFor = (c: RecommendationCandidate) => (
    <>
      <Button variant="secondary" size="sm" onClick={() => navigate(`/vehicles/${c.vehicle_id}?variant=${c.variant_id}`)}>{t('recs.detail', { defaultValue: 'Xem chi tiết' })}</Button>
      <Button variant="secondary" size="sm" onClick={() => navigate(`/tco?variant=${c.variant_id}`)}>{t('recs.estimate', { defaultValue: 'Ước tính chi phí' })}</Button>
      <Button variant="secondary" size="sm" onClick={() => navigate(`/test-drive?variant=${c.variant_id}`)}>{t('recs.bookDrive', { defaultValue: 'Đặt lịch lái thử' })}</Button>
    </>
  );

  const cardFor = (c: RecommendationCandidate) => {
    const reasons = fitReasons(c, profile, t);
    return (
      <Card variant="elevated" padding="lg" className="reco-card">
        <VehicleImage vehicleId={c.vehicle_id} name={label(c)} className="reco-card__image" />
        <div className="reco-card__body">
          <h2>{label(c)}</h2>
          <strong className="reco-card__price">{formatVND(c.price_vnd)}</strong>
          <span className="reco-card__meta">{formatSeats(c.seat_count)} · {formatRange(c.range_km)}</span>
          {reasons.length > 0 && (
            <ul className="reco-card__reasons">
              {reasons.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          )}
          <div className="reco-card__actions">{actionsFor(c)}</div>
        </div>
      </Card>
    );
  };

  return (
    <motion.div variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <PageHead
        eyebrow={t('recs.eyebrow', { defaultValue: 'Dành riêng cho bạn' })}
        title={t('recs.titleNew', { defaultValue: 'Gợi ý phù hợp với bạn' })}
        subtitle={t('recs.subNew', { defaultValue: 'Dựa trên nhu cầu và ngân sách bạn đã chia sẻ.' })}
        actions={
          <>
            <Button variant="ai" onClick={() => toggleAiDrawer(true)} leadingIcon={<span>✦</span>}>{t('recs.askMore')}</Button>
            <Button variant="primary" onClick={() => navigate(`/contact?vehicle=${encodeURIComponent(primary.vehicle_id)}&variant=${encodeURIComponent(primary.variant_id)}`)}>{t('lead.contact')}</Button>
          </>
        }
      />

      {/* Equal cards — same size and prominence for every suggestion. */}
      <motion.div className="reco-grid" variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show">
        {[primary, ...rest].map((c) => (
          <motion.div key={c.variant_id} variants={fadeUp}>
            {cardFor(c)}
          </motion.div>
        ))}
      </motion.div>

      <style>{`
        .reco-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; align-items: stretch; }
        @media (max-width: 960px) { .reco-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 640px) { .reco-grid { grid-template-columns: 1fr; } }
        .reco-card { height: 100%; display: flex; flex-direction: column; }
        .reco-card__image { width: 100%; height: 150px; object-fit: contain; }
        .reco-card__body { display: flex; flex-direction: column; gap: 10px; padding-top: 14px; flex: 1; }
        .reco-card__body h2 { margin: 0; font-size: 18px; line-height: 1.35; min-height: 2.7em; }
        .reco-card__price { font-size: 20px; }
        .reco-card__meta { color: var(--text-muted); font-size: 13px; }
        .reco-card__reasons { margin: 2px 0 0; padding: 12px 14px 12px 30px; font-size: 13px; line-height: 1.5; display: flex; flex-direction: column; gap: 6px; background: var(--v-surface-muted, #f4f4f5); border-radius: 12px; flex: 1; }
        .reco-card__actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; margin-top: auto; padding-top: 8px; }
        .reco-card__actions > * { min-width: 0; }
        .reco-card__actions button { width: 100%; min-height: 42px; padding-inline: 8px; font-size: 12px; white-space: normal; line-height: 1.2; }
        @media (max-width: 480px) { .reco-card__actions { grid-template-columns: 1fr; } }
      `}</style>
    </motion.div>
  );
}

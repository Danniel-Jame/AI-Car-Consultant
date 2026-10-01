/**
 * Personalized recommendations — backend engine output rendered 1:1.
 * Primary pick large, secondary compact. No local scoring.
 */
import { useState } from 'react';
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
import { LeadHandoffModal } from '../components/lead/LeadHandoffModal';
import { TestDriveModal } from '../components/lead/TestDriveModal';
import { fadeUp, staggerParent } from '../lib/motion';
import type { RecommendationCandidate } from '../types/api';

export function Recommendations() {
  const { t } = useTranslation();
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const navigate = useNavigate();
  const [leadOpen, setLeadOpen] = useState(false);
  const [driveVariant, setDriveVariant] = useState<RecommendationCandidate | null>(null);

  const data = useAsyncRetry(async () => {
    const [profile, catalog] = await Promise.all([getProfile(), listVehicles({ page_size: 50 })]);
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
    updateUiContext({ page: 'recommendations', vehicleId: null, variantId: null });
    return { rec, names };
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

  const { rec, names } = data.value;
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
      <Button variant="secondary" size="sm" onClick={() => navigate(`/compare?ids=${c.variant_id}`)}>{t('nav.compare')}</Button>
      <Button variant="secondary" size="sm" onClick={() => navigate(`/tco?variant=${c.variant_id}`)}>TCO</Button>
      <Button variant="secondary" size="sm" onClick={() => setDriveVariant(c)}>{t('recs.testDrive')}</Button>
    </>
  );

  return (
    <motion.div variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <PageHead
        eyebrow={t('recs.count', { n: rec.candidates.length })}
        title={t('recs.title')}
        subtitle={t('recs.sub')}
        actions={
          <>
            <Button variant="ai" onClick={() => toggleAiDrawer(true)} leadingIcon={<span>✦</span>}>{t('recs.askMore')}</Button>
            <Button variant="primary" onClick={() => setLeadOpen(true)}>{t('lead.contact')}</Button>
          </>
        }
      />

      {/* Primary */}
      <motion.div variants={fadeUp}>
        <Card variant="elevated" padding="lg">
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 5fr) minmax(0, 6fr)', gap: 20 }} className="reco-primary">
            <VehicleImage vehicleId={primary.vehicle_id} name={label(primary)} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <span style={{ fontWeight: 800, color: 'var(--vf-blue-600)' }}>{t('recs.top')}</span>
              <h2 style={{ margin: 0 }}>{label(primary)}</h2>
              <strong style={{ fontSize: 22 }}>{formatVND(primary.price_vnd)}</strong>
              <span>{formatSeats(primary.seat_count)} · {formatRange(primary.range_km)}</span>
              {primary.match_reasons.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {primary.match_reasons.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              )}
              {primary.trade_offs.length > 0 && (
                <p style={{ color: 'var(--vf-muted)', margin: 0 }}>
                  {t('recs.tradeoffs')} {primary.trade_offs.join('; ')}
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actionsFor(primary)}</div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Secondary */}
      {rest.map((c, i) => (
        <motion.div key={c.variant_id} variants={fadeUp}>
          <Card variant="outlined" padding="md">
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ width: 160 }}><VehicleImage vehicleId={c.vehicle_id} name={label(c)} /></div>
              <div style={{ flex: 1, minWidth: 220 }}>
                <strong>{t('recs.pick', { n: i + 2, v: label(c) })}</strong>
                <div>{formatVND(c.price_vnd)} · {formatSeats(c.seat_count)} · {formatRange(c.range_km)}</div>
                {c.match_reasons.length > 0 && <div style={{ color: 'var(--vf-muted)', fontSize: 14 }}>{c.match_reasons.join('; ')}</div>}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actionsFor(c)}</div>
            </div>
          </Card>
        </motion.div>
      ))}

      <LeadHandoffModal open={leadOpen} onClose={() => setLeadOpen(false)} vehicleId={primary.vehicle_id} />
      <TestDriveModal
        open={driveVariant !== null}
        onClose={() => setDriveVariant(null)}
        vehicleId={driveVariant?.vehicle_id ?? primary.vehicle_id}
        defaultVariantId={driveVariant?.variant_id}
      />
      <style>{`@media (max-width: 720px) { .reco-primary { grid-template-columns: 1fr !important; } }`}</style>
    </motion.div>
  );
}

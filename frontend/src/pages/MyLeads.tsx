/**
 * Customer's own persisted requests (GET /leads/mine — customer JWT).
 * Shows request date, vehicle, handoff/lead/test-drive status, next action.
 * Customers only ever see their own data (backend filters by customer_id).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { myLeads } from '../api/leadApi';
import { ApiError } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';
import { fadeUp } from '../lib/motion';
import type { CustomerLeadItem } from '../types/api';
import { driveStatusVi, leadStatusVi } from '../lib/consultantLabels';

function handoffStatusVi(status: string) {
  switch (status) {
    case 'submitted': return 'Đã tiếp nhận';
    case 'assigned': return 'Đã phân công';
    case 'pending': return 'Đang xử lý';
    default: return 'Đang cập nhật';
  }
}

export function MyLeads() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const status = useAuthStore((s) => s.status);
  const [items, setItems] = useState<CustomerLeadItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await myLeads();
        if (!cancelled) setItems(rows);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.detail : t('lead.loadFail'));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t, status]);

  if (items === null && !error) return <Spinner label={t('lead.loading')} />;

  if (error) {
    return (
      <EmptyState
        icon="📞"
        title={t('lead.myEmpty')}
        description={error}
        action={
          <Link to="/recommendations">
            <Button variant="primary">{t('misc.recoForYou')}</Button>
          </Link>
        }
      />
    );
  }

  if (!items || items.length === 0) {
    return (
      <EmptyState
        icon="📞"
        title={t('lead.myEmpty')}
        description={t('lead.myEmptyHint')}
        action={
          <Link to="/recommendations">
            <Button variant="primary">{t('misc.recoForYou')}</Button>
          </Link>
        }
      />
    );
  }

  return (
    <motion.div className="my-leads" variants={fadeUp} initial="hidden" animate="show">
      <PageHead eyebrow={t('lead.myEyebrow')} title={t('lead.myTitle')} subtitle={t('lead.mySub')} />
      <div className="my-leads__list">
        {items.map((lead) => (
          <Card key={lead.lead_id} variant="elevated" padding="lg" className="my-leads__card">
            <div className="my-leads__head">
              <div className="my-leads__code">
                <span>{t('lead.reqCode')}</span>
                <code>{lead.lead_id}</code>
              </div>
              <span className="my-leads__status" data-status={lead.lead_status}>{leadStatusVi(lead.lead_status)}</span>
            </div>
            <dl className="my-leads__details">
              <div><dt>{t('lead.date')}</dt><dd>{new Date(lead.created_at).toLocaleString(locale)}</dd></div>
              <div><dt>{t('lead.car')}</dt><dd>{lead.vehicle_names.join(', ') || lead.vehicle_ids.join(', ')}{lead.vehicle_names.length > 0 && <small> ({lead.vehicle_ids.join(', ')})</small>}</dd></div>
              <div><dt>{t('lead.handoff', { defaultValue: 'Tiếp nhận' })}</dt><dd><span className="my-leads__handoff"><span aria-hidden="true">✓</span>{handoffStatusVi(lead.handoff_status)}</span></dd></div>
              {lead.test_drive_status && <div><dt>{t('lead.driveStatus', { defaultValue: 'Lái thử' })}</dt><dd>{driveStatusVi(lead.test_drive_status)}</dd></div>}
            </dl>
            <div className="my-leads__next">
              <span>{t('lead.next', { defaultValue: 'Bước tiếp theo' })}</span>
              <p>{lead.next_action}</p>
            </div>
          </Card>
        ))}
      </div>
      <div><Link to="/catalog"><Button variant="secondary">{t('common.back')}</Button></Link></div>
      <style>{`
        .my-leads { max-width: 1000px; margin: 0 auto; padding: 24px clamp(16px, 2.4vw, 32px) 64px; display: flex; flex-direction: column; gap: 24px; }
        .my-leads__list { display: flex; flex-direction: column; gap: 18px; }
        .my-leads__card { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
        .my-leads__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; padding-bottom: 16px; border-bottom: 1px solid var(--vf-line, #e5e7eb); }
        .my-leads__code { display: grid; gap: 6px; min-width: 0; }
        .my-leads__code > span, .my-leads__details dt, .my-leads__next > span { color: var(--vf-muted, #667386); font-size: 12px; font-weight: 700; }
        .my-leads__code code { font-size: 13px; overflow-wrap: anywhere; }
        .my-leads__status { flex: 0 0 auto; padding: 7px 12px; border-radius: 999px; background: #eef4ff; color: #174ea6; font-size: 12px; font-weight: 800; }
        .my-leads__status[data-status="converted"] { background: #e8f6ee; color: #146c3c; }
        .my-leads__status[data-status="lost"] { background: #fff0ee; color: #a33123; }
        .my-leads__details { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 24px; margin: 0; }
        .my-leads__details > div { display: grid; align-content: start; gap: 6px; min-width: 0; }
        .my-leads__details dd { margin: 0; font-weight: 650; line-height: 1.5; overflow-wrap: anywhere; }
        .my-leads__details dd small { color: var(--vf-muted, #667386); font-weight: 500; }
        .my-leads__handoff { display: inline-flex; align-items: center; gap: 7px; color: #146c3c; }
        .my-leads__handoff > span { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: #e8f6ee; font-size: 12px; }
        .my-leads__next { display: grid; gap: 6px; padding: 16px 18px; border-radius: 12px; background: var(--v-surface-muted, #f5f7fa); }
        .my-leads__next p { margin: 0; line-height: 1.55; }
        @media (max-width: 600px) { .my-leads__details { grid-template-columns: 1fr; gap: 14px; } .my-leads__head { flex-direction: column; } }
      `}</style>
    </motion.div>
  );
}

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
    <motion.div variants={fadeUp} initial="hidden" animate="show" style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 720 }}>
      <PageHead eyebrow={t('lead.myEyebrow')} title={t('lead.myTitle')} subtitle={t('lead.mySub')} />
      {items.map((lead) => (
        <Card key={lead.lead_id} variant="elevated" padding="lg">
          <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px', margin: 0 }}>
            <dt>{t('lead.reqCode')}</dt><dd><strong>{lead.lead_id}</strong></dd>
            <dt>{t('lead.date')}</dt><dd>{new Date(lead.created_at).toLocaleString(locale)}</dd>
            <dt>{t('lead.car')}</dt>
            <dd>
              {lead.vehicle_names.join(', ') || lead.vehicle_ids.join(', ')}
              {lead.vehicle_names.length > 0 && (
                <small style={{ color: '#64748b' }}> ({lead.vehicle_ids.join(', ')})</small>
              )}
            </dd>
            <dt>{t('lead.handoff', { defaultValue: 'Tư vấn viên' })}</dt><dd>{lead.handoff_status}</dd>
            <dt>{t('lead.status')}</dt><dd><strong>{lead.lead_status}</strong></dd>
            {lead.test_drive_status && (
              <><dt>{t('lead.driveStatus', { defaultValue: 'Lái thử' })}</dt><dd>{lead.test_drive_status}</dd></>
            )}
            <dt>{t('lead.next', { defaultValue: 'Bước tiếp theo' })}</dt><dd>{lead.next_action}</dd>
          </dl>
        </Card>
      ))}
      <div>
        <Link to="/catalog"><Button variant="secondary">{t('common.back')}</Button></Link>
      </div>
    </motion.div>
  );
}

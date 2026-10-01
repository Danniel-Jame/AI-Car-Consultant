/** Conversion analytics — backend aggregates rendered as-is. */
import { useAsyncRetry } from 'react-use';
import { useTranslation } from 'react-i18next';
import { getConversion } from '../../api/analyticsApi';
import { apiErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';

export function ConsultantAnalytics() {
  const { t } = useTranslation();
  const data = useAsyncRetry(() => getConversion(), []);

  if (data.loading) return <Spinner label={t('crm.loadingAnalytics')} />;
  if (data.error || !data.value) {
    return (
      <EmptyState
        title={t('crm.analyticsFail')}
        description={data.error ? apiErrorMessage(data.error) : undefined}
        action={<Button variant="primary" onClick={() => data.retry()}>{t('common.retry')}</Button>}
      />
    );
  }

  const m = data.value;
  const rows: Array<[string, string | number, string]> = [
    [t('crm.metricConvs'), m.conversations, t('crm.metricConvsHint')],
    [t('crm.metricReco'), m.recommendation_reached, t('crm.metricRecoHint')],
    [t('crm.metricLeads'), m.leads, t('crm.metricLeadsHint')],
    [t('crm.metricDrives'), m.test_drive_requests, t('crm.metricDrivesHint')],
    [t('crm.convToLead'), `${(m.conversation_to_lead_rate * 100).toFixed(1)}%`, `${m.conversations_with_lead}/${m.conversations}`],
    [t('crm.leadToDrive'), `${(m.lead_to_test_drive_rate * 100).toFixed(1)}%`, `${m.leads_with_test_drive}/${m.leads}`],
  ];

  return (
    <div>
      <h1 style={{ margin: '0 0 4px' }}>{t('crm.analytics')}</h1>
      <p style={{ color: '#64748b', marginTop: 0 }}>{t('crm.aggNote')}</p>
      <div className="consult__cards">
        {rows.map(([label, value, hint]) => (
          <div key={label} className="consult__card" title={hint}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div style={{ background: '#fff', border: '1px solid #e2e8f2', borderRadius: 12, padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>{t('crm.funnel')}</h3>
        <FunnelBar label={t('crm.metricConvs')} value={m.conversations} max={Math.max(m.conversations, 1)} />
        <FunnelBar label={t('crm.metricLeads')} value={m.leads} max={Math.max(m.conversations, 1)} />
        <FunnelBar label={t('crm.funnelDrive')} value={m.test_drive_requests} max={Math.max(m.conversations, 1)} />
      </div>
    </div>
  );
}

function FunnelBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 60px', gap: 12, alignItems: 'center', margin: '8px 0' }}>
      <span>{label}</span>
      <div style={{ background: '#eef2f7', borderRadius: 6, height: 18 }}>
        <div style={{ width: `${pct}%`, background: '#146cff', borderRadius: 6, height: '100%' }} />
      </div>
      <strong>{value}</strong>
    </div>
  );
}

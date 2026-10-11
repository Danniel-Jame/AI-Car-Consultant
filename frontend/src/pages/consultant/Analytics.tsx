/** Consultant-scoped funnel and workload analytics (backend aggregates, charted with Recharts). */
import { useAsyncRetry } from 'react-use';
import { useTranslation } from 'react-i18next';
import { getBehaviorOverview, getConversion, getTrend } from '../../api/analyticsApi';
import { apiErrorMessage } from '../../lib/api';
import { DRIVE_STAGES, LEAD_STAGES } from '../../lib/consultantTheme';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { RankedBars, StageBars, StatusDonut, TrendChart } from '../../components/consultant/ConsultantCharts';

const top = (counts: Record<string, number>, limit = 8) =>
  Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([label, value]) => ({ label, value }));

export function ConsultantAnalytics() {
  const { t } = useTranslation();
  const data = useAsyncRetry(() => getConversion(), []);
  const trend = useAsyncRetry(() => getTrend(30), []);
  const behavior = useAsyncRetry(() => getBehaviorOverview(7), []);

  if (data.loading && !data.value) return <Spinner label={t('crm.loadingAnalytics')} />;
  if (data.error || !data.value) {
    return <EmptyState title={t('crm.analyticsFail')} description={data.error ? apiErrorMessage(data.error) : undefined}
      action={<Button variant="primary" onClick={() => data.retry()}>{t('common.retry')}</Button>} />;
  }

  const m = data.value;
  const leadCounts: Record<string, number> = {
    new: m.new_leads ?? 0, contacted: m.contacted_leads ?? 0, qualified: m.qualified_leads ?? 0,
    converted: m.converted_leads ?? 0, lost: m.lost_leads ?? 0,
  };
  const leadStages = LEAD_STAGES.map((s) => ({ key: s.key, label: s.label, value: leadCounts[s.key], color: s.color }));
  const driveStages = DRIVE_STAGES.map((s) => ({ key: s.key, label: s.label, value: m.drives_by_status?.[s.key] ?? 0, color: s.color }));
  const metrics = [
    { icon: '💬', tint: '#eff6ff', label: t('crm.metricConvs'), value: m.conversations },
    { icon: '🎯', tint: '#f5f3ff', label: t('crm.metricReco'), value: m.recommendation_reached },
    { icon: '👥', tint: '#fffbeb', label: t('crm.metricLeads'), value: m.leads },
    { icon: '🚗', tint: '#f0fdf4', label: t('crm.metricDrives'), value: m.test_drive_requests },
  ];

  return (
    <div className="consult__page">
      <header className="consult__page-head">
        <h1>{t('crm.analytics')}</h1>
        <p>{t('crm.aggNote')}</p>
      </header>

      <div className="consult__cards">
        {metrics.map((c) => (
          <div key={c.label} className="consult__card">
            <div className="consult__card-top">
              <small>{c.label}</small>
              <span className="consult__card-icon" style={{ background: c.tint }} aria-hidden="true">{c.icon}</span>
            </div>
            <strong>{c.value}</strong>
          </div>
        ))}
      </div>

      <div className="consult__rate-grid" aria-label={t('crm.funnel')}>
        <div className="consult__rate-card">
          <span>{t('crm.convToLead')}</span>
          <strong>{(m.conversation_to_lead_rate * 100).toFixed(1)}%</strong>
          <small>{m.conversations_with_lead} / {m.conversations} {t('crm.metricConvs').toLowerCase()}</small>
        </div>
        <div className="consult__rate-card">
          <span>{t('crm.leadToDrive')}</span>
          <strong>{(m.lead_to_test_drive_rate * 100).toFixed(1)}%</strong>
          <small>{m.leads_with_test_drive} / {m.leads} {t('crm.metricLeads').toLowerCase()}</small>
        </div>
        <div className="consult__rate-card">
          <span>{t('crm.mConvRate', { defaultValue: 'Tỷ lệ chuyển đổi' })}</span>
          <strong>{((m.conversion_rate ?? 0) * 100).toFixed(1)}%</strong>
          <small>{m.converted_leads ?? 0} / {m.leads} {t('crm.metricLeads').toLowerCase()}</small>
        </div>
      </div>

      <section className="consult__panel">
        <h2>Xu hướng 30 ngày</h2>
        <p className="consult__panel-sub">Lead mới và yêu cầu lái thử theo ngày (giờ Việt Nam).</p>
        {trend.value ? <TrendChart data={trend.value} /> : trend.error ? <p className="consult__muted">{apiErrorMessage(trend.error)}</p> : <Spinner />}
      </section>

      <div className="consult__dashboard-grid consult__dashboard-grid--analytics">
        <section className="consult__panel">
          <h2>{t('crm.leadsByStatus', { defaultValue: 'Lead theo trạng thái' })}</h2>
          <p className="consult__panel-sub">Tổng {m.leads} lead được phân công cho bạn.</p>
          <StageBars data={leadStages} />
        </section>
        <section className="consult__panel">
          <h2>{t('crm.drivesByStatus', { defaultValue: 'Lịch lái thử theo trạng thái' })}</h2>
          <StatusDonut data={driveStages} centerLabel="lịch lái thử" />
        </section>
      </div>

      {(m.top_vehicles ?? []).length > 0 && (
        <section className="consult__panel">
          <h2>{t('crm.topVehicles', { defaultValue: 'Mẫu xe được quan tâm' })}</h2>
          <RankedBars data={(m.top_vehicles ?? []).map((v) => ({ label: v.name, value: v.leads }))} unit="lead" />
        </section>
      )}

      {behavior.value && behavior.value.total_events > 0 && (
        <div className="consult__dashboard-grid consult__dashboard-grid--analytics">
          <section className="consult__panel">
            <h2>{t('crm.behaviorTitle', { defaultValue: 'Hành vi khám phá xe (7 ngày)' })}</h2>
            <p className="consult__panel-sub">
              {t('crm.behaviorSub', { defaultValue: 'Số lượt tương tác ẩn danh theo xe và bộ phận — chỉ số lượng, không chấm điểm khách hàng.' })}
            </p>
            <RankedBars data={top(behavior.value.top_vehicles)} unit="lượt" color="#0ea5e9" />
          </section>
          <section className="consult__panel">
            <h2>Bộ phận xe được xem nhiều</h2>
            <p className="consult__panel-sub">Trong trải nghiệm 3D / chi tiết xe, 7 ngày gần nhất.</p>
            <RankedBars data={top(behavior.value.top_parts)} unit="lượt" color="#7c3aed" />
          </section>
        </div>
      )}
    </div>
  );
}

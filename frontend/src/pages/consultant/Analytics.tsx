/** Consultant-scoped funnel and workload analytics. */
import { useAsyncRetry } from 'react-use';
import { useTranslation } from 'react-i18next';
import { getBehaviorOverview, getConversion } from '../../api/analyticsApi';
import { apiErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';

export function ConsultantAnalytics() {
  const { t } = useTranslation();
  const data = useAsyncRetry(() => getConversion(), []);
  const behavior = useAsyncRetry(() => getBehaviorOverview(7), []);

  if (data.loading) return <Spinner label={t('crm.loadingAnalytics')} />;
  if (data.error || !data.value) {
    return <EmptyState title={t('crm.analyticsFail')} description={data.error ? apiErrorMessage(data.error) : undefined}
      action={<Button variant="primary" onClick={() => data.retry()}>{t('common.retry')}</Button>} />;
  }

  const m = data.value;
  const leadStages = [
    { label: t('crm.mNew', { defaultValue: 'Mới' }), value: m.new_leads ?? 0 },
    { label: t('crm.mContacted', { defaultValue: 'Đã liên hệ' }), value: m.contacted_leads ?? 0 },
    { label: t('crm.mQualified', { defaultValue: 'Tiềm năng' }), value: m.qualified_leads ?? 0 },
    { label: t('crm.mConverted', { defaultValue: 'Đã chuyển đổi' }), value: m.converted_leads ?? 0 },
    { label: t('crm.mLost', { defaultValue: 'Đã mất' }), value: m.lost_leads ?? 0 },
  ];
  const driveStages = [
    { label: t('crm.driveRequested', { defaultValue: 'Chờ xác nhận' }), value: m.drives_by_status?.requested ?? 0 },
    { label: t('crm.driveScheduled', { defaultValue: 'Đã xếp lịch' }), value: m.drives_by_status?.scheduled ?? 0 },
    { label: t('crm.driveCompleted', { defaultValue: 'Hoàn thành' }), value: m.drives_by_status?.completed ?? 0 },
    { label: t('crm.driveCancelled', { defaultValue: 'Đã hủy' }), value: m.drives_by_status?.cancelled ?? 0 },
  ];
  const metrics = [
    { label: t('crm.metricConvs'), value: m.conversations },
    { label: t('crm.metricReco'), value: m.recommendation_reached },
    { label: t('crm.metricLeads'), value: m.leads },
    { label: t('crm.metricDrives'), value: m.test_drive_requests },
  ];

  return (
    <div className="consult__page">
      <header className="consult__page-head">
        <h1>{t('crm.analytics')}</h1>
        <p>{t('crm.aggNote')}</p>
      </header>
      <div className="consult__cards">
        {metrics.map(({ label, value }) => <div key={label} className="consult__card"><small>{label}</small><strong>{value}</strong></div>)}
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
      <div className="consult__dashboard-grid consult__dashboard-grid--analytics">
        <ChartPanel title={t('crm.leadsByStatus', { defaultValue: 'Lead theo trạng thái' })} rows={leadStages} total={m.leads} />
        <ChartPanel title={t('crm.drivesByStatus', { defaultValue: 'Lịch lái thử theo trạng thái' })} rows={driveStages} total={m.test_drive_requests} />
      </div>
      {(m.top_vehicles ?? []).length > 0 && (
        <section className="consult__panel">
          <h2>{t('crm.topVehicles', { defaultValue: 'Mẫu xe được quan tâm' })}</h2>
          <ChartRows rows={(m.top_vehicles ?? []).map((v) => ({ label: v.name, value: v.leads }))} total={Math.max(...(m.top_vehicles ?? []).map((v) => v.leads), 0)} />
        </section>
      )}
      {behavior.value && behavior.value.total_events > 0 && (
        <section className="consult__panel">
          <h2>{t('crm.behaviorTitle', { defaultValue: 'Hành vi khám phá xe (7 ngày)' })}</h2>
          <p className="consult__muted">
            {t('crm.behaviorSub', { defaultValue: 'Số lượt tương tác ẩn danh theo xe và bộ phận — chỉ số lượng, không chấm điểm khách hàng.' })}
          </p>
          <ChartRows
            rows={Object.entries(behavior.value.top_vehicles).map(([label, value]) => ({ label, value }))}
            total={Math.max(...Object.values(behavior.value.top_vehicles), 0)}
          />
          <ChartRows
            rows={Object.entries(behavior.value.top_parts).map(([label, value]) => ({ label, value }))}
            total={Math.max(...Object.values(behavior.value.top_parts), 0)}
          />
        </section>
      )}
    </div>
  );
}

function ChartPanel({ title, rows, total }: { title: string; rows: { label: string; value: number }[]; total: number }) {
  return <section className="consult__panel"><h2>{title}</h2>
    {total === 0 ? <p className="consult__muted">Chưa có dữ liệu trong phạm vi tài khoản của bạn.</p> : <>
      <ChartRows rows={rows} total={total} />
      <p className="consult__chart-note">Tổng cộng {total}; mỗi thanh biểu thị số lượng ở từng trạng thái.</p>
    </>}
  </section>;
}

function ChartRows({ rows, total }: { rows: { label: string; value: number }[]; total: number }) {
  return <div className="consult__chart-rows">{rows.map((row) => {
    const pct = total > 0 ? Math.round((row.value / total) * 100) : 0;
    return <div className="consult__bar-row" key={row.label}>
      <span className="consult__bar-label">{row.label}</span>
      <div className="consult__bar-track" role="progressbar" aria-label={row.label} aria-valuenow={row.value} aria-valuemax={total}>
        <div className="consult__bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <strong className="tnum">{row.value}</strong>
    </div>;
  })}</div>;
}

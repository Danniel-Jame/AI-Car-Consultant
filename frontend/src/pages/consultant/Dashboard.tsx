/** Consultant dashboard — today's tasks, KPIs and charts from backend aggregates. */
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsyncRetry } from 'react-use';
import { getConversion, getTrend } from '../../api/analyticsApi';
import { listTestDrives, scheduleTestDrive } from '../../api/leadApi';
import { ApiError, apiErrorMessage } from '../../lib/api';
import { driveStatusVi, leadStatusVi } from '../../lib/consultantLabels';
import { LEAD_STAGES, useVehicleNames, vehicleLabel } from '../../lib/consultantTheme';
import { timeSlotLabel } from '../../lib/slots';
import { useAuthStore } from '../../store/authStore';
import { useConsultantLeads } from '../../layouts/StaffLayout';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { RankedBars, StatusDonut, TrendChart } from '../../components/consultant/ConsultantCharts';
import { TodayTasks } from '../../components/consultant/TodayTasks';

export function ConsultantDashboard() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const navigate = useNavigate();
  const names = useVehicleNames();
  // Leads come from the single polling owner in ConsultantLayout —
  // no duplicate intervals here. Metrics refresh alongside.
  const { leads, refresh } = useConsultantLeads();
  const metrics = useAsyncRetry(() => getConversion(), []);
  const trend = useAsyncRetry(() => getTrend(30), []);
  const queue = useAsyncRetry(() => listTestDrives('requested'), []);
  const confirmed = useAsyncRetry(() => listTestDrives('scheduled'), []);

  // Refresh metrics when the shared lead poll refreshes (new lead toast).
  useEffect(() => {
    metrics.retry();
    trend.retry();
    queue.retry();
    confirmed.retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads]);

  // Expired token: move to login once, never hammer the backend.
  useEffect(() => {
    const err = metrics.error;
    if (err instanceof ApiError && err.status === 401) {
      useAuthStore.getState().handleUnauthorized();
      navigate('/staff/login', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metrics.error]);

  if (metrics.loading && !metrics.value) {
    return <Spinner label={t('crm.loadingOverview')} />;
  }
  if (metrics.error || !metrics.value) {
    return (
      <EmptyState
        title={t('crm.loadFail')}
        description={metrics.error ? apiErrorMessage(metrics.error) : undefined}
        action={<Button variant="primary" onClick={() => { metrics.retry(); refresh(); }}>{t('common.retry')}</Button>}
      />
    );
  }

  const m = metrics.value;
  const sorted = [...leads].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  const converted = m.converted_leads ?? 0;
  const convRate = m.conversion_rate ?? 0;
  const pendingDrives = queue.value ?? [];

  // Truthful consultant-scoped metrics: conversion counts only CONVERTED.
  const cards = [
    { icon: '🆕', tint: '#eff6ff', label: t('crm.mNew', { defaultValue: 'Lead mới cần liên hệ' }), value: m.new_leads ?? 0, note: 'Ưu tiên xử lý đầu tiên' },
    { icon: '📞', tint: '#fffbeb', label: t('crm.mContacted', { defaultValue: 'Đã liên hệ' }), value: m.contacted_leads ?? 0, note: 'Đang theo dõi nhu cầu' },
    { icon: '⭐', tint: '#f5f3ff', label: t('crm.mQualified', { defaultValue: 'Tiềm năng' }), value: m.qualified_leads ?? 0, note: 'Đã xác định nhu cầu' },
    { icon: '🏁', tint: '#f0fdf4', label: t('crm.mConvRate', { defaultValue: 'Tỷ lệ chuyển đổi' }), value: `${(convRate * 100).toFixed(0)}%`, note: `${converted}/${m.leads} leads đã chuyển đổi` },
    { icon: '🚗', tint: '#fef2f2', label: 'Lái thử chờ xác nhận', value: m.drives_by_status?.requested ?? pendingDrives.length, note: `${m.drives_by_status?.scheduled ?? 0} lịch đã xếp` },
  ];

  const stageCounts: Record<string, number> = {
    new: m.new_leads ?? 0, contacted: m.contacted_leads ?? 0, qualified: m.qualified_leads ?? 0,
    converted: m.converted_leads ?? 0, lost: m.lost_leads ?? 0,
  };
  const donut = LEAD_STAGES.map((s) => ({ key: s.key, label: s.label, value: stageCounts[s.key], color: s.color }));
  const topVehicles = (m.top_vehicles ?? []).slice(0, 5).map((v) => ({ label: v.name, value: v.leads }));

  return (
    <div className="consult__page">
      <header className="consult__page-head">
        <h1>{t('crm.overview')}</h1>
        <p>{t('crm.activity')}</p>
      </header>

      <div className="consult__cards">
        {cards.map((c) => (
          <div key={c.label} className="consult__card">
            <div className="consult__card-top">
              <small>{c.label}</small>
              <span className="consult__card-icon" style={{ background: c.tint }} aria-hidden="true">{c.icon}</span>
            </div>
            <strong>{c.value}</strong>
            <span className="consult__card-note">{c.note}</span>
          </div>
        ))}
      </div>

      <TodayTasks leads={leads} drives={[...pendingDrives, ...(confirmed.value ?? [])]} />

      <div className="consult__dashboard-grid">
        <section className="consult__panel">
          <h3>Xu hướng 30 ngày</h3>
          <p className="consult__panel-sub">Lead mới và yêu cầu lái thử theo ngày.</p>
          {trend.value ? <TrendChart data={trend.value} /> : trend.error ? <p className="consult__muted">{apiErrorMessage(trend.error)}</p> : <Spinner />}
        </section>
        <section className="consult__panel">
          <h3>{t('crm.leadsByStatus', { defaultValue: 'Tiến độ xử lý lead' })}</h3>
          <StatusDonut data={donut} centerLabel="lead" />
        </section>
      </div>

      {topVehicles.length > 0 && (
        <section className="consult__panel">
          <h3>{t('crm.topVehicles', { defaultValue: 'Dòng xe được quan tâm nhất' })}</h3>
          <RankedBars data={topVehicles} unit="lead" />
        </section>
      )}

      <section className="consult__section">
        <h2>{t('crm.pendingDrives', { defaultValue: 'Lịch lái thử cần xác nhận' })} <span className="consult__count">{pendingDrives.length}</span></h2>
        {queue.loading && !queue.value ? (
          <Spinner label={t('crm.loadingOverview')} />
        ) : queue.error ? (
          <p role="alert" className="consult__notice consult__notice--error">{apiErrorMessage(queue.error)}</p>
        ) : pendingDrives.length === 0 ? (
          <p className="consult__muted">{t('crm.noPendingDrives', { defaultValue: 'Không có lịch nào đang chờ xác nhận.' })}</p>
        ) : (
          <div className="consult__table-wrapper">
            <table className="consult__table">
              <thead>
                <tr>
                  <th>{t('crm.customer')}</th>
                  <th>{t('crm.carInterest')}</th>
                  <th>{t('crm.driveDate', { defaultValue: 'Ngày mong muốn' })}</th>
                  <th>{t('crm.status')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {pendingDrives.map((d) => (
                  <tr key={d.id}>
                    <td>{d.customer_name}<br /><small>{d.customer_phone}</small></td>
                    <td>{d.vehicle_name} · {d.variant_name}<br /><small>{[d.showroom_name ?? d.preferred_location, timeSlotLabel(d.preferred_time)].filter(Boolean).join(' · ') || '—'}</small></td>
                    <td>{new Date(`${d.requested_date}T00:00:00`).toLocaleDateString(locale)}</td>
                    <td><span className={`status-pill status-pill--drive status-pill--${d.status}`}>{driveStatusVi(d.status)}</span></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await scheduleTestDrive(d.id);
                          queue.retry();
                          confirmed.retry();
                          refresh();
                        }}
                      >
                        {t('crm.confirmDrive', { defaultValue: 'Xác nhận' })}
                      </Button>{' '}
                      <Link to={`/staff/leads/${d.lead_id}`}>{t('crm.detail')}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="consult__section">
        <h2>{t('crm.latestLeads')}</h2>
        {leads.length === 0 ? (
          <p className="consult__muted">{t('crm.noLeads')}</p>
        ) : (
          <div className="consult__table-wrapper">
            <table className="consult__table">
              <thead>
                <tr>
                  <th>{t('crm.customer')}</th>
                  <th>{t('crm.carInterest')}</th>
                  <th>{t('crm.createdAt')}</th>
                  <th>{t('crm.status')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sorted.slice(0, 5).map((l) => (
                  <tr key={l.lead_id}>
                    <td>{l.name}<br /><small>{l.phone}</small></td>
                    <td>{vehicleLabel(l.interested_vehicle_ids, names)}</td>
                    <td>{new Date(l.created_at).toLocaleString(locale)}</td>
                    <td><span className={`status-pill status-pill--${l.status}`}>{leadStatusVi(l.status)}</span></td>
                    <td><Link to={`/staff/leads/${l.lead_id}`}>{t('crm.detail')}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div>
          <Link to="/staff/leads"><Button variant="secondary">{t('crm.seeAllLeads')}</Button></Link>
        </div>
      </section>
    </div>
  );
}

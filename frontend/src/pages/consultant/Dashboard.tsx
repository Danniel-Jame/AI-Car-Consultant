/** Consultant dashboard — KPIs from backend analytics + assigned leads. */
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsyncRetry } from 'react-use';
import { getConversion } from '../../api/analyticsApi';
import { listTestDrives, scheduleTestDrive } from '../../api/leadApi';
import { ApiError, apiErrorMessage } from '../../lib/api';
import { driveStatusVi, leadStatusVi } from '../../lib/consultantLabels';
import { useAuthStore } from '../../store/authStore';
import { useConsultantLeads } from '../../layouts/ConsultantLayout';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';

export function ConsultantDashboard() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const navigate = useNavigate();
  // Leads come from the single polling owner in ConsultantLayout —
  // no duplicate intervals here. Metrics refresh alongside.
  const { leads, refresh } = useConsultantLeads();
  const metrics = useAsyncRetry(() => getConversion(), []);
  const queue = useAsyncRetry(() => listTestDrives('requested'), []);

  // Refresh metrics when the shared lead poll refreshes (new lead toast).
  useEffect(() => {
    metrics.retry();
    queue.retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads]);

  // Expired token: move to login once, never hammer the backend.
  useEffect(() => {
    const err = metrics.error;
    if (err instanceof ApiError && err.status === 401) {
      useAuthStore.getState().handleUnauthorized();
      navigate('/consultant/login', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metrics.error]);

  if (metrics.loading) {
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
  const pending = m.new_leads ?? leads.filter((l) => l.status === 'new').length;
  const contacted = m.contacted_leads ?? leads.filter((l) => l.status === 'contacted').length;
  const qualified = m.qualified_leads ?? leads.filter((l) => l.status === 'qualified' || l.status === 'scheduled').length;
  const converted = m.converted_leads ?? leads.filter((l) => l.status === 'converted').length;
  const convRate = m.conversion_rate ?? (leads.length ? converted / leads.length : 0);

  // Truthful consultant-scoped metrics: conversion counts only CONVERTED.
  const cards = [
    { label: t('crm.mNew', { defaultValue: 'Lead mới cần liên hệ' }), value: pending, note: 'Ưu tiên xử lý đầu tiên' },
    { label: t('crm.mContacted', { defaultValue: 'Đã liên hệ' }), value: contacted, note: 'Đang theo dõi nhu cầu' },
    { label: t('crm.mQualified', { defaultValue: 'Tiềm năng' }), value: qualified, note: 'Đã xác định nhu cầu' },
    { label: t('crm.mConvRate', { defaultValue: 'Tỷ lệ chuyển đổi' }), value: `${(convRate * 100).toFixed(0)}%`, note: `${converted}/${m.leads} leads đã chuyển đổi` },
  ];

  // Visual distribution from real rows only (no invented slices).
  const statusCounts: Array<{ key: string; label: string; value: number; color: string }> = [
    { key: 'new', label: t('crm.mNew', { defaultValue: 'Mới' }), value: leads.filter((l) => l.status === 'new').length, color: '#1450c8' },
    { key: 'contacted', label: t('crm.mContacted', { defaultValue: 'Đã liên hệ' }), value: leads.filter((l) => l.status === 'contacted').length, color: '#926100' },
    { key: 'qualified', label: t('crm.mQualified', { defaultValue: 'Tiềm năng' }), value: leads.filter((l) => l.status === 'qualified' || l.status === 'scheduled').length, color: '#0c6b3c' },
    { key: 'converted', label: t('crm.mConverted', { defaultValue: 'Đã chuyển đổi' }), value: leads.filter((l) => l.status === 'converted').length, color: '#5b21b6' },
    { key: 'lost', label: t('crm.mLost', { defaultValue: 'Đã mất' }), value: leads.filter((l) => l.status === 'lost').length, color: '#a12020' },
  ];
  const statusTotal = statusCounts.reduce((s, x) => s + x.value, 0);
  const pendingDrives = queue.value ?? [];
  const topVehicles = (m.top_vehicles ?? []).slice(0, 5);
  const topMax = Math.max(...topVehicles.map((v) => v.leads), 1);

  return (
    <div className="consult__page">
      <header className="consult__page-head">
      <h1 style={{ margin: '0 0 4px' }}>{t('crm.overview')}</h1>
      <p style={{ color: 'var(--text-muted)', margin: 0 }}>{t('crm.activity')}</p>
      </header>
      <div className="consult__cards">
        {cards.map((c) => (
          <div key={c.label} className="consult__card">
            <small>{c.label}</small>
            <strong>{c.value}</strong>
            <span className="consult__card-note">{c.note}</span>
          </div>
        ))}
      </div>
      <div className="consult__dashboard-grid">
        <section className="consult__panel">
          <h3>{t('crm.leadsByStatus', { defaultValue: 'Tiến độ xử lý lead' })}</h3>
          {statusTotal === 0 ? <p className="consult__muted">{t('crm.noLeads')}</p> : statusCounts.map((s) => (
            <div className="consult__bar-row" key={s.key}>
              <span className="consult__bar-label">{s.label}</span>
              <div className="consult__bar-track" role="progressbar" aria-label={s.label} aria-valuenow={s.value} aria-valuemax={statusTotal}>
                <div className="consult__bar-fill" style={{ width: `${(s.value / statusTotal) * 100}%`, background: s.color }} />
              </div>
              <strong className="tnum">{s.value}</strong>
            </div>
          ))}
          {statusTotal > 0 && <p className="consult__muted consult__chart-note">Tổng {statusTotal} lead được phân công cho bạn.</p>}
        </section>
      {topVehicles.length > 0 && (
        <div className="consult__panel">
          <h3 style={{ marginTop: 0 }}>{t('crm.topVehicles', { defaultValue: 'Dòng xe được quan tâm nhất' })}</h3>
          {topVehicles.map((v) => (
            <div key={v.vehicle_id} className="consult__bar-row">
              <span className="consult__bar-label">{v.name}</span>
              <div className="consult__bar-track"><div className="consult__bar-fill" style={{ width: `${Math.round((v.leads / topMax) * 100)}%` }} /></div>
              <strong className="tnum">{v.leads}</strong>
            </div>
          ))}
        </div>
      )}
      </div>
      <section className="consult__section">
      <h2>{t('crm.pendingDrives', { defaultValue: 'Lịch lái thử cần xác nhận' })} <span className="consult__count">{pendingDrives.length}</span></h2>
      {queue.loading ? (
        <Spinner label={t('crm.loadingOverview')} />
      ) : queue.error ? (
        <p role="alert" style={{ color: '#b42318' }}>{apiErrorMessage(queue.error)}</p>
      ) : (queue.value ?? []).length === 0 ? (
        <p style={{ color: 'var(--text-muted)', margin: 0 }}>{t('crm.noPendingDrives', { defaultValue: 'Không có lịch nào đang chờ xác nhận.' })}</p>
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
              {(queue.value ?? []).map((d) => (
                <tr key={d.id}>
                  <td>{d.customer_name}<br /><small style={{ color: 'var(--text-muted)' }}>{d.customer_phone}</small></td>
                  <td>{d.vehicle_name} · {d.variant_name}<br /><small style={{ color: 'var(--text-muted)' }}>{[d.preferred_location, d.preferred_time].filter(Boolean).join(' · ') || '—'}</small></td>
                  <td>{new Date(d.requested_date).toLocaleDateString(locale)}</td>
                  <td><span className={`status-pill status-pill--${d.status}`}>{driveStatusVi(d.status)}</span></td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await scheduleTestDrive(d.id);
                        queue.retry();
                        refresh();
                      }}
                    >
                      {t('crm.confirmDrive', { defaultValue: 'Xác nhận' })}
                    </Button>{' '}
                    <Link to={`/consultant/leads/${d.lead_id}`}>{t('crm.detail')}</Link>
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
        <p>{t('crm.noLeads')}</p>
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
                  <td>{l.name}<br /><small style={{ color: 'var(--text-muted)' }}>{l.phone}</small></td>
                  <td>{l.interested_vehicle_ids.join(', ') || '—'}</td>
                  <td>{new Date(l.created_at).toLocaleString(locale)}</td>
                  <td><span className={`status-pill status-pill--${l.status}`}>{leadStatusVi(l.status)}</span></td>
                  <td><Link to={`/consultant/leads/${l.lead_id}`}>{t('crm.detail')}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ marginTop: 16 }}>
        <Link to="/consultant/leads"><Button variant="secondary">{t('crm.seeAllLeads')}</Button></Link>
      </div>
      </section>
    </div>
  );
}

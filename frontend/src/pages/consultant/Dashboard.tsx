/** Consultant dashboard — KPIs from backend analytics + assigned leads. */
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsyncRetry } from 'react-use';
import { getConversion } from '../../api/analyticsApi';
import { ApiError, apiErrorMessage } from '../../lib/api';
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

  // Refresh metrics when the shared lead poll refreshes (new lead toast).
  useEffect(() => {
    metrics.retry();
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
    { label: t('crm.mTotal', { defaultValue: 'Tổng leads' }), value: m.leads },
    { label: t('crm.mNew', { defaultValue: 'Mới' }), value: pending },
    { label: t('crm.mContacted', { defaultValue: 'Đã liên hệ' }), value: contacted },
    { label: t('crm.mQualified', { defaultValue: 'Tiềm năng' }), value: qualified },
    { label: t('crm.mConverted', { defaultValue: 'Đã chuyển đổi' }), value: converted },
    { label: t('crm.mConvRate', { defaultValue: 'Tỷ lệ chuyển đổi' }), value: `${(convRate * 100).toFixed(0)}%` },
    { label: t('crm.convToLead'), value: `${(m.conversation_to_lead_rate * 100).toFixed(0)}%` },
    { label: t('crm.leadToDrive'), value: `${(m.lead_to_test_drive_rate * 100).toFixed(0)}%` },
  ];

  return (
    <div>
      <h1 style={{ margin: '0 0 4px' }}>{t('crm.overview')}</h1>
      <p style={{ color: '#64748b', margin: 0 }}>{t('crm.activity')}</p>
      <div className="consult__cards">
        {cards.map((c) => (
          <div key={c.label} className="consult__card">
            <small>{c.label}</small>
            <strong>{c.value}</strong>
          </div>
        ))}
      </div>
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
                  <td>{l.name}<br /><small style={{ color: '#64748b' }}>{l.phone}</small></td>
                  <td>{l.interested_vehicle_ids.join(', ') || '—'}</td>
                  <td>{new Date(l.created_at).toLocaleString(locale)}</td>
                  <td><span className={`status-pill status-pill--${l.status}`}>{l.status}</span></td>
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
    </div>
  );
}

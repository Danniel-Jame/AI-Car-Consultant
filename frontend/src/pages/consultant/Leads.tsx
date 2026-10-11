/** Assigned leads — searchable/filterable by backend LeadStatus. */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync } from 'react-use';
import { listAssignedLeads } from '../../api/leadApi';
import { apiErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { leadStatusVi } from '../../lib/consultantLabels';
import { useVehicleNames, vehicleLabel } from '../../lib/consultantTheme';
import type { LeadStatus } from '../../types/api';

export function ConsultantLeads() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const [status, setStatus] = useState<'' | LeadStatus>('');
  const [query, setQuery] = useState('');
  const data = useAsync(() => listAssignedLeads(status || undefined), [status]);
  const names = useVehicleNames();

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...(data.value ?? [])].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
    if (!q) return list;
    return list.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.phone.includes(q) ||
        l.lead_id.toLowerCase().includes(q),
    );
  }, [data.value, query]);

  return (
    <div className="consult__page">
      <header className="consult__page-head consult__page-head--row">
        <div><h1>{t('crm.leads')}</h1><p>{t('crm.assignedOnly')}</p></div>
        <nav className="consult__view-switch" aria-label="Kiểu hiển thị">
          <Link to="/consultant/leads" className="is-active" aria-current="page">☰ Danh sách</Link>
          <Link to="/consultant/pipeline">🗂️ Pipeline</Link>
        </nav>
      </header>
      <div className="consult__filters">
        <label className="consult__field">
          {t('crm.status')}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as '' | LeadStatus)}
            className="consult__select"
          >
            <option value="">{t('catalog.all')}</option>
            {(['new', 'contacted', 'qualified', 'converted', 'lost'] as const).map((s) => (
              <option key={s} value={s}>{leadStatusVi(s)}</option>
            ))}
          </select>
        </label>
        <Input label={t('crm.searchPh')} value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} />
      </div>

      {data.loading ? (
        <Spinner label={t('crm.loadingLeads')} />
      ) : data.error ? (
        <EmptyState title={t('crm.leadsFail')} description={apiErrorMessage(data.error)} />
      ) : rows.length === 0 ? (
        <EmptyState title={t('crm.noLead')} description={t('crm.tryOtherFilter')} />
      ) : (
        <div className="consult__table-wrapper">
          <table className="consult__table">
            <thead>
              <tr>
                <th>{t('crm.customer')}</th>
                <th>{t('crm.phone')}</th>
                <th>{t('crm.carInterest')}</th>
                <th>{t('crm.status')}</th>
                <th>{t('crm.createdAt')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.lead_id}>
                  <td>{l.name}</td>
                  <td>{l.phone}</td>
                  <td>{vehicleLabel(l.interested_vehicle_ids, names)}</td>
                  <td><span className={`status-pill status-pill--${l.status}`}>{leadStatusVi(l.status)}</span></td>
                  <td>{new Date(l.created_at).toLocaleDateString(locale)}</td>
                  <td><Link to={`/consultant/leads/${l.lead_id}`}>{t('crm.detail')}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

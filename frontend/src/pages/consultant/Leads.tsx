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
import type { LeadStatus } from '../../types/api';

export function ConsultantLeads() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const [status, setStatus] = useState<'' | LeadStatus>('');
  const [query, setQuery] = useState('');
  const data = useAsync(() => listAssignedLeads(status || undefined), [status]);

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
    <div>
      <h1 style={{ margin: '0 0 4px' }}>{t('crm.leads')}</h1>
      <p style={{ color: '#64748b', marginTop: 0 }}>{t('crm.assignedOnly')}</p>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 600 }}>
          {t('crm.status')}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as '' | LeadStatus)}
            style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          >
            <option value="">{t('catalog.all')}</option>
            <option value="new">new</option>
            <option value="contacted">contacted</option>
            <option value="qualified">qualified</option>
            <option value="converted">converted</option>
            <option value="lost">lost</option>
          </select>
        </label>
        <Input label={t('crm.searchPh')} value={query} onChange={(e) => setQuery(e.target.value)} />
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
                  <td>{l.interested_vehicle_ids.join(', ')}</td>
                  <td><span className={`status-pill status-pill--${l.status}`}>{l.status}</span></td>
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

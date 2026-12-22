/** Admin: registered customer accounts with their contact data and lead count (filters + pages). */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync } from 'react-use';
import { fetchAdminCustomers } from '../../api/adminApi';
import { apiErrorMessage } from '../../lib/api';
import { cityLabelT } from '../../lib/slots';
import { toUILang } from '../../lib/format';
import { Spinner } from '../../components/ui/Spinner';
import { Pagination, usePaged } from '../../components/staff/Pagination';
import './staffPages.css';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const PERIODS = [
  { value: '', label: 'Mọi thời gian' },
  { value: '7', label: '7 ngày qua' },
  { value: '30', label: '30 ngày qua' },
  { value: '90', label: '90 ngày qua' },
];

export function StaffCustomers() {
  const { t, i18n } = useTranslation();
  const locale = toUILang(i18n.language) === 'en' ? 'en-US' : 'vi-VN';
  const customers = useAsync(() => fetchAdminCustomers(), []);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [leads, setLeads] = useState('');
  const [period, setPeriod] = useState('');

  const rows = useMemo(() => {
    const since = period ? Date.now() - Number(period) * 86_400_000 : 0;
    const q = norm(query.trim());
    return (customers.value ?? [])
      .filter((c) => !city || c.city === city)
      .filter((c) => !leads || (leads === 'yes' ? c.lead_count > 0 : c.lead_count === 0))
      .filter((c) => !since || (c.created_at && +new Date(c.created_at) >= since))
      .filter((c) => !q || norm(`${c.full_name ?? ''} ${c.username} ${c.phone ?? ''} ${c.email ?? ''}`).includes(q));
  }, [customers.value, city, leads, period, query]);
  const paged = usePaged(rows, [query, city, leads, period].join('|'));
  const hasFilters = Boolean(query || city || leads || period);

  if (customers.loading) return <Spinner label="Đang tải khách hàng…" />;
  if (customers.error) return <p role="alert" className="consult__notice consult__notice--error">{apiErrorMessage(customers.error)}</p>;

  return (
    <div className="consult__page">
      <header className="consult__page-head">
        <h1>{t('staff.customers')}</h1>
      </header>
      <div className="st-filters">
        <label className="st-filters__search">
          Tìm kiếm
          <input className="consult__select" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tên, email, số điện thoại" maxLength={80} />
        </label>
        <label>
          Khu vực
          <select className="consult__select" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">Mọi khu vực</option>
            <option value="hcm">{t('city.hcm')}</option>
            <option value="hn">{t('city.hn')}</option>
          </select>
        </label>
        <label>
          Yêu cầu
          <select className="consult__select" value={leads} onChange={(e) => setLeads(e.target.value)}>
            <option value="">Tất cả</option>
            <option value="yes">Đã gửi yêu cầu</option>
            <option value="no">Chưa gửi yêu cầu</option>
          </select>
        </label>
        <label>
          Đăng ký
          <select className="consult__select" value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        {hasFilters && (
          <button type="button" className="st-filters__reset" onClick={() => { setQuery(''); setCity(''); setLeads(''); setPeriod(''); }}>Xóa bộ lọc</button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="consult__muted">Không có khách hàng phù hợp.</p>
      ) : (
        <>
          <div className="consult__table-wrapper">
            <table className="consult__table">
              <thead>
                <tr><th>{t('crm.customer')}</th><th>Liên hệ</th><th>Khu vực</th><th>Lead</th><th>Đăng ký</th><th>Đăng nhập gần nhất</th></tr>
              </thead>
              <tbody>
                {paged.items.map((c) => (
                  <tr key={c.id}>
                    <td><div className="st-person"><strong>{c.full_name ?? '—'}</strong><small>{c.username}</small></div></td>
                    <td>{c.phone ? <a className="st-tel" href={`tel:${c.phone}`}>{c.phone}</a> : '—'}<br /><small>{c.email ?? ''}</small></td>
                    <td>{c.city ? cityLabelT(c.city, t) : '—'}</td>
                    <td className="tnum">
                      {c.lead_count > 0 && c.phone
                        ? <Link to={`/staff/leads?q=${encodeURIComponent(c.phone)}`}>{c.lead_count}</Link>
                        : c.lead_count}
                    </td>
                    <td>{c.created_at ? new Date(c.created_at).toLocaleDateString(locale) : '—'}</td>
                    <td>{c.last_login_at ? new Date(c.last_login_at).toLocaleString(locale) : 'Chưa đăng nhập'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...paged} unit="khách hàng" />
        </>
      )}
    </div>
  );
}

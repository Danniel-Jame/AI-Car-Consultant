/** Admin: registered customer accounts with their contact data and lead count. */
import { useState } from 'react';
import { useAsync } from 'react-use';
import { fetchAdminCustomers } from '../../api/adminApi';
import { apiErrorMessage } from '../../lib/api';
import { CITY_LABELS } from '../../lib/slots';
import { Spinner } from '../../components/ui/Spinner';
import './staffPages.css';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function StaffCustomers() {
  const customers = useAsync(() => fetchAdminCustomers(), []);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');

  if (customers.loading) return <Spinner label="Đang tải khách hàng…" />;
  if (customers.error) return <p role="alert" className="consult__notice consult__notice--error">{apiErrorMessage(customers.error)}</p>;
  const rows = (customers.value ?? [])
    .filter((c) => !city || c.city === city)
    .filter((c) => !query.trim() || norm(`${c.full_name ?? ''} ${c.username} ${c.phone ?? ''} ${c.email ?? ''}`).includes(norm(query.trim())));

  return (
    <div className="consult__page">
      <header className="consult__page-head">
        <h1>Khách hàng</h1>
        <p>Tài khoản khách đã đăng ký. Thông tin liên hệ được tự điền vào biểu mẫu lái thử và yêu cầu tư vấn của họ.</p>
      </header>
      <div className="st-toolbar">
        <label className="consult__search">
          <span className="sr-only">Tìm khách hàng</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tên, email, số điện thoại…" />
        </label>
        <select className="consult__select" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Lọc theo khu vực">
          <option value="">Mọi khu vực</option>
          {Object.entries(CITY_LABELS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
        <span className="consult__muted">{rows.length} khách hàng</span>
      </div>
      <div className="consult__table-wrapper">
        <table className="consult__table">
          <thead>
            <tr><th>Khách hàng</th><th>Liên hệ</th><th>Khu vực</th><th>Lead</th><th>Đăng ký</th><th>Đăng nhập gần nhất</th></tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><div className="st-person"><strong>{c.full_name ?? '—'}</strong><small>{c.username}</small></div></td>
                <td>{c.phone ? <a className="st-tel" href={`tel:${c.phone}`}>{c.phone}</a> : '—'}<br /><small>{c.email ?? ''}</small></td>
                <td>{c.city ? CITY_LABELS[c.city] ?? c.city : '—'}</td>
                <td className="tnum">{c.lead_count}</td>
                <td>{c.created_at ? new Date(c.created_at).toLocaleDateString('vi-VN') : '—'}</td>
                <td>{c.last_login_at ? new Date(c.last_login_at).toLocaleString('vi-VN') : 'Chưa đăng nhập'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Assigned leads — searchable/filterable by backend LeadStatus. */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsync } from 'react-use';
import { listAssignedLeads } from '../../api/leadApi';
import { apiErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import type { LeadStatus } from '../../types/api';

export function ConsultantLeads() {
  const [status, setStatus] = useState<'' | LeadStatus>('');
  const [query, setQuery] = useState('');
  const data = useAsync(() => listAssignedLeads(status || undefined), [status]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data.value ?? [];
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
      <h1 style={{ margin: '0 0 4px' }}>Leads được giao</h1>
      <p style={{ color: '#64748b', marginTop: 0 }}>Chỉ hiển thị leads được phân công cho bạn.</p>
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 600 }}>
          Trạng thái
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as '' | LeadStatus)}
            style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1' }}
          >
            <option value="">Tất cả</option>
            <option value="new">new</option>
            <option value="contacted">contacted</option>
            <option value="scheduled">scheduled</option>
          </select>
        </label>
        <Input label="Tìm kiếm (tên / SĐT / mã)" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {data.loading ? (
        <Spinner label="Đang tải leads…" />
      ) : data.error ? (
        <EmptyState title="Không tải được leads" description={apiErrorMessage(data.error)} />
      ) : rows.length === 0 ? (
        <EmptyState title="Không có lead" description="Thử đổi bộ lọc hoặc từ khóa tìm kiếm." />
      ) : (
        <div className="consult__table-wrapper">
          <table className="consult__table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Điện thoại</th>
                <th>Xe quan tâm</th>
                <th>Trạng thái</th>
                <th>Ngày tạo</th>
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
                  <td>{new Date(l.created_at).toLocaleDateString('vi-VN')}</td>
                  <td><Link to={`/consultant/leads/${l.lead_id}`}>Chi tiết</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

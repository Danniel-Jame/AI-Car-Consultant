/** Consultant dashboard — KPIs from backend analytics + assigned leads. */
import { Link } from 'react-router-dom';
import { useAsyncRetry } from 'react-use';
import { getConversion } from '../../api/analyticsApi';
import { listAssignedLeads } from '../../api/leadApi';
import { apiErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';

export function ConsultantDashboard() {
  const data = useAsyncRetry(() => Promise.all([getConversion(), listAssignedLeads()]), []);

  if (data.loading) {
    return <Spinner label="Đang tải tổng quan…" />;
  }
  if (data.error || !data.value) {
    return (
      <EmptyState
        title="Không tải được dữ liệu"
        description={data.error ? apiErrorMessage(data.error) : undefined}
        action={<Button variant="primary" onClick={() => data.retry()}>Thử lại</Button>}
      />
    );
  }

  const [metrics, leads] = data.value;
  const pending = leads.filter((l) => l.status === 'new').length;
  const contacted = leads.filter((l) => l.status === 'contacted').length;

  const cards = [
    { label: 'Leads được giao', value: leads.length },
    { label: 'Chờ xử lý (new)', value: pending },
    { label: 'Đã liên hệ', value: contacted },
    { label: 'Lượt lái thử', value: metrics.test_drive_requests },
    { label: 'Hội thoại → Lead', value: `${(metrics.conversation_to_lead_rate * 100).toFixed(0)}%` },
    { label: 'Lead → Lái thử', value: `${(metrics.lead_to_test_drive_rate * 100).toFixed(0)}%` },
  ];

  return (
    <div>
      <h1 style={{ margin: '0 0 4px' }}>Tổng quan</h1>
      <p style={{ color: '#64748b', margin: 0 }}>Hoạt động tư vấn của bạn từ dữ liệu backend.</p>
      <div className="consult__cards">
        {cards.map((c) => (
          <div key={c.label} className="consult__card">
            <small>{c.label}</small>
            <strong>{c.value}</strong>
          </div>
        ))}
      </div>
      <h2>Leads mới nhất</h2>
      {leads.length === 0 ? (
        <p>Chưa có lead nào được giao.</p>
      ) : (
        <div className="consult__table-wrapper">
          <table className="consult__table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Điện thoại</th>
                <th>Trạng thái</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {leads.slice(0, 5).map((l) => (
                <tr key={l.lead_id}>
                  <td>{l.name}</td>
                  <td>{l.phone}</td>
                  <td><span className={`status-pill status-pill--${l.status}`}>{l.status}</span></td>
                  <td><Link to={`/consultant/leads/${l.lead_id}`}>Chi tiết</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ marginTop: 16 }}>
        <Link to="/consultant/leads"><Button variant="secondary">Xem tất cả leads</Button></Link>
      </div>
    </div>
  );
}

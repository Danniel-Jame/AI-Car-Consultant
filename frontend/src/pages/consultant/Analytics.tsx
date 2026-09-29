/** Conversion analytics — backend aggregates rendered as-is. */
import { useAsyncRetry } from 'react-use';
import { getConversion } from '../../api/analyticsApi';
import { apiErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';

export function ConsultantAnalytics() {
  const data = useAsyncRetry(() => getConversion(), []);

  if (data.loading) return <Spinner label="Đang tải phân tích…" />;
  if (data.error || !data.value) {
    return (
      <EmptyState
        title="Không tải được phân tích"
        description={data.error ? apiErrorMessage(data.error) : undefined}
        action={<Button variant="primary" onClick={() => data.retry()}>Thử lại</Button>}
      />
    );
  }

  const m = data.value;
  const rows: Array<[string, string | number, string]> = [
    ['Hội thoại', m.conversations, 'Phiên có ít nhất 1 tin nhắn khách hàng'],
    ['Chạm gợi ý', m.recommendation_reached, 'Phiên đã tới bước đề xuất xe'],
    ['Leads', m.leads, 'Tổng số lead đã tạo'],
    ['Yêu cầu lái thử', m.test_drive_requests, 'Tổng số lượt đặt lái thử'],
    ['Hội thoại → Lead', `${(m.conversation_to_lead_rate * 100).toFixed(1)}%`, `${m.conversations_with_lead}/${m.conversations}`],
    ['Lead → Lái thử', `${(m.lead_to_test_drive_rate * 100).toFixed(1)}%`, `${m.leads_with_test_drive}/${m.leads}`],
  ];

  return (
    <div>
      <h1 style={{ margin: '0 0 4px' }}>Phân tích chuyển đổi</h1>
      <p style={{ color: '#64748b', marginTop: 0 }}>Tổng hợp từ PostgreSQL — không tính toán lại ở frontend.</p>
      <div className="consult__cards">
        {rows.map(([label, value, hint]) => (
          <div key={label} className="consult__card" title={hint}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div style={{ background: '#fff', border: '1px solid #e2e8f2', borderRadius: 12, padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Phễu chuyển đổi</h3>
        <FunnelBar label="Hội thoại" value={m.conversations} max={Math.max(m.conversations, 1)} />
        <FunnelBar label="Leads" value={m.leads} max={Math.max(m.conversations, 1)} />
        <FunnelBar label="Lái thử" value={m.test_drive_requests} max={Math.max(m.conversations, 1)} />
      </div>
    </div>
  );
}

function FunnelBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 60px', gap: 12, alignItems: 'center', margin: '8px 0' }}>
      <span>{label}</span>
      <div style={{ background: '#eef2f7', borderRadius: 6, height: 18 }}>
        <div style={{ width: `${pct}%`, background: '#146cff', borderRadius: 6, height: '100%' }} />
      </div>
      <strong>{value}</strong>
    </div>
  );
}

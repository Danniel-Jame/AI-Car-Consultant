import { useEffect, useState } from 'react';
import { assignAdminLead, fetchAdminConsultants, fetchAdminLeads } from '../../api/adminApi';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import type { AdminConsultantItem, AdminLeadItem } from '../../types/api';

export function AdminLeads() {
  const [leads, setLeads] = useState<AdminLeadItem[]>([]);
  const [consultants, setConsultants] = useState<AdminConsultantItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [consultantFilter, setConsultantFilter] = useState<string>('all');

  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [leadsData, consultantsData] = await Promise.all([
        fetchAdminLeads(),
        fetchAdminConsultants(),
      ]);
      setLeads(leadsData);
      setConsultants(consultantsData);
    } catch {
      setFeedback('Không thể tải danh sách leads.');
    } finally {
      setLoading(false);
    }
  }

  async function handleReassign(leadId: string, newConsultantId: string | null) {
    setAssigningId(leadId);
    try {
      const updated = await assignAdminLead(leadId, newConsultantId);
      setLeads((prev) => prev.map((l) => (l.lead_id === leadId ? updated : l)));
      setFeedback(`Đã chuyển lead cho ${updated.consultant_name || 'chưa phân công'}.`);
    } catch {
      setFeedback('Lỗi phân công lead.');
    } finally {
      setAssigningId(null);
    }
  }

  const filteredLeads = leads.filter((l) => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    if (consultantFilter !== 'all') {
      if (consultantFilter === 'unassigned' && l.consultant_id !== null) return false;
      if (consultantFilter !== 'unassigned' && l.consultant_id !== consultantFilter) return false;
    }
    return true;
  });

  const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
    new: { label: 'Mới gửi', color: '#2563eb', bg: '#eff6ff' },
    contacted: { label: 'Đã liên hệ', color: '#d97706', bg: '#fffbeb' },
    qualified: { label: 'Đủ điều kiện', color: '#7c3aed', bg: '#f5f3ff' },
    converted: { label: 'Đã hoàn tất', color: '#16a34a', bg: '#f0fdf4' },
    lost: { label: 'Đã hủy', color: '#dc2626', bg: '#fef2f2' },
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 6px 0', color: '#0f172a' }}>
            Quản lý Leads Khách hàng & Tư vấn viên
          </h1>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>
            Theo dõi tất cả yêu cầu tư vấn, trạng thái xử lý và trực tiếp phân công hoặc điều chuyển tư vấn viên.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadData}>
          🔄 Làm mới dữ liệu
        </Button>
      </div>

      {feedback && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 16px', color: '#166534', marginBottom: 20, fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#166534', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* Filter and Overview Bar */}
      <Card padding="md" style={{ marginBottom: 24, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>Lọc theo trạng thái:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
          >
            <option value="all">Tất cả ({leads.length})</option>
            <option value="new">Mới gửi</option>
            <option value="contacted">Đã liên hệ</option>
            <option value="qualified">Đủ điều kiện</option>
            <option value="converted">Đã hoàn tất</option>
            <option value="lost">Đã hủy</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>Lọc theo Tư vấn viên:</label>
          <select
            value={consultantFilter}
            onChange={(e) => setConsultantFilter(e.target.value)}
            style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff' }}
          >
            <option value="all">Tất cả tư vấn viên</option>
            <option value="unassigned">Chưa phân công</option>
            {consultants.map((c) => (
              <option key={c.id} value={c.id}>
                {c.username} ({c.assigned_lead_count} leads)
              </option>
            ))}
          </select>
        </div>

        <div style={{ marginLeft: 'auto', fontSize: 13, color: '#64748b' }}>
          Hiển thị <strong>{filteredLeads.length}</strong> / {leads.length} leads
        </div>
      </Card>

      {/* Leads Table */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
          <Spinner label="Đang tải danh sách leads..." />
        </div>
      ) : filteredLeads.length === 0 ? (
        <Card padding="lg" style={{ textAlign: 'center', color: '#64748b' }}>
          Không tìm thấy lead nào phù hợp với bộ lọc hiện tại.
        </Card>
      ) : (
        <Card padding="sm">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', color: '#475569', borderBottom: '1px solid #e2e8f0' }}>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600 }}>Khách hàng</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600 }}>Liên hệ</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600 }}>Dòng xe quan tâm</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600 }}>Trạng thái</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600 }}>Tư vấn viên phụ trách</th>
                  <th style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600 }}>Thời gian</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead) => {
                  const meta = STATUS_META[lead.status] || { label: lead.status, color: '#64748b', bg: '#f1f5f9' };
                  const isAssigning = assigningId === lead.lead_id;

                  return (
                    <tr key={lead.lead_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#0f172a' }}>
                        {lead.name}
                        <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 400 }}>{lead.lead_id}</div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{lead.phone}</div>
                        {lead.email && <div style={{ fontSize: 11, color: '#64748b' }}>{lead.email}</div>}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {lead.interested_vehicle_ids.length > 0 ? (
                            lead.interested_vehicle_ids.map((vId) => (
                              <span
                                key={vId}
                                style={{
                                  background: '#f1f5f9',
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  textTransform: 'uppercase',
                                }}
                              >
                                {vId}
                              </span>
                            ))
                          ) : (
                            <span style={{ color: '#94a3b8' }}>–</span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            background: meta.bg,
                            color: meta.color,
                          }}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <select
                            value={lead.consultant_id || ''}
                            onChange={(e) => handleReassign(lead.lead_id, e.target.value ? e.target.value : null)}
                            disabled={isAssigning}
                            style={{
                              padding: '4px 8px',
                              borderRadius: 6,
                              border: '1px solid #cbd5e1',
                              fontSize: 12,
                              fontWeight: 600,
                              background: lead.consultant_id ? '#fff' : '#fffbeb',
                              color: lead.consultant_id ? '#0f172a' : '#b45309',
                            }}
                          >
                            <option value="">Chưa phân công</option>
                            {consultants.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.username}
                              </option>
                            ))}
                          </select>
                          {isAssigning && <span style={{ fontSize: 11, color: '#2563eb' }}>...</span>}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: 12, color: '#64748b' }}>
                        {new Date(lead.created_at).toLocaleDateString('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

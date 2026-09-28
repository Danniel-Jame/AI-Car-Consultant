/**
 * Consultant — Premium Workspace Dashboard
 * Refactored: uses Card, Button, Pill, EmptyState, Spinner, Modal, PageHead.
 * Zero business-logic changes.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { getLeads, type Lead, updateLeadStatus } from '../api/leadApi';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Pill } from '../components/ui/Pill';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';
import { Modal } from '../components/ui/Modal';
import { staggerParent, fadeUp } from '../lib/motion';

interface LeadStats {
  total: number;
  new: number;
  contacted: number;
  qualified: number;
  converted: number;
}

const STATUS_META: Record<string, { label: string; variant: 'blue' | 'amber' | 'purple' | 'green' }> = {
  new: { label: 'Mới', variant: 'blue' },
  contacted: { label: 'Đã liên hệ', variant: 'amber' },
  qualified: { label: 'Tiềm năng', variant: 'purple' },
  converted: { label: 'Đã chốt', variant: 'green' },
};

export const Consultant = () => {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<LeadStats>({
    total: 0, new: 0, contacted: 0, qualified: 0, converted: 0,
  });
  const [activeTab, setActiveTab] = useState<'all' | 'new' | 'contacted' | 'qualified'>('all');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  useEffect(() => {
    const loadLeads = async () => {
      try {
        const data = await getLeads();
        setLeads(data);
        setStats({
          total: data.length,
          new: data.filter((l) => l.status === 'new').length,
          contacted: data.filter((l) => l.status === 'contacted').length,
          qualified: data.filter((l) => l.status === 'qualified').length,
          converted: data.filter((l) => l.status === 'converted').length,
        });
      } catch (error) {
        console.error('Failed to load leads:', error);
      } finally {
        setLoading(false);
      }
    };
    loadLeads();
    const interval = setInterval(loadLeads, 30000);
    return () => clearInterval(interval);
  }, []);

  const calculateStats = (data: Lead[]) => {
    setStats({
      total: data.length,
      new: data.filter((l) => l.status === 'new').length,
      contacted: data.filter((l) => l.status === 'contacted').length,
      qualified: data.filter((l) => l.status === 'qualified').length,
      converted: data.filter((l) => l.status === 'converted').length,
    });
  };

  const getFilteredLeads = () => {
    switch (activeTab) {
      case 'new': return leads.filter((l) => l.status === 'new');
      case 'contacted': return leads.filter((l) => l.status === 'contacted');
      case 'qualified': return leads.filter((l) => l.status === 'qualified');
      default: return leads;
    }
  };

  const handleStatusChange = async (leadId: string, newStatus: string) => {
    try {
      const updated = await updateLeadStatus(leadId, newStatus);
      const next = leads.map((l) => (l.id === leadId ? updated : l));
      setLeads(next);
      calculateStats(next);
      if (selectedLead?.id === leadId) setSelectedLead(updated);
    } catch (error) {
      console.error('Failed to update status:', error);
    }
  };

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('vi-VN', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    });

  if (loading) {
    return (
      <div className="consultant-loading">
        <Spinner size={40} />
        <p>Đang tải dữ liệu...</p>
      </div>
    );
  }

  const filteredLeads = getFilteredLeads();
  const conversionRate = stats.total > 0 ? Math.round((stats.converted / stats.total) * 100) : 0;

  return (
    <div className="consultant">
      <PageHead
        eyebrow={new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' })}
        title="VinFast Advisor"
        subtitle="Quản lý khách hàng tiềm năng theo thời gian thực"
        actions={
          <Link to="/">
            <Button variant="secondary">Về trang chủ</Button>
          </Link>
        }
      />

      <div className="consultant__layout">
        {/* Sidebar */}
        <aside className="consultant__sidebar">
          <Card variant="elevated" padding="lg" className="consultant__stat-card">
            <h3>Tổng quan</h3>
            <div className="consultant__stat-number">{stats.total}</div>
            <div className="consultant__stat-label">Tổng leads</div>
          </Card>

          <Card variant="outlined" padding="lg" className="consultant__filter-card">
            <h3>Theo trạng thái</h3>
            <div className="consultant__filter-list">
              {[
                { key: 'all', label: 'Tất cả', count: stats.total, dot: 'all' },
                { key: 'new', label: 'Mới', count: stats.new, dot: 'blue' },
                { key: 'contacted', label: 'Đã liên hệ', count: stats.contacted, dot: 'amber' },
                { key: 'qualified', label: 'Tiềm năng', count: stats.qualified, dot: 'purple' },
              ].map((item) => (
                <button
                  key={item.key}
                  className={`consultant__filter-item ${activeTab === item.key ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(item.key as typeof activeTab)}
                >
                  <span className={`consultant__filter-dot consultant__filter-dot--${item.dot}`} />
                  {item.label}
                  <span className="consultant__filter-count">{item.count}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card variant="elevated" padding="lg" className="consultant__conv-card">
            <h3>Chuyển đổi</h3>
            <div className="consultant__conv-rate">{conversionRate}%</div>
            <div className="consultant__conv-bar">
              <motion.div
                className="consultant__conv-fill"
                initial={{ width: 0 }}
                animate={{ width: `${conversionRate}%` }}
                transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
            <div className="consultant__conv-label">
              {stats.converted} / {stats.total} leads
            </div>
          </Card>
        </aside>

        {/* Main */}
        <main className="consultant__main">
          <Card variant="outlined" padding="lg" className="consultant__search">
            <input type="text" placeholder="Tìm kiếm khách hàng..." />
            <svg viewBox="0 0 16 16" fill="none">
              <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M11 11L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </Card>

          <motion.div
            className="consultant__list"
            variants={staggerParent(0.04, 0.05)}
            initial="hidden"
            animate="show"
          >
            {filteredLeads.length === 0 ? (
              <EmptyState
                icon="📋"
                title="Chưa có khách hàng nào"
                description="Khi có khách hàng đăng ký, họ sẽ xuất hiện tại đây"
              />
            ) : (
              filteredLeads.map((lead) => {
                const meta = STATUS_META[lead.status] ?? { label: lead.status, variant: 'blue' as const };
                return (
                  <motion.button
                    key={lead.id}
                    variants={fadeUp}
                    className={`consultant__lead ${selectedLead?.id === lead.id ? 'is-selected' : ''}`}
                    onClick={() => setSelectedLead(lead)}
                  >
                    <div className="consultant__lead-avatar">
                      {lead.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="consultant__lead-info">
                      <div className="consultant__lead-name">{lead.name}</div>
                      <div className="consultant__lead-phone">{lead.phone}</div>
                      <div className="consultant__lead-meta">
                        {lead.budget_max_vnd && (
                          <span>💰 {(lead.budget_max_vnd / 1_000_000).toFixed(0)} triệu</span>
                        )}
                        {lead.passenger_count && <span>👥 {lead.passenger_count} chỗ</span>}
                        {lead.usage_modes && lead.usage_modes.length > 0 && (
                          <span>🚗 {lead.usage_modes.join(', ')}</span>
                        )}
                      </div>
                    </div>
                    <div className="consultant__lead-right">
                      <Pill variant={meta.variant} size="sm">{meta.label}</Pill>
                      <span className="consultant__lead-time">{formatDate(lead.created_at)}</span>
                    </div>
                  </motion.button>
                );
              })
            )}
          </motion.div>
        </main>
      </div>

      {/* Detail modal */}
      <Modal
        isOpen={!!selectedLead}
        onClose={() => setSelectedLead(null)}
        size="md"
        title={selectedLead?.name ?? ''}
        subtitle={selectedLead?.phone}
      >
        {selectedLead && (
          <div className="consultant__detail">
            <div className="consultant__detail-head">
              <div className="consultant__lead-avatar consultant__lead-avatar--lg">
                {selectedLead.name.charAt(0).toUpperCase()}
              </div>
              {selectedLead.email && (
                <a href={`mailto:${selectedLead.email}`}>{selectedLead.email}</a>
              )}
            </div>

            <section className="consultant__detail-section">
              <h5>Nhu cầu</h5>
              <div className="consultant__detail-grid">
                {selectedLead.budget_max_vnd && (
                  <div>
                    <span className="consultant__detail-label">Ngân sách</span>
                    <span className="consultant__detail-value">
                      {(selectedLead.budget_max_vnd / 1_000_000).toFixed(0)} triệu
                    </span>
                  </div>
                )}
                {selectedLead.passenger_count && (
                  <div>
                    <span className="consultant__detail-label">Số chỗ</span>
                    <span className="consultant__detail-value">{selectedLead.passenger_count} người</span>
                  </div>
                )}
                {selectedLead.daily_distance_km && (
                  <div>
                    <span className="consultant__detail-label">Quãng đường</span>
                    <span className="consultant__detail-value">{selectedLead.daily_distance_km} km/ngày</span>
                  </div>
                )}
              </div>
              {selectedLead.usage_modes && selectedLead.usage_modes.length > 0 && (
                <div className="consultant__tags">
                  {selectedLead.usage_modes.map((mode) => (
                    <Pill key={mode} variant="neutral" size="sm">{mode}</Pill>
                  ))}
                </div>
              )}
            </section>

            {selectedLead.shortlisted_vehicle_ids && selectedLead.shortlisted_vehicle_ids.length > 0 && (
              <section className="consultant__detail-section">
                <h5>Xe quan tâm</h5>
                <div className="consultant__tags">
                  {selectedLead.shortlisted_vehicle_ids.map((id) => (
                    <Pill key={id} variant="blue" size="sm">{id}</Pill>
                  ))}
                </div>
              </section>
            )}

            {selectedLead.notes && (
              <section className="consultant__detail-section">
                <h5>Ghi chú</h5>
                <p className="consultant__detail-notes">{selectedLead.notes}</p>
              </section>
            )}

            <section className="consultant__detail-section">
              <h5>Cập nhật trạng thái</h5>
              <div className="consultant__status-actions">
                {[
                  { key: 'contacted', label: 'Đã liên hệ' },
                  { key: 'qualified', label: 'Tiềm năng' },
                  { key: 'converted', label: 'Đã chốt' },
                ].map((s) => (
                  <Button
                    key={s.key}
                    variant={selectedLead.status === s.key ? 'primary' : 'secondary'}
                    size="sm"
                    fullWidth
                    onClick={() => handleStatusChange(selectedLead.id, s.key)}
                  >
                    {s.label}
                  </Button>
                ))}
              </div>
            </section>
          </div>
        )}
      </Modal>

      <style>{`
        .consultant { display: flex; flex-direction: column; gap: var(--vf-space-6); }
        .consultant-loading {
          display: flex; flex-direction: column; align-items: center; gap: var(--vf-space-3);
          padding: var(--vf-space-16) 0; color: var(--vf-muted);
        }
        .consultant__layout {
          display: grid;
          grid-template-columns: 280px 1fr;
          gap: var(--vf-space-5);
          align-items: flex-start;
        }
        @media (max-width: 1024px) {
          .consultant__layout { grid-template-columns: 1fr; }
        }
        .consultant__sidebar { display: flex; flex-direction: column; gap: var(--vf-space-3); }
        .consultant__stat-card { text-align: center; }
        .consultant__stat-card h3 {
          margin: 0 0 var(--vf-space-3);
          font-size: var(--vf-text-sm); text-transform: uppercase;
          letter-spacing: var(--vf-tracking-widest); color: var(--vf-muted);
        }
        .consultant__stat-number {
          font-size: 48px; font-weight: var(--vf-weight-black);
          background: linear-gradient(135deg, var(--vf-navy-800), var(--vf-blue-600));
          -webkit-background-clip: text; background-clip: text; color: transparent;
          line-height: 1;
        }
        .consultant__stat-label {
          font-size: var(--vf-text-sm); color: var(--vf-muted); margin-top: 4px;
        }
        .consultant__filter-card h3, .consultant__conv-card h3 {
          margin: 0 0 var(--vf-space-3);
          font-size: var(--vf-text-sm); text-transform: uppercase;
          letter-spacing: var(--vf-tracking-widest); color: var(--vf-muted);
        }
        .consultant__filter-list { display: flex; flex-direction: column; gap: 4px; }
        .consultant__filter-item {
          display: flex; align-items: center; gap: var(--vf-space-3);
          padding: 10px 12px; border-radius: var(--vf-radius-md);
          background: transparent; border: 0; cursor: pointer;
          font-size: var(--vf-text-sm); font-weight: var(--vf-weight-semibold);
          color: var(--vf-ink); transition: background var(--vf-dur-fast);
          text-align: left;
        }
        .consultant__filter-item:hover { background: var(--vf-surface-sunken); }
        .consultant__filter-item.is-active {
          background: var(--vf-blue-50); color: var(--vf-blue-600);
        }
        .consultant__filter-dot {
          width: 8px; height: 8px; border-radius: 50%;
        }
        .consultant__filter-dot--all { background: var(--vf-ink); }
        .consultant__filter-dot--blue { background: var(--vf-blue-500); }
        .consultant__filter-dot--amber { background: var(--vf-amber-500); }
        .consultant__filter-dot--purple { background: #7c3aed; }
        .consultant__filter-count {
          margin-left: auto;
          padding: 2px 8px; border-radius: var(--vf-radius-full);
          background: var(--vf-line-soft); font-size: var(--vf-text-xs);
        }
        .consultant__filter-item.is-active .consultant__filter-count {
          background: var(--vf-blue-500); color: #fff;
        }
        .consultant__conv-rate {
          font-size: 36px; font-weight: var(--vf-weight-black);
          color: var(--vf-green-500); line-height: 1;
        }
        .consultant__conv-bar {
          margin-top: var(--vf-space-3);
          height: 8px; background: var(--vf-line-soft); border-radius: 4px; overflow: hidden;
        }
        .consultant__conv-fill {
          height: 100%; background: linear-gradient(90deg, var(--vf-green-500), var(--vf-blue-500));
          border-radius: 4px;
        }
        .consultant__conv-label {
          margin-top: 8px; font-size: var(--vf-text-xs); color: var(--vf-muted);
          text-align: center;
        }
        .consultant__main { display: flex; flex-direction: column; gap: var(--vf-space-4); }
        .consultant__search {
          display: flex; align-items: center; gap: 8px;
        }
        .consultant__search input {
          flex: 1; border: 0; outline: none; background: transparent;
          font-size: var(--vf-text-base); color: var(--vf-ink);
        }
        .consultant__search svg { width: 16px; height: 16px; color: var(--vf-muted); }
        .consultant__list { display: flex; flex-direction: column; gap: 8px; }
        .consultant__lead {
          display: flex; align-items: center; gap: var(--vf-space-3);
          padding: var(--vf-space-4);
          background: var(--vf-surface); border: 1px solid var(--vf-line);
          border-radius: var(--vf-radius-lg); cursor: pointer; text-align: left;
          transition: all var(--vf-dur-fast);
        }
        .consultant__lead:hover {
          border-color: var(--vf-blue-500);
          background: var(--vf-blue-50);
        }
        .consultant__lead.is-selected {
          border-color: var(--vf-blue-500);
          background: var(--vf-blue-50);
          box-shadow: 0 0 0 4px rgba(20, 108, 255, 0.08);
        }
        .consultant__lead-avatar {
          width: 44px; height: 44px; border-radius: 50%;
          background: linear-gradient(135deg, var(--vf-navy-700), var(--vf-navy-900));
          color: #fff; display: flex; align-items: center; justify-content: center;
          font-weight: var(--vf-weight-bold); font-size: var(--vf-text-md);
          flex-shrink: 0;
        }
        .consultant__lead-avatar--lg { width: 64px; height: 64px; font-size: var(--vf-text-xl); }
        .consultant__lead-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
        .consultant__lead-name { font-size: var(--vf-text-base); font-weight: var(--vf-weight-bold); color: var(--vf-ink); }
        .consultant__lead-phone { font-size: var(--vf-text-sm); color: var(--vf-muted); }
        .consultant__lead-meta {
          display: flex; gap: var(--vf-space-3); flex-wrap: wrap;
          font-size: var(--vf-text-xs); color: var(--vf-muted-soft); margin-top: 2px;
        }
        .consultant__lead-right {
          display: flex; flex-direction: column; gap: 4px; align-items: flex-end;
        }
        .consultant__lead-time { font-size: var(--vf-text-xs); color: var(--vf-muted-soft); }
        .consultant__detail { display: flex; flex-direction: column; gap: var(--vf-space-5); }
        .consultant__detail-head {
          display: flex; align-items: center; gap: var(--vf-space-4);
        }
        .consultant__detail-head a {
          font-size: var(--vf-text-sm); color: var(--vf-blue-600);
          font-weight: var(--vf-weight-semibold); text-decoration: none;
        }
        .consultant__detail-head a:hover { text-decoration: underline; }
        .consultant__detail-section { display: flex; flex-direction: column; gap: var(--vf-space-3); }
        .consultant__detail-section h5 {
          margin: 0; font-size: var(--vf-text-xs); font-weight: var(--vf-weight-bold);
          text-transform: uppercase; letter-spacing: var(--vf-tracking-widest); color: var(--vf-muted);
        }
        .consultant__detail-grid {
          display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
          gap: var(--vf-space-3);
        }
        .consultant__detail-grid > div {
          display: flex; flex-direction: column; gap: 2px;
          padding: var(--vf-space-3);
          background: var(--vf-surface-sunken); border-radius: var(--vf-radius-md);
        }
        .consultant__detail-label {
          font-size: var(--vf-text-xs); color: var(--vf-muted); text-transform: uppercase;
          letter-spacing: var(--vf-tracking-wide);
        }
        .consultant__detail-value { font-size: var(--vf-text-base); font-weight: var(--vf-weight-bold); color: var(--vf-ink); }
        .consultant__tags { display: flex; flex-wrap: wrap; gap: 6px; }
        .consultant__detail-notes {
          margin: 0; padding: var(--vf-space-3);
          background: var(--vf-surface-sunken); border-radius: var(--vf-radius-md);
          font-size: var(--vf-text-sm); color: var(--vf-ink); line-height: var(--vf-leading-relaxed);
          font-style: italic;
        }
        .consultant__status-actions { display: flex; gap: var(--vf-space-2); }
      `}</style>
    </div>
  );
};

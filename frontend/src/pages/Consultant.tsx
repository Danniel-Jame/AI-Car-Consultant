/**
 * Consultant Dashboard - Premium Workspace
 * Real-time lead management và customer interaction
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getLeads, type Lead, updateLeadStatus } from '../api/leadApi';
import './Consultant.css';

interface LeadStats {
  total: number;
  new: number;
  contacted: number;
  qualified: number;
  converted: number;
}

export const Consultant: React.FC = () => {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<LeadStats>({ total: 0, new: 0, contacted: 0, qualified: 0, converted: 0 });
  const [activeTab, setActiveTab] = useState<'all' | 'new' | 'contacted' | 'qualified'>('all');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  // Fetch leads
  useEffect(() => {
    const loadLeads = async () => {
      try {
        const data = await getLeads();
        setLeads(data);
        calculateStats(data);
      } catch (error) {
        console.error('Failed to load leads:', error);
      } finally {
        setLoading(false);
      }
    };

    loadLeads();
    // Refresh every 30 seconds
    const interval = setInterval(loadLeads, 30000);
    return () => clearInterval(interval);
  }, []);

  // Calculate stats
  const calculateStats = (data: Lead[]) => {
    setStats({
      total: data.length,
      new: data.filter(l => l.status === 'new').length,
      contacted: data.filter(l => l.status === 'contacted').length,
      qualified: data.filter(l => l.status === 'qualified').length,
      converted: data.filter(l => l.status === 'converted').length,
    });
  };

  // Filter leads by tab
  const getFilteredLeads = () => {
    switch (activeTab) {
      case 'new':
        return leads.filter(l => l.status === 'new');
      case 'contacted':
        return leads.filter(l => l.status === 'contacted');
      case 'qualified':
        return leads.filter(l => l.status === 'qualified');
      default:
        return leads;
    }
  };

  // Handle status update
  const handleStatusChange = async (leadId: string, newStatus: string) => {
    try {
      const updated = await updateLeadStatus(leadId, newStatus);
      setLeads(prev => prev.map(l => l.id === leadId ? updated : l));
      calculateStats(leads.map(l => l.id === leadId ? updated : l));
    } catch (error) {
      console.error('Failed to update status:', error);
    }
  };

  // Format date
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Get status badge
  const getStatusBadge = (status: string) => {
    const badges: Record<string, { label: string; class: string }> = {
      new: { label: 'Mới', class: 'new' },
      contacted: { label: 'Đã liên hệ', class: 'contacted' },
      qualified: { label: 'Tiềm năng', class: 'qualified' },
      converted: { label: 'Đã chốt', class: 'converted' },
    };
    return badges[status] || { label: status, class: '' };
  };

  if (loading) {
    return (
      <div className="consultant-page">
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Đang tải dữ liệu...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="consultant-page">
      {/* Header */}
      <header className="consultant-header">
        <div className="header-brand">
          <div className="brand-icon">✦</div>
          <div>
            <h1>VinFast Advisor</h1>
            <span>Dashboard Tư vấn viên</span>
          </div>
        </div>
        <div className="header-actions">
          <span className="time-display">{new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' })}</span>
          <Link to="/" className="btn outline">Về trang chủ</Link>
        </div>
      </header>

      <div className="consultant-content">
        {/* Sidebar */}
        <aside className="consultant-sidebar">
          <div className="sidebar-section">
            <h3>Tổng quan</h3>
            <div className="stat-card">
              <div className="stat-number">{stats.total}</div>
              <div className="stat-label">Tổng leads</div>
            </div>
          </div>

          <div className="sidebar-section">
            <h3>Theo trạng thái</h3>
            <button 
              className={`sidebar-item ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              <span className="item-dot all"></span>
              Tất cả
              <span className="item-count">{stats.total}</span>
            </button>
            <button 
              className={`sidebar-item ${activeTab === 'new' ? 'active' : ''}`}
              onClick={() => setActiveTab('new')}
            >
              <span className="item-dot new"></span>
              Mới
              <span className="item-count">{stats.new}</span>
            </button>
            <button 
              className={`sidebar-item ${activeTab === 'contacted' ? 'active' : ''}`}
              onClick={() => setActiveTab('contacted')}
            >
              <span className="item-dot contacted"></span>
              Đã liên hệ
              <span className="item-count">{stats.contacted}</span>
            </button>
            <button 
              className={`sidebar-item ${activeTab === 'qualified' ? 'active' : ''}`}
              onClick={() => setActiveTab('qualified')}
            >
              <span className="item-dot qualified"></span>
              Tiềm năng
              <span className="item-count">{stats.qualified}</span>
            </button>
          </div>

          <div className="sidebar-section">
            <h3>Chuyển đổi</h3>
            <div className="conversion-card">
              <div className="conversion-rate">
                {stats.total > 0 ? Math.round((stats.converted / stats.total) * 100) : 0}%
              </div>
              <div className="conversion-bar">
                <div 
                  className="conversion-fill"
                  style={{ width: `${stats.total > 0 ? (stats.converted / stats.total) * 100 : 0}%` }}
                ></div>
              </div>
              <div className="conversion-label">{stats.converted} / {stats.total} leads</div>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="consultant-main">
          <div className="main-header">
            <h2>Danh sách khách hàng</h2>
            <div className="search-box">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5"/>
                <path d="M11 11L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
              <input type="text" placeholder="Tìm kiếm khách hàng..." />
            </div>
          </div>

          {/* Lead List */}
          <div className="lead-list">
            {getFilteredLeads().length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📋</div>
                <p>Chưa có khách hàng nào</p>
              </div>
            ) : (
              getFilteredLeads().map(lead => {
                const badge = getStatusBadge(lead.status);
                return (
                  <div 
                    key={lead.id} 
                    className={`lead-card ${selectedLead?.id === lead.id ? 'selected' : ''}`}
                    onClick={() => setSelectedLead(lead)}
                  >
                    <div className="lead-avatar">
                      {lead.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="lead-info">
                      <div className="lead-name">{lead.name}</div>
                      <div className="lead-phone">{lead.phone}</div>
                      <div className="lead-meta">
                        {lead.budget_max_vnd && (
                          <span>💰 {(lead.budget_max_vnd / 1_000_000).toFixed(0)} triệu</span>
                        )}
                        {lead.passenger_count && (
                          <span>👥 {lead.passenger_count} chỗ</span>
                        )}
                        {lead.usage_modes && lead.usage_modes.length > 0 && (
                          <span>🚗 {lead.usage_modes.join(', ')}</span>
                        )}
                      </div>
                    </div>
                    <div className="lead-right">
                      <span className={`status-badge ${badge.class}`}>{badge.label}</span>
                      <span className="lead-time">{formatDate(lead.created_at)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </main>

        {/* Detail Panel */}
        {selectedLead && (
          <aside className="consultant-detail">
            <div className="detail-header">
              <h3>Chi tiết khách hàng</h3>
              <button className="close-detail" onClick={() => setSelectedLead(null)}>×</button>
            </div>

            <div className="detail-content">
              <div className="detail-section">
                <div className="detail-avatar">{selectedLead.name.charAt(0).toUpperCase()}</div>
                <h4>{selectedLead.name}</h4>
                <p>{selectedLead.phone}</p>
                {selectedLead.email && <p className="email">{selectedLead.email}</p>}
              </div>

              <div className="detail-section">
                <h5>Nhu cầu</h5>
                <div className="detail-grid">
                  {selectedLead.budget_max_vnd && (
                    <div className="detail-item">
                      <span className="label">Ngân sách</span>
                      <span className="value">{(selectedLead.budget_max_vnd / 1_000_000).toFixed(0)} triệu</span>
                    </div>
                  )}
                  {selectedLead.passenger_count && (
                    <div className="detail-item">
                      <span className="label">Số chỗ</span>
                      <span className="value">{selectedLead.passenger_count} người</span>
                    </div>
                  )}
                  {selectedLead.daily_distance_km && (
                    <div className="detail-item">
                      <span className="label">Quãng đường</span>
                      <span className="value">{selectedLead.daily_distance_km} km/ngày</span>
                    </div>
                  )}
                </div>
                {selectedLead.usage_modes && selectedLead.usage_modes.length > 0 && (
                  <div className="usage-tags">
                    {selectedLead.usage_modes.map(mode => (
                      <span key={mode} className="usage-tag">{mode}</span>
                    ))}
                  </div>
                )}
              </div>

              {selectedLead.shortlisted_vehicle_ids && selectedLead.shortlisted_vehicle_ids.length > 0 && (
                <div className="detail-section">
                  <h5>Xe quan tâm</h5>
                  <div className="vehicle-list">
                    {selectedLead.shortlisted_vehicle_ids.map(id => (
                      <span key={id} className="vehicle-tag">{id}</span>
                    ))}
                  </div>
                </div>
              )}

              {selectedLead.notes && (
                <div className="detail-section">
                  <h5>Ghi chú</h5>
                  <p className="notes">{selectedLead.notes}</p>
                </div>
              )}

              <div className="detail-section">
                <h5>Cập nhật trạng thái</h5>
                <div className="status-actions">
                  <button 
                    className={`status-btn ${selectedLead.status === 'contacted' ? 'active' : ''}`}
                    onClick={() => handleStatusChange(selectedLead.id, 'contacted')}
                  >
                    Đã liên hệ
                  </button>
                  <button 
                    className={`status-btn qualified ${selectedLead.status === 'qualified' ? 'active' : ''}`}
                    onClick={() => handleStatusChange(selectedLead.id, 'qualified')}
                  >
                    Tiềm năng
                  </button>
                  <button 
                    className={`status-btn converted ${selectedLead.status === 'converted' ? 'active' : ''}`}
                    onClick={() => handleStatusChange(selectedLead.id, 'converted')}
                  >
                    Đã chốt
                  </button>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

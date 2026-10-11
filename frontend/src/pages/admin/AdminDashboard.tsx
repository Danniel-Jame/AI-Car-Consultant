import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchAdminStats } from '../../api/adminApi';
import { Card } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import type { AdminStats } from '../../types/api';

export function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAdminStats()
      .then((data) => {
        if (active) {
          setStats(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || 'Không thể tải thống kê');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
        <Spinner label="Đang tải dữ liệu tổng quan quản trị..." />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: 24, color: '#b91c1c' }}>
        <h3>Lỗi kết nối</h3>
        <p>{error || 'Không có dữ liệu'}</p>
      </div>
    );
  }

  const KPI_CARDS = [
    { title: 'Dòng xe Catalog', value: stats.total_vehicles, icon: '🚗', link: '/admin/catalog', desc: 'Các mẫu xe thương mại' },
    { title: 'Phiên bản (Variants)', value: stats.total_variants, icon: '⚡', link: '/admin/catalog', desc: 'Bản Base, Plus, Eco' },
    { title: 'Tài nguyên Ảnh / Media', value: stats.total_assets, icon: '🖼️', link: '/admin/media', desc: 'Ngoại thất, nội thất & 360' },
    { title: 'Màu xe & Phối màu', value: stats.total_colors, icon: '🎨', link: '/admin/media', desc: 'Màu đơn sắc & nóc 2-tông' },
    { title: 'Tổng số Leads', value: stats.total_leads, icon: '📋', link: '/admin/leads', desc: 'Yêu cầu tư vấn từ khách' },
    { title: 'Lịch hẹn Lái thử', value: stats.total_test_drives, icon: '🛣️', link: '/admin/leads', desc: 'Yêu cầu trải nghiệm xe' },
  ];

  const STATUS_LABELS: Record<string, { label: string; color: string; bg: string }> = {
    new: { label: 'Mới gửi', color: '#2563eb', bg: '#eff6ff' },
    contacted: { label: 'Đã liên hệ', color: '#d97706', bg: '#fffbeb' },
    qualified: { label: 'Đủ điều kiện', color: '#7c3aed', bg: '#f5f3ff' },
    converted: { label: 'Đã hoàn tất / Cọc', color: '#16a34a', bg: '#f0fdf4' },
    lost: { label: 'Đã hủy', color: '#dc2626', bg: '#fef2f2' },
  };

  return (
    <div>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, margin: '0 0 6px 0', color: '#0f172a' }}>
          Tổng quan Quản trị VinFast
        </h1>
        <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>
          Kiểm soát toàn diện danh mục catalog xe, thông số kỹ thuật, hình ảnh truyền thông và leads tư vấn.
        </p>
      </div>

      {/* KPI Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 32 }}>
        {KPI_CARDS.map((kpi) => (
          <Link key={kpi.title} to={kpi.link} style={{ textDecoration: 'none' }}>
            <Card padding="md" style={{ height: '100%', transition: 'transform 0.15s ease', cursor: 'pointer' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{ fontSize: 24 }}>{kpi.icon}</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: '#2563eb', textTransform: 'uppercase' }}>Xem chi tiết →</span>
              </div>
              <div style={{ fontSize: 32, fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>{kpi.value}</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#334155', marginTop: 6 }}>{kpi.title}</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{kpi.desc}</div>
            </Card>
          </Link>
        ))}
      </div>

      {/* Leads Pipeline Breakdown */}
      <Card padding="lg" style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: '#0f172a' }}>
            Phân bổ trạng thái Lead Khách hàng
          </h2>
          <Link to="/admin/leads" style={{ fontSize: 13, color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}>
            Quản lý và Phân công Leads →
          </Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
          {Object.entries(STATUS_LABELS).map(([statusKey, meta]) => {
            const count = stats.leads_by_status[statusKey] || 0;
            return (
              <div
                key={statusKey}
                style={{
                  background: meta.bg,
                  borderRadius: 12,
                  padding: '14px 16px',
                  border: `1px solid ${meta.color}22`,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: meta.color }}>{meta.label}</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{count}</div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Quick Action Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        <Card padding="lg">
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px 0', color: '#0f172a' }}>
            🚗 Quản lý Catalog & Thông số kỹ thuật
          </h3>
          <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px 0', lineHeight: 1.5 }}>
            Cập nhật giá bán niêm yết, số chỗ ngồi, dung lượng pin, tầm hoạt động quãng đường và các thông số kỹ thuật chi tiết của từng phiên bản xe.
          </p>
          <Link
            to="/admin/catalog"
            style={{
              display: 'inline-block',
              background: '#0f172a',
              color: '#fff',
              padding: '8px 16px',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Mở Danh mục Catalog
          </Link>
        </Card>

        <Card padding="lg">
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px 0', color: '#0f172a' }}>
            🎨 Quản lý Màu sắc & Ảnh Media
          </h3>
          <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px 0', lineHeight: 1.5 }}>
            Quản lý bảng màu ngoại thất / nội thất, gắn mã màu cho từng ảnh, phân tách ảnh thật chính hãng và ảnh phác họa AI, cập nhật ảnh chính của xe.
          </p>
          <Link
            to="/admin/media"
            style={{
              display: 'inline-block',
              background: '#2563eb',
              color: '#fff',
              padding: '8px 16px',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Mở Thư viện Media & Màu sắc
          </Link>
        </Card>
      </div>
    </div>
  );
}

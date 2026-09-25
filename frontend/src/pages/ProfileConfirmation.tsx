/**
 * Profile Confirmation Page - Premium UI
 * Xác nhận và quản lý hồ sơ nhu cầu khách hàng
 */

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { HandoffModal } from '../components/HandoffModal';
import './ProfileConfirmation.css';

const USAGE_LABELS: Record<string, string> = {
  city: 'Đô thị',
  family: 'Gia đình',
  long_distance: 'Đường dài',
  mixed: 'Đa dụng',
  weekend_trip: 'Cuối tuần',
};

export const ProfileConfirmation: React.FC = () => {
  const { customerProfile, toggleAiDrawer, updateProfile } = useAppStore();
  const [isEditing, setIsEditing] = useState(false);
  const [editField, setEditField] = useState<string | null>(null);
  const [showHandoff, setShowHandoff] = useState(false);

  const formatCurrency = (val: number | null) => {
    if (!val) return null;
    return `Tối đa ${(val / 1_000_000).toLocaleString('vi-VN')} triệu`;
  };

  const fields = [
    {
      key: 'budgetMaxVND',
      label: 'Ngân sách',
      value: customerProfile.budgetMaxVND 
        ? formatCurrency(customerProfile.budgetMaxVND)
        : 'Chưa xác định',
      icon: '💰',
      status: customerProfile.budgetMaxVND ? 'Confirmed' : 'Missing',
      editable: true,
    },
    {
      key: 'passengerCount',
      label: 'Hành khách',
      value: customerProfile.passengerCount 
        ? `${customerProfile.passengerCount} người`
        : 'Chưa xác định',
      icon: '👥',
      status: customerProfile.passengerCount ? 'Confirmed' : 'Missing',
      editable: true,
    },
    {
      key: 'usageModes',
      label: 'Mục đích sử dụng',
      value: customerProfile.usageModes.length > 0 
        ? customerProfile.usageModes.map(u => USAGE_LABELS[u] || u).join(', ')
        : 'Chưa xác định',
      icon: '🚗',
      status: customerProfile.usageModes.length > 0 ? 'Confirmed' : 'Missing',
      editable: true,
    },
    {
      key: 'dailyDistanceKm',
      label: 'Quãng đường/ngày',
      value: customerProfile.dailyDistanceKm 
        ? `Khoảng ${customerProfile.dailyDistanceKm} km`
        : 'Chưa xác định',
      icon: '📏',
      status: customerProfile.dailyDistanceKm ? 'Confirmed' : 'Missing',
      editable: true,
    },
  ];

  const confirmedCount = fields.filter(f => f.status === 'Confirmed').length;
  const readiness = Math.round((confirmedCount / fields.length) * 100);

  const getReadinessMessage = () => {
    if (readiness === 100) {
      return "Hồ sơ của bạn đã đầy đủ! Chúng tôi có thể tìm xe chính xác nhất.";
    }
    if (readiness >= 50) {
      return "Hồ sơ đã tốt. Bạn có thể tiếp tục hoặc bổ sung thêm thông tin.";
    }
    return "Một số trường chưa xác định. AI sẽ hỏi thêm khi tư vấn.";
  };

  const getReadinessColor = () => {
    if (readiness === 100) return '#16864b';
    if (readiness >= 50) return '#f59e0b';
    return '#657184';
  };

  return (
    <div className="profile-page">
      {/* Header */}
      <header className="profile-header">
        <div className="breadcrumbs">
          <Link to="/">Trang chủ</Link> › <span>Tư vấn của tôi</span>
        </div>
        <h1>Xác nhận nhu cầu</h1>
        <p>Xem lại thông tin để chúng tôi tìm xe phù hợp nhất cho bạn</p>
      </header>

      <div className="profile-layout">
        {/* Main Content */}
        <div className="profile-main">
          {/* Profile Card */}
          <div className="profile-card">
            <div className="card-header">
              <h2>Hồ sơ của bạn</h2>
              <span 
                className="readiness-badge"
                style={{ color: getReadinessColor() }}
              >
                {readiness}% hoàn thiện
              </span>
            </div>

            <div className="readiness-bar">
              <div 
                className="readiness-fill"
                style={{ 
                  width: `${readiness}%`,
                  background: getReadinessColor(),
                }}
              ></div>
            </div>

            <div className="fields-list">
              {fields.map((field, idx) => (
                <div key={field.key} className="field-row">
                  <div className="field-icon">{field.icon}</div>
                  <div className="field-content">
                    <span className="field-label">{field.label}</span>
                    <span className="field-value">{field.value}</span>
                  </div>
                  <span className={`status-pill ${field.status.toLowerCase()}`}>
                    {field.status === 'Confirmed' ? '✓ Đã xác nhận' : 'Cần bổ sung'}
                  </span>
                  {field.editable && (
                    <button 
                      className="edit-btn"
                      onClick={() => setEditField(field.key)}
                    >
                      Sửa
                    </button>
                  )}
                </div>
              ))}
            </div>

            <p className="profile-note">
              💡 Thay đổi thông tin sẽ cập nhật kết quả gợi ý ngay lập tức.
            </p>
          </div>

          {/* Actions */}
          <div className="profile-actions">
            <button 
              className="btn primary btn-lg"
              onClick={() => setShowHandoff(true)}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M16 8V5a4 4 0 10-8 0v1M8 14v-1a4 4 0 118 0v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                <circle cx="12" cy="9" r="2" fill="currentColor"/>
              </svg>
              Kết nối với Tư vấn viên
            </button>
            <button 
              className="btn blue btn-lg"
              onClick={() => toggleAiDrawer(true)}
            >
              <span className="ai-icon">✦</span>
              Tiếp tục tư vấn với AI
            </button>
            <Link to="/catalog" className="btn outline btn-lg">
              Xem danh mục xe
            </Link>
          </div>
        </div>

        {/* Sidebar */}
        <aside className="profile-sidebar">
          {/* Readiness Card */}
          <div className="sidebar-card readiness-card">
            <h3>Sẵn sàng {readiness}%</h3>
            <p className="readiness-message">{getReadinessMessage()}</p>
            <div className="readiness-visual">
              <div className="readiness-circle">
                <span className="percentage">{readiness}</span>
                <span className="percent-sign">%</span>
              </div>
            </div>
          </div>

          {/* Tips Card */}
          <div className="sidebar-card tips-card">
            <h3>Mẹo để hồ sơ tốt hơn</h3>
            <ul className="tips-list">
              <li>
                <span className="tip-icon">💰</span>
                <span>Xác định ngân sách rõ ràng giúp lọc xe nhanh hơn</span>
              </li>
              <li>
                <span className="tip-icon">👨‍👩‍👧</span>
                <span>Đi cùng gia đình? Cho biết số người thường xuyên</span>
              </li>
              <li>
                <span className="tip-icon">🛣️</span>
                <span>Quãng đường di chuyển giúp tính toán chi phí</span>
              </li>
              <li>
                <span className="tip-icon">⚡</span>
                <span>Sạc tại nhà hay trạm sạc công cộng?</span>
              </li>
            </ul>
          </div>

          {/* Info Card */}
          <div className="sidebar-card info-card">
            <div className="info-item">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5"/>
              </svg>
              <span>Thông tin được bảo mật</span>
            </div>
            <div className="info-item">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M12 8V5M12 11v.01M10 3l-7 7 7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <span>Phản hồi trong 24 giờ</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Handoff Modal */}
      <HandoffModal 
        isOpen={showHandoff}
        onClose={() => setShowHandoff(false)}
        onSuccess={() => setShowHandoff(false)}
      />

      {/* Back Link */}
      <div className="back-link">
        <Link to="/" className="btn-link">← Về trang chủ</Link>
      </div>
    </div>
  );
};

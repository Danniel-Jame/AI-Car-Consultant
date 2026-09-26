/**
 * Profile Card Component
 * Hiển thị tóm tắt hồ sơ và quick actions
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import './ProfileCard.css';

interface ProfileCardProps {
  onRecommend?: () => void;
}

const USAGE_LABELS: Record<string, string> = {
  city: 'Đô thị',
  family: 'Gia đình',
  long_distance: 'Đường dài',
  mixed: 'Đa dụng',
  weekend_trip: 'Cuối tuần',
};

export const ProfileCard: React.FC<ProfileCardProps> = ({ onRecommend }) => {
  const { customerProfile, toggleAiDrawer } = useAppStore();
  
  const hasProfile = customerProfile.budgetMaxVND || 
                     customerProfile.passengerCount || 
                     customerProfile.usageModes.length > 0;

  if (!hasProfile) {
    return (
      <div className="profile-card empty">
        <div className="card-icon">
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="2"/>
            <path d="M16 10v6M16 22v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </div>
        <h3>Chưa có thông tin nhu cầu</h3>
        <p>Trả lời một vài câu hỏi để chúng tôi tìm xe phù hợp cho bạn</p>
        <button className="btn blue" onClick={() => toggleAiDrawer(true)}>
          <span className="ai-icon">✦</span>
          Bắt đầu tư vấn
        </button>
      </div>
    );
  }

  return (
    <div className="profile-card">
      <div className="card-header">
        <h3>Hồ sơ của bạn</h3>
        <Link to="/profile" className="btn-link">Chi tiết</Link>
      </div>

      <div className="profile-fields">
        {customerProfile.budgetMaxVND && (
          <div className="field-item">
            <span className="field-icon">💰</span>
            <div className="field-content">
              <span className="field-label">Ngân sách</span>
              <span className="field-value">
                Tối đa {(customerProfile.budgetMaxVND / 1_000_000).toLocaleString('vi-VN')} triệu
              </span>
            </div>
          </div>
        )}

        {customerProfile.passengerCount && (
          <div className="field-item">
            <span className="field-icon">👥</span>
            <div className="field-content">
              <span className="field-label">Số chỗ</span>
              <span className="field-value">{customerProfile.passengerCount} người</span>
            </div>
          </div>
        )}

        {customerProfile.usageModes.length > 0 && (
          <div className="field-item">
            <span className="field-icon">🚗</span>
            <div className="field-content">
              <span className="field-label">Mục đích</span>
              <span className="field-value">
                {customerProfile.usageModes.map(u => USAGE_LABELS[u] || u).join(', ')}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="card-actions">
        <button className="btn blue" onClick={onRecommend || (() => toggleAiDrawer(true))}>
          <span className="ai-icon">✦</span>
          AI gợi ý xe phù hợp
        </button>
        <Link to="/catalog" className="btn outline">
          Xem tất cả xe
        </Link>
      </div>
    </div>
  );
};

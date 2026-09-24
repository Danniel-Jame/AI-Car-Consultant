/**
 * ProfileCard Component
 * Displays and edits customer profile in a compact card format
 */

import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { formatPrice } from '../services/catalogApi';

export interface ProfileCardProps {
  /** Callback when user wants to edit profile */
  onEdit?: () => void;
  /** Callback when user wants to get recommendations */
  onRecommend?: () => void;
  /** Show compact version (for sidebar/drawer) */
  compact?: boolean;
}

const USAGE_LABELS: Record<string, string> = {
  family: 'Gia đình',
  urban: 'Đô thị',
  long_distance: 'Đường dài',
  mixed: 'Đa dụng',
  city: 'Đô thị',
  weekend_trip: 'Cuối tuần',
};

const PRIORITY_LABELS: Record<string, string> = {
  range: 'Tầm hoạt động',
  price: 'Giá cả',
  features: 'Tính năng',
  seats: 'Số chỗ',
  charging: 'Sạc pin',
};

export const ProfileCard: React.FC<ProfileCardProps> = ({
  onEdit,
  onRecommend,
  compact = false,
}) => {
  const { customerProfile, setStage } = useAppStore();
  const { budgetMaxVND, passengerCount, usageModes, dailyDistanceKm, priorities } = customerProfile;

  // Check if profile has minimum required info
  const hasMinimumInfo = budgetMaxVND !== null || passengerCount !== null;

  // Get display values
  const displayBudget = budgetMaxVND ? formatPrice(budgetMaxVND) : 'Chưa có';
  const displaySeats = passengerCount ? `${passengerCount} người` : 'Chưa có';
  const displayUsage = usageModes.length > 0
    ? usageModes.map(u => USAGE_LABELS[u] || u).join(', ')
    : 'Chưa có';
  const displayDistance = dailyDistanceKm
    ? `${dailyDistanceKm} km/ngày`
    : null;
  const displayPriorities = priorities.length > 0
    ? priorities.map(p => PRIORITY_LABELS[p] || p).join(', ')
    : null;

  if (compact) {
    return (
      <div className="profile-card compact">
        <div className="profile-card-header">
          <span className="profile-card-title">Hồ sơ nhu cầu</span>
          {onEdit && (
            <button className="btn-link" onClick={onEdit}>
              Sửa
            </button>
          )}
        </div>

        <div className="profile-card-content">
          <div className="profile-item">
            <span className="profile-label">Ngân sách:</span>
            <span className="profile-value">{displayBudget}</span>
          </div>

          <div className="profile-item">
            <span className="profile-label">Số người:</span>
            <span className="profile-value">{displaySeats}</span>
          </div>

          {usageModes.length > 0 && (
            <div className="profile-item">
              <span className="profile-label">Mục đích:</span>
              <span className="profile-value">{displayUsage}</span>
            </div>
          )}
        </div>

        {hasMinimumInfo && onRecommend && (
          <div className="profile-card-actions">
            <button className="btn primary full-width" onClick={onRecommend}>
              ✦ Gợi ý xe phù hợp
            </button>
          </div>
        )}
      </div>
    );
  }

  // Full version
  return (
    <div className="profile-card">
      <div className="profile-card-header">
        <h3 className="profile-card-title">Hồ sơ nhu cầu của bạn</h3>
        {onEdit && (
          <button className="btn outline sm" onClick={onEdit}>
            Chỉnh sửa
          </button>
        )}
      </div>

      <div className="profile-card-grid">
        <div className="profile-item">
          <span className="profile-icon">💰</span>
          <div>
            <span className="profile-label">Ngân sách</span>
            <span className="profile-value">{displayBudget}</span>
          </div>
        </div>

        <div className="profile-item">
          <span className="profile-icon">👥</span>
          <div>
            <span className="profile-label">Số người</span>
            <span className="profile-value">{displaySeats}</span>
          </div>
        </div>

        <div className="profile-item">
          <span className="profile-icon">🚗</span>
          <div>
            <span className="profile-label">Mục đích</span>
            <span className="profile-value">{displayUsage}</span>
          </div>
        </div>

        {displayDistance && (
          <div className="profile-item">
            <span className="profile-icon">📍</span>
            <div>
              <span className="profile-label">Quãng đường</span>
              <span className="profile-value">{displayDistance}</span>
            </div>
          </div>
        )}

        {displayPriorities && (
          <div className="profile-item full-width">
            <span className="profile-icon">⭐</span>
            <div>
              <span className="profile-label">Ưu tiên</span>
              <span className="profile-value">{displayPriorities}</span>
            </div>
          </div>
        )}
      </div>

      {!hasMinimumInfo && (
        <div className="profile-card-empty">
          <p>Bạn chưa cung cấp thông tin nhu cầu.</p>
          <p className="muted">Hãy trả lời một vài câu hỏi hoặc nhấn "Chỉnh sửa" để cập nhật.</p>
        </div>
      )}

      {hasMinimumInfo && onRecommend && (
        <div className="profile-card-actions">
          <button
            className="btn primary"
            onClick={() => {
              setStage('recommendation');
              onRecommend();
            }}
          >
            ✦ Gợi ý xe phù hợp
          </button>
        </div>
      )}
    </div>
  );
};

export default ProfileCard;

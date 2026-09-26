/**
 * Handoff Modal - Chuyển yêu cầu cho tư vấn viên
 * Premium modal với consent form và thông tin liên hệ
 */

import React, { useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { submitLead, type LeadData } from '../api/leadApi';
import './HandoffModal.css';

interface HandoffModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const HandoffModal: React.FC<HandoffModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { customerProfile, shortlistedVehicleIds } = useAppStore();
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    consent: false,
    preferredTime: 'anytime',
    notes: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name.trim() || !formData.phone.trim()) {
      setError('Vui lòng điền đầy đủ thông tin bắt buộc');
      return;
    }

    if (!formData.consent) {
      setError('Vui lòng đồng ý với điều khoản để tiếp tục');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const leadData: LeadData = {
        name: formData.name,
        phone: formData.phone,
        email: formData.email || undefined,
        consent_given: formData.consent,
        budget_max_vnd: customerProfile.budgetMaxVND || undefined,
        passenger_count: customerProfile.passengerCount || undefined,
        usage_modes: customerProfile.usageModes.length > 0 ? customerProfile.usageModes : undefined,
        daily_distance_km: customerProfile.dailyDistanceKm || undefined,
        shortlisted_vehicle_ids: shortlistedVehicleIds.length > 0 ? shortlistedVehicleIds : undefined,
        preferred_contact_time: formData.preferredTime,
        notes: formData.notes || undefined,
      };

      await submitLead(leadData);
      onSuccess();
    } catch (err) {
      setError('Đã có lỗi xảy ra. Vui lòng thử lại.');
      console.error('Lead submission error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <div className="handoff-backdrop" onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}>
      <div className="handoff-modal">
        {/* Header */}
        <header className="modal-header">
          <div className="header-content">
            <div className="header-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div>
              <h2>Kết nối với Tư vấn viên</h2>
              <p>Đội ngũ VinFast sẽ liên hệ trong 24 giờ</p>
            </div>
          </div>
          <button className="close-btn" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M15 5L5 15M5 5L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </button>
        </header>

        {/* Summary */}
        <div className="modal-summary">
          <h4>Nhu cầu của bạn</h4>
          <div className="summary-grid">
            {customerProfile.budgetMaxVND && (
              <div className="summary-item">
                <span className="summary-icon">💰</span>
                <span>Tối đa {(customerProfile.budgetMaxVND / 1_000_000).toFixed(0)} triệu</span>
              </div>
            )}
            {customerProfile.passengerCount && (
              <div className="summary-item">
                <span className="summary-icon">👥</span>
                <span>{customerProfile.passengerCount} chỗ</span>
              </div>
            )}
            {customerProfile.usageModes.length > 0 && (
              <div className="summary-item">
                <span className="summary-icon">🚗</span>
                <span>{customerProfile.usageModes.join(', ')}</span>
              </div>
            )}
            {shortlistedVehicleIds.length > 0 && (
              <div className="summary-item">
                <span className="summary-icon">⭐</span>
                <span>{shortlistedVehicleIds.length} xe quan tâm</span>
              </div>
            )}
          </div>
        </div>

        {/* Form */}
        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="form-row">
            <label htmlFor="name">Họ và tên <span className="required">*</span></label>
            <input
              id="name"
              type="text"
              placeholder="Nguyễn Văn A"
              value={formData.name}
              onChange={(e) => handleChange('name', e.target.value)}
              required
            />
          </div>

          <div className="form-row">
            <label htmlFor="phone">Số điện thoại <span className="required">*</span></label>
            <input
              id="phone"
              type="tel"
              placeholder="0912 345 678"
              value={formData.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              required
            />
          </div>

          <div className="form-row">
            <label htmlFor="email">Email (không bắt buộc)</label>
            <input
              id="email"
              type="email"
              placeholder="email@example.com"
              value={formData.email}
              onChange={(e) => handleChange('email', e.target.value)}
            />
          </div>

          <div className="form-row">
            <label htmlFor="preferredTime">Thời gian liên hệ</label>
            <select
              id="preferredTime"
              value={formData.preferredTime}
              onChange={(e) => handleChange('preferredTime', e.target.value)}
            >
              <option value="anytime">Bất kỳ lúc nào</option>
              <option value="morning">Buổi sáng (8h-12h)</option>
              <option value="afternoon">Buổi chiều (14h-18h)</option>
              <option value="evening">Buổi tối (18h-21h)</option>
            </select>
          </div>

          <div className="form-row">
            <label htmlFor="notes">Ghi chú thêm</label>
            <textarea
              id="notes"
              placeholder="Bạn có câu hỏi hoặc yêu cầu đặc biệt?"
              value={formData.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              rows={3}
            />
          </div>

          {/* Consent */}
          <div className="consent-section">
            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={formData.consent}
                onChange={(e) => handleChange('consent', e.target.checked)}
              />
              <span className="checkmark"></span>
              <span className="consent-text">
                Tôi đồng ý để VinFast liên hệ tư vấn và xử lý dữ liệu theo 
                <a href="#" onClick={(e) => e.preventDefault()}> Chính sách bảo mật</a>
              </span>
            </label>
          </div>

          {/* Error */}
          {error && (
            <div className="error-message">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5"/>
                <path d="M8 4.5V9M8 11V11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
              {error}
            </div>
          )}

          {/* Submit */}
          <div className="form-actions">
            <button type="button" className="btn outline" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="btn primary" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <span className="btn-spinner"></span>
                  Đang gửi...
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path d="M14 2L7 9M14 2L9 14L7 9M14 2L2 7L7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Gửi yêu cầu
                </>
              )}
            </button>
          </div>
        </form>

        {/* Trust badges */}
        <div className="trust-badges">
          <div className="badge">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 1L10.5 5.5L15.5 6L11.75 9.5L12.75 14.5L8 12L3.25 14.5L4.25 9.5L0.5 6L5.5 5.5L8 1Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span>Phản hồi trong 24h</span>
          </div>
          <div className="badge">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="2" y="4" width="12" height="9" rx="1" stroke="currentColor" strokeWidth="1.5"/>
              <path d="M5 4V3C5 2 6 1 8 1C10 1 11 2 11 3V4" stroke="currentColor" strokeWidth="1.5"/>
            </svg>
            <span>Thông tin được bảo mật</span>
          </div>
        </div>
      </div>
    </div>
  );
};

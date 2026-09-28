/**
 * HandoffModal — chuyển yêu cầu cho tư vấn viên
 * Refactored: uses Modal primitive + Input + Button.
 */

import { useState, type FormEvent } from 'react';
import React from 'react';
import { useAppStore } from '../store/useAppStore';
import { submitLead, type LeadData } from '../api/leadApi';
import { Modal } from './ui/Modal';
import { Input } from './ui/Input';
import { Button } from './ui/Button';
import { Pill } from './ui/Pill';

interface HandoffModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const USAGE_LABELS: Record<string, string> = {
  city: 'Đô thị',
  family: 'Gia đình',
  long_distance: 'Đường dài',
  mixed: 'Đa dụng',
  weekend_trip: 'Cuối tuần',
};

export const HandoffModal = ({ isOpen, onClose, onSuccess }: HandoffModalProps) => {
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

  const handleChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: FormEvent) => {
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

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title="Kết nối với Tư vấn viên"
      subtitle="Đội ngũ VinFast sẽ liên hệ trong 24 giờ"
      closeOnBackdrop={!isSubmitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button variant="primary" type="submit" form="handoff-form" loading={isSubmitting}>
            Gửi yêu cầu
          </Button>
        </>
      }
    >
      <form id="handoff-form" onSubmit={handleSubmit}>
        {/* Summary */}
        <div className="handoff-summary">
          <h4>Nhu cầu của bạn</h4>
          <div className="handoff-summary__chips">
            {customerProfile.budgetMaxVND && (
              <Pill variant="blue" icon={<span>💰</span>}>
                Tối đa {(customerProfile.budgetMaxVND / 1_000_000).toFixed(0)} triệu
              </Pill>
            )}
            {customerProfile.passengerCount && (
              <Pill variant="purple" icon={<span>👥</span>}>
                {customerProfile.passengerCount} chỗ
              </Pill>
            )}
            {customerProfile.usageModes.length > 0 && (
              <Pill variant="neutral" icon={<span>🚗</span>}>
                {customerProfile.usageModes.map((u) => USAGE_LABELS[u] ?? u).join(', ')}
              </Pill>
            )}
            {shortlistedVehicleIds.length > 0 && (
              <Pill variant="green" icon={<span>⭐</span>}>
                {shortlistedVehicleIds.length} xe quan tâm
              </Pill>
            )}
          </div>
        </div>

        <Input
          label="Họ và tên *"
          placeholder="Nguyễn Văn A"
          value={formData.name}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('name', e.target.value)}
          required
          fullWidth
        />
        <div style={{ height: 12 }} />
        <Input
          label="Số điện thoại *"
          type="tel"
          placeholder="0912 345 678"
          value={formData.phone}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('phone', e.target.value)}
          required
          fullWidth
        />
        <div style={{ height: 12 }} />
        <Input
          label="Email (không bắt buộc)"
          type="email"
          placeholder="email@example.com"
          value={formData.email}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleChange('email', e.target.value)}
          fullWidth
        />
        <div style={{ height: 12 }} />

        <label className="handoff-field">
          <span>Thời gian liên hệ</span>
          <select
            value={formData.preferredTime}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleChange('preferredTime', e.target.value)}
          >
            <option value="anytime">Bất kỳ lúc nào</option>
            <option value="morning">Buổi sáng (8h-12h)</option>
            <option value="afternoon">Buổi chiều (14h-18h)</option>
            <option value="evening">Buổi tối (18h-21h)</option>
          </select>
        </label>

        <div style={{ height: 12 }} />

        <label className="handoff-field">
          <span>Ghi chú thêm</span>
          <textarea
            placeholder="Bạn có câu hỏi hoặc yêu cầu đặc biệt?"
            value={formData.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
            rows={3}
          />
        </label>

        <label className="handoff-consent">
          <input
            type="checkbox"
            checked={formData.consent}
            onChange={(e) => handleChange('consent', e.target.checked)}
          />
          <span>
            Tôi đồng ý để VinFast liên hệ tư vấn và xử lý dữ liệu theo{' '}
            <a href="#" onClick={(e) => e.preventDefault()}>
              Chính sách bảo mật
            </a>
          </span>
        </label>

        {error && <div className="handoff-error">⚠ {error}</div>}

        <div className="handoff-trust">
          <span>🛡 Phản hồi trong 24h</span>
          <span>🔒 Thông tin được bảo mật</span>
        </div>
      </form>

      <style>{`
        .handoff-summary {
          margin-bottom: var(--vf-space-5);
          padding: var(--vf-space-4);
          background: linear-gradient(135deg, var(--vf-blue-50) 0%, var(--vf-surface) 100%);
          border-radius: var(--vf-radius-lg);
          border: 1px solid var(--vf-line);
        }
        .handoff-summary h4 {
          margin: 0 0 var(--vf-space-3);
          font-size: var(--vf-text-xs);
          font-weight: var(--vf-weight-bold);
          text-transform: uppercase;
          letter-spacing: var(--vf-tracking-widest);
          color: var(--vf-muted);
        }
        .handoff-summary__chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .handoff-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
          font-size: var(--vf-text-sm);
          font-weight: var(--vf-weight-semibold);
          color: var(--vf-ink-soft);
        }
        .handoff-field select,
        .handoff-field textarea {
          padding: 12px 14px;
          border: 1px solid var(--vf-line);
          border-radius: var(--vf-radius-md);
          font-size: var(--vf-text-base);
          font-family: inherit;
          background: var(--vf-surface);
          color: var(--vf-ink);
          resize: vertical;
          transition: border-color var(--vf-dur-fast), box-shadow var(--vf-dur-fast);
        }
        .handoff-field select:focus,
        .handoff-field textarea:focus {
          outline: none;
          border-color: var(--vf-blue-500);
          box-shadow: 0 0 0 4px rgba(20, 108, 255, 0.12);
        }
        .handoff-consent {
          margin-top: var(--vf-space-4);
          display: flex;
          align-items: flex-start;
          gap: 10px;
          font-size: var(--vf-text-sm);
          color: var(--vf-muted);
          line-height: var(--vf-leading-relaxed);
          cursor: pointer;
        }
        .handoff-consent input { margin-top: 4px; accent-color: var(--vf-blue-500); }
        .handoff-consent a { color: var(--vf-blue-600); font-weight: var(--vf-weight-semibold); }
        .handoff-error {
          margin-top: var(--vf-space-3);
          padding: 12px;
          background: var(--vf-red-50);
          color: var(--vf-red-500);
          border-radius: var(--vf-radius-md);
          font-size: var(--vf-text-sm);
          font-weight: var(--vf-weight-semibold);
        }
        .handoff-trust {
          margin-top: var(--vf-space-5);
          padding-top: var(--vf-space-4);
          border-top: 1px solid var(--vf-line-soft);
          display: flex;
          justify-content: space-between;
          font-size: var(--vf-text-xs);
          color: var(--vf-muted);
          font-weight: var(--vf-weight-semibold);
        }
      `}</style>
    </Modal>
  );
};

/**
 * ProfileConfirmation — Premium profile confirmation
 * Refactored: uses PageHead, Card, Button, Pill, EmptyState, Modal.
 * Zero business-logic changes.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import { HandoffModal } from '../components/HandoffModal';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Pill } from '../components/ui/Pill';
import { Card } from '../components/ui/Card';
import { fadeUp, staggerParent } from '../lib/motion';

const USAGE_LABELS: Record<string, string> = {
  city: 'Đô thị',
  family: 'Gia đình',
  long_distance: 'Đường dài',
  mixed: 'Đa dụng',
  weekend_trip: 'Cuối tuần',
};

const FIELDS_META: Array<{
  key: keyof ReturnType<typeof useAppStore.getState>['customerProfile'];
  label: string;
  icon: string;
  getValue: (cp: any) => string;
  isSet: (cp: any) => boolean;
}> = [
  {
    key: 'budgetMaxVND',
    label: 'Ngân sách',
    icon: '💰',
    getValue: (cp) => (cp.budgetMaxVND ? `Tối đa ${(cp.budgetMaxVND / 1_000_000).toLocaleString('vi-VN')} triệu` : 'Chưa xác định'),
    isSet: (cp) => !!cp.budgetMaxVND,
  },
  {
    key: 'passengerCount',
    label: 'Hành khách',
    icon: '👥',
    getValue: (cp) => (cp.passengerCount ? `${cp.passengerCount} người` : 'Chưa xác định'),
    isSet: (cp) => !!cp.passengerCount,
  },
  {
    key: 'usageModes',
    label: 'Mục đích sử dụng',
    icon: '🚗',
    getValue: (cp) =>
      cp.usageModes.length > 0
        ? cp.usageModes.map((u: string) => USAGE_LABELS[u] || u).join(', ')
        : 'Chưa xác định',
    isSet: (cp: any) => cp.usageModes.length > 0,
  },
  {
    key: 'dailyDistanceKm',
    label: 'Quãng đường/ngày',
    icon: '📏',
    getValue: (cp) => (cp.dailyDistanceKm ? `Khoảng ${cp.dailyDistanceKm} km` : 'Chưa xác định'),
    isSet: (cp: any) => !!cp.dailyDistanceKm,
  },
];

export const ProfileConfirmation = () => {
  const { customerProfile, toggleAiDrawer } = useAppStore();
  const [showHandoff, setShowHandoff] = useState(false);

  const fields = FIELDS_META.map((m) => ({
    ...m,
    value: m.getValue(customerProfile),
    isSet: m.isSet(customerProfile),
  }));

  const confirmed = fields.filter((f) => f.isSet).length;
  const readiness = Math.round((confirmed / fields.length) * 100);

  const getReadinessColor = () => {
    if (readiness === 100) return 'var(--vf-green-500)';
    if (readiness >= 50) return 'var(--vf-amber-500)';
    return 'var(--vf-muted)';
  };

  const getReadinessMessage = () => {
    if (readiness === 100)
      return 'Hồ sơ của bạn đã đầy đủ! Chúng tôi có thể tìm xe chính xác nhất.';
    if (readiness >= 50)
      return 'Hồ sơ đã tốt. Bạn có thể tiếp tục hoặc bổ sung thêm thông tin.';
    return 'Một số trường chưa xác định. AI sẽ hỏi thêm khi tư vấn.';
  };

  return (
    <div className="profile-page">
      {/* Breadcrumbs */}
      <nav className="profile-page__crumbs">
        <Link to="/">Trang chủ</Link>
        <span>/</span>
        <span className="profile-page__crumbs-current">Tư vấn của tôi</span>
      </nav>

      <PageHead
        eyebrow={`Sẵn sàng ${readiness}%`}
        title="Xác nhận nhu cầu"
        subtitle="Xem lại thông tin để chúng tôi tìm xe phù hợp nhất cho bạn"
      />

      <div className="profile-page__layout">
        <motion.div
          className="profile-page__main"
          variants={staggerParent(0.08, 0.05)}
          initial="hidden"
          animate="show"
        >
          {/* Profile card */}
          <motion.div variants={fadeUp}>
            <Card variant="elevated" padding="lg" className="profile-page__card">
              <div className="profile-page__card-head">
                <h2>Hồ sơ của bạn</h2>
                <span className="profile-page__readiness" style={{ color: getReadinessColor() }}>
                  {readiness}% hoàn thiện
                </span>
              </div>

              <div className="profile-page__readiness-bar">
                <motion.div
                  className="profile-page__readiness-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${readiness}%` }}
                  transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
                  style={{ background: getReadinessColor() }}
                />
              </div>

              <div className="profile-page__fields">
                {fields.map((field) => (
                  <div
                    key={field.key}
                    className={`profile-page__field ${field.isSet ? 'is-set' : ''}`}
                  >
                    <span className="profile-page__field-icon">{field.icon}</span>
                    <div className="profile-page__field-body">
                      <span className="profile-page__field-label">{field.label}</span>
                      <span className="profile-page__field-value">{field.value}</span>
                    </div>
                    <Pill variant={field.isSet ? 'green' : 'amber'} size="sm">
                      {field.isSet ? '✓ Đã xác nhận' : 'Cần bổ sung'}
                    </Pill>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleAiDrawer(true)}
                    >
                      Sửa
                    </Button>
                  </div>
                ))}
              </div>

              <p className="profile-page__note">
                💡 Thay đổi thông tin sẽ cập nhật kết quả gợi ý ngay lập tức.
              </p>
            </Card>
          </motion.div>

          {/* Actions */}
          <motion.div className="profile-page__actions" variants={fadeUp}>
            <Button
              variant="primary"
              size="lg"
              onClick={() => setShowHandoff(true)}
              leadingIcon={<span>📞</span>}
            >
              Kết nối với Tư vấn viên
            </Button>
            <Button
              variant="ai"
              size="lg"
              onClick={() => toggleAiDrawer(true)}
              leadingIcon={<span>✦</span>}
            >
              Tiếp tục tư vấn với AI
            </Button>
            <Link to="/catalog" style={{ width: '100%' }}>
              <Button variant="secondary" size="lg" fullWidth>
                Xem danh mục xe
              </Button>
            </Link>
          </motion.div>
        </motion.div>

        {/* Sidebar */}
        <aside className="profile-page__sidebar">
          <Card variant="elevated" padding="lg" className="profile-page__ready-card">
            <h3>Sẵn sàng {readiness}%</h3>
            <p>{getReadinessMessage()}</p>
            <div className="profile-page__ready-ring">
              <svg viewBox="0 0 120 120" width="120" height="120">
                <circle cx="60" cy="60" r="52" stroke="var(--vf-line)" strokeWidth="8" fill="none" />
                <motion.circle
                  cx="60"
                  cy="60"
                  r="52"
                  stroke={getReadinessColor()}
                  strokeWidth="8"
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 52}
                  initial={{ strokeDashoffset: 2 * Math.PI * 52 }}
                  animate={{ strokeDashoffset: 2 * Math.PI * 52 * (1 - readiness / 100) }}
                  transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                  transform="rotate(-90 60 60)"
                />
                <text
                  x="60"
                  y="68"
                  textAnchor="middle"
                  fontSize="32"
                  fontWeight="800"
                  fill="var(--vf-ink)"
                >
                  {readiness}
                </text>
              </svg>
              <span>%</span>
            </div>
          </Card>

          <Card variant="outlined" padding="lg" className="profile-page__tips">
            <h3>Mẹo để hồ sơ tốt hơn</h3>
            <ul>
              <li><span>💰</span> Xác định ngân sách rõ ràng giúp lọc xe nhanh hơn</li>
              <li><span>👨‍👩‍👧</span> Đi cùng gia đình? Cho biết số người thường xuyên</li>
              <li><span>🛣️</span> Quãng đường di chuyển giúp tính toán chi phí</li>
              <li><span>⚡</span> Sạc tại nhà hay trạm sạc công cộng?</li>
            </ul>
          </Card>

          <Card variant="outlined" padding="md" className="profile-page__trust">
            <div><span>🔒</span> Thông tin được bảo mật</div>
            <div><span>🕐</span> Phản hồi trong 24 giờ</div>
          </Card>
        </aside>
      </div>

      <HandoffModal
        isOpen={showHandoff}
        onClose={() => setShowHandoff(false)}
        onSuccess={() => setShowHandoff(false)}
      />

      <div className="profile-page__back">
        <Link to="/">← Về trang chủ</Link>
      </div>

      <style>{`
        .profile-page { display: flex; flex-direction: column; gap: var(--vf-space-6); }
        .profile-page__crumbs {
          display: flex; gap: 8px; align-items: center;
          font-size: var(--vf-text-sm); color: var(--vf-muted);
        }
        .profile-page__crumbs a {
          color: var(--vf-blue-600); font-weight: var(--vf-weight-semibold);
        }
        .profile-page__crumbs a:hover { text-decoration: underline; }
        .profile-page__crumbs-current {
          color: var(--vf-ink); font-weight: var(--vf-weight-semibold);
        }
        .profile-page__layout {
          display: grid;
          grid-template-columns: 1fr 360px;
          gap: var(--vf-space-6);
          align-items: flex-start;
        }
        @media (max-width: 1024px) {
          .profile-page__layout { grid-template-columns: 1fr; }
        }
        .profile-page__main { display: flex; flex-direction: column; gap: var(--vf-space-5); }
        .profile-page__card { display: flex; flex-direction: column; gap: var(--vf-space-5); }
        .profile-page__card-head {
          display: flex; align-items: center; justify-content: space-between; gap: var(--vf-space-3);
        }
        .profile-page__card-head h2 {
          margin: 0; font-size: var(--vf-text-lg); font-weight: var(--vf-weight-bold);
        }
        .profile-page__readiness {
          font-size: var(--vf-text-sm); font-weight: var(--vf-weight-bold);
        }
        .profile-page__readiness-bar {
          height: 8px; background: var(--vf-line-soft); border-radius: 4px; overflow: hidden;
        }
        .profile-page__readiness-fill {
          height: 100%; border-radius: 4px;
        }
        .profile-page__fields {
          display: flex; flex-direction: column; gap: 10px;
        }
        .profile-page__field {
          display: flex; align-items: center; gap: var(--vf-space-3);
          padding: var(--vf-space-3) var(--vf-space-4);
          background: var(--vf-surface);
          border: 1px solid var(--vf-line);
          border-radius: var(--vf-radius-md);
          transition: border-color var(--vf-dur-fast), background var(--vf-dur-fast);
        }
        .profile-page__field.is-set {
          background: linear-gradient(180deg, var(--vf-surface) 0%, var(--vf-green-50) 100%);
          border-color: rgba(22, 134, 75, 0.2);
        }
        .profile-page__field-icon { font-size: 22px; flex-shrink: 0; }
        .profile-page__field-body {
          flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0;
        }
        .profile-page__field-label {
          font-size: var(--vf-text-xs); color: var(--vf-muted);
          text-transform: uppercase; letter-spacing: var(--vf-tracking-wide);
          font-weight: var(--vf-weight-semibold);
        }
        .profile-page__field-value {
          font-size: var(--vf-text-base); color: var(--vf-ink);
          font-weight: var(--vf-weight-semibold);
        }
        .profile-page__note {
          margin: 0; font-size: var(--vf-text-sm); color: var(--vf-muted);
          font-style: italic;
        }
        .profile-page__actions {
          display: grid; grid-template-columns: 1fr 1fr 1fr; gap: var(--vf-space-3);
        }
        @media (max-width: 720px) {
          .profile-page__actions { grid-template-columns: 1fr; }
        }
        .profile-page__sidebar {
          display: flex; flex-direction: column; gap: var(--vf-space-4);
        }
        .profile-page__ready-card { text-align: center; }
        .profile-page__ready-card h3 {
          margin: 0 0 var(--vf-space-2);
          font-size: var(--vf-text-lg); font-weight: var(--vf-weight-bold);
        }
        .profile-page__ready-card p {
          margin: 0; color: var(--vf-muted); font-size: var(--vf-text-sm);
          line-height: var(--vf-leading-relaxed);
        }
        .profile-page__ready-ring {
          position: relative; display: inline-flex; align-items: flex-start;
          margin-top: var(--vf-space-4);
        }
        .profile-page__ready-ring span {
          font-size: var(--vf-text-lg); color: var(--vf-muted); margin-top: 22px;
        }
        .profile-page__tips h3 {
          margin: 0 0 var(--vf-space-3);
          font-size: var(--vf-text-md); font-weight: var(--vf-weight-bold);
        }
        .profile-page__tips ul {
          display: flex; flex-direction: column; gap: var(--vf-space-3);
        }
        .profile-page__tips li {
          display: flex; gap: var(--vf-space-3); align-items: flex-start;
          font-size: var(--vf-text-sm); color: var(--vf-muted); line-height: var(--vf-leading-relaxed);
        }
        .profile-page__tips li span {
          font-size: 18px; flex-shrink: 0;
        }
        .profile-page__trust {
          display: flex; flex-direction: column; gap: var(--vf-space-2);
        }
        .profile-page__trust div {
          display: flex; gap: 8px; align-items: center;
          font-size: var(--vf-text-sm); color: var(--vf-muted);
        }
        .profile-page__trust span { font-size: 16px; }
        .profile-page__back { text-align: center; padding-top: var(--vf-space-4); }
        .profile-page__back a {
          color: var(--vf-blue-600); font-weight: var(--vf-weight-semibold);
          font-size: var(--vf-text-sm);
        }
        .profile-page__back a:hover { text-decoration: underline; }
      `}</style>
    </div>
  );
};

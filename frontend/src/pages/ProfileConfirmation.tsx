/**
 * Customer needs profile — backend GET/PATCH /profile is the source of truth.
 * Refresh-safe: PostgreSQL persists everything.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAsyncRetry } from 'react-use';
import { getProfile, updateProfile } from '../api/profileApi';
import { useAppStore } from '../store/useAppStore';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Pill } from '../components/ui/Pill';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { LeadHandoffModal } from '../components/lead/LeadHandoffModal';
import { chargingLabel, usageLabel } from '../lib/format';
import { fadeUp, staggerParent } from '../lib/motion';
import type { ChargingAvailability, CustomerProfile, UsageType } from '../types/api';

const USAGE_OPTIONS: Array<{ value: UsageType; label: string }> = [
  { value: 'family', label: 'Gia đình' },
  { value: 'city', label: 'Đô thị' },
  { value: 'urban', label: 'Nội đô' },
  { value: 'long_distance', label: 'Đường dài' },
  { value: 'mixed', label: 'Đa dụng' },
  { value: 'weekend_trip', label: 'Cuối tuần' },
];

const CHARGING_OPTIONS: Array<{ value: ChargingAvailability; label: string }> = [
  { value: 'home', label: 'Sạc tại nhà' },
  { value: 'workplace', label: 'Sạc tại nơi làm việc' },
  { value: 'public_only', label: 'Chỉ trạm công cộng' },
  { value: 'home_and_workplace', label: 'Nhà + nơi làm việc' },
];

function completeness(p: CustomerProfile): { done: number; total: number } {
  const slots = [
    p.budget_max_vnd != null,
    p.seat_count != null,
    p.usage != null || (p.usage_modes?.length ?? 0) > 0,
    p.daily_distance_km != null,
    p.charging_availability != null,
  ];
  return { done: slots.filter(Boolean).length, total: slots.length };
}

export const ProfileConfirmation = () => {
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const [showHandoff, setShowHandoff] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState({
    budget: '',
    seats: '',
    usage: '' as '' | UsageType,
    daily: '',
    charging: '' as '' | ChargingAvailability,
  });

  const state = useAsyncRetry(() => getProfile(), []);
  const profile = state.value ?? null;

  async function onSave() {
    setSaving(true);
    setSaveError(null);
    const changes: CustomerProfile = {};
    if (form.budget) changes.budget_max_vnd = Math.round(Number(form.budget) * 1_000_000);
    if (form.seats) changes.seat_count = Number(form.seats);
    if (form.usage) changes.usage = form.usage;
    if (form.daily) changes.daily_distance_km = Number(form.daily);
    if (form.charging) changes.charging_availability = form.charging;
    try {
      await updateProfile(changes);
      setEditing(false);
      state.retry();
    } catch (err) {
      setSaveError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (state.loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spinner size={40} label="Đang tải hồ sơ…" />
      </div>
    );
  }
  if (state.error || !profile) {
    return (
      <EmptyState
        icon="👤"
        title="Không tải được hồ sơ"
        description={state.error ? apiErrorMessage(state.error) : undefined}
        action={<Button variant="primary" onClick={() => state.retry()}>Thử lại</Button>}
      />
    );
  }

  const { done, total } = completeness(profile);
  const readiness = Math.round((done / total) * 100);
  const color = readiness === 100 ? 'var(--vf-green-500)' : readiness >= 50 ? 'var(--vf-amber-500)' : 'var(--vf-muted)';

  const rows = [
    {
      label: 'Ngân sách',
      icon: '💰',
      value: profile.budget_max_vnd ? `Tối đa ${(profile.budget_max_vnd / 1_000_000).toLocaleString('vi-VN')} triệu` : 'Chưa xác định',
      set: profile.budget_max_vnd != null,
    },
    {
      label: 'Số chỗ',
      icon: '👥',
      value: profile.seat_count ? `${profile.seat_count} chỗ` : 'Chưa xác định',
      set: profile.seat_count != null,
    },
    {
      label: 'Mục đích sử dụng',
      icon: '🚗',
      value: profile.usage ? usageLabel(profile.usage) : (profile.usage_modes?.map(usageLabel).join(', ') || 'Chưa xác định'),
      set: profile.usage != null || (profile.usage_modes?.length ?? 0) > 0,
    },
    {
      label: 'Quãng đường/ngày',
      icon: '📏',
      value: profile.daily_distance_km ? `Khoảng ${profile.daily_distance_km} km` : 'Chưa xác định',
      set: profile.daily_distance_km != null,
    },
    {
      label: 'Sạc điện',
      icon: '⚡',
      value: chargingLabel(profile.charging_availability),
      set: profile.charging_availability != null,
    },
  ];

  return (
    <div className="profile-page">
      <nav className="profile-page__crumbs">
        <Link to="/">Trang chủ</Link>
        <span>/</span>
        <span className="profile-page__crumbs-current">Hồ sơ nhu cầu</span>
      </nav>

      <PageHead
        eyebrow={`Sẵn sàng ${readiness}% · lưu trên hệ thống`}
        title="Hồ sơ nhu cầu"
        subtitle="Thông tin được lưu bền vững — tải lại trang vẫn còn"
        actions={<Button variant="secondary" onClick={() => setEditing((v) => !v)}>{editing ? 'Đóng' : 'Chỉnh sửa'}</Button>}
      />

      <div className="profile-page__layout">
        <motion.div className="profile-page__main" variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show">
          <motion.div variants={fadeUp}>
            <Card variant="elevated" padding="lg" className="profile-page__card">
              <div className="profile-page__card-head">
                <h2>Hồ sơ của bạn</h2>
                <span className="profile-page__readiness" style={{ color }}>{readiness}% hoàn thiện</span>
              </div>
              <div className="profile-page__readiness-bar">
                <motion.div
                  className="profile-page__readiness-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${readiness}%` }}
                  transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
                  style={{ background: color }}
                />
              </div>

              {editing ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <Input
                    label="Ngân sách tối đa (triệu)"
                    type="number"
                    min={0}
                    placeholder={profile.budget_max_vnd ? String(profile.budget_max_vnd / 1_000_000) : 'VD: 900'}
                    value={form.budget}
                    onChange={(e) => setForm({ ...form, budget: e.target.value })}
                  />
                  <Input
                    label="Số chỗ ngồi"
                    type="number"
                    min={2}
                    max={9}
                    placeholder={profile.seat_count ? String(profile.seat_count) : 'VD: 5'}
                    value={form.seats}
                    onChange={(e) => setForm({ ...form, seats: e.target.value })}
                  />
                  <label className="profile-page__filter">
                    <span>Mục đích sử dụng</span>
                    <select value={form.usage} onChange={(e) => setForm({ ...form, usage: e.target.value as UsageType | '' })}>
                      <option value="">— Giữ nguyên —</option>
                      {USAGE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <Input
                    label="Quãng đường mỗi ngày (km)"
                    type="number"
                    min={1}
                    max={500}
                    placeholder={profile.daily_distance_km ? String(profile.daily_distance_km) : 'VD: 40'}
                    value={form.daily}
                    onChange={(e) => setForm({ ...form, daily: e.target.value })}
                  />
                  <label className="profile-page__filter">
                    <span>Khả năng sạc</span>
                    <select value={form.charging} onChange={(e) => setForm({ ...form, charging: e.target.value as ChargingAvailability | '' })}>
                      <option value="">— Giữ nguyên —</option>
                      {CHARGING_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  {saveError && <p role="alert" style={{ color: '#b42318', margin: 0 }}>{saveError}</p>}
                  <Button variant="primary" onClick={onSave} disabled={saving}>
                    {saving ? 'Đang lưu…' : 'Lưu hồ sơ'}
                  </Button>
                </div>
              ) : (
                <div className="profile-page__fields">
                  {rows.map((field) => (
                    <div key={field.label} className={`profile-page__field ${field.set ? 'is-set' : ''}`}>
                      <span className="profile-page__field-icon">{field.icon}</span>
                      <div className="profile-page__field-body">
                        <span className="profile-page__field-label">{field.label}</span>
                        <span className="profile-page__field-value">{field.value}</span>
                      </div>
                      <Pill variant={field.set ? 'green' : 'amber'} size="sm">
                        {field.set ? '✓ Đã xác nhận' : 'Cần bổ sung'}
                      </Pill>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </motion.div>

          <motion.div className="profile-page__actions" variants={fadeUp}>
            <Button variant="primary" size="lg" onClick={() => setShowHandoff(true)} leadingIcon={<span>📞</span>}>
              Kết nối với Tư vấn viên
            </Button>
            <Button variant="ai" size="lg" onClick={() => toggleAiDrawer(true)} leadingIcon={<span>✦</span>}>
              Tiếp tục tư vấn với AI
            </Button>
            <Link to="/recommendations" style={{ width: '100%' }}>
              <Button variant="secondary" size="lg" fullWidth>
                Xem gợi ý xe
              </Button>
            </Link>
          </motion.div>
        </motion.div>

        <aside className="profile-page__sidebar">
          <Card variant="outlined" padding="lg" className="profile-page__tips">
            <h3>Mẹo để hồ sơ tốt hơn</h3>
            <ul>
              <li><span>💰</span> Xác định ngân sách rõ ràng giúp lọc xe nhanh hơn</li>
              <li><span>👨‍👩‍👧</span> Đi cùng gia đình? Cho biết số chỗ cần thiết</li>
              <li><span>🛣️</span> Quãng đường di chuyển giúp tính toán chi phí</li>
              <li><span>⚡</span> Sạc tại nhà hay trạm sạc công cộng?</li>
            </ul>
          </Card>
        </aside>
      </div>

      <LeadHandoffModal open={showHandoff} onClose={() => setShowHandoff(false)} />

      <style>{`
        .profile-page { display: flex; flex-direction: column; gap: 24px; }
        .profile-page__crumbs { display: flex; gap: 8px; align-items: center; font-size: 14px; color: var(--vf-muted); }
        .profile-page__crumbs a { color: var(--vf-blue-600); font-weight: 600; }
        .profile-page__crumbs-current { color: var(--vf-ink); font-weight: 600; }
        .profile-page__layout { display: grid; grid-template-columns: 1fr 360px; gap: 24px; align-items: flex-start; }
        @media (max-width: 1024px) { .profile-page__layout { grid-template-columns: 1fr; } }
        .profile-page__main { display: flex; flex-direction: column; gap: 20px; }
        .profile-page__card { display: flex; flex-direction: column; gap: 20px; }
        .profile-page__card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .profile-page__card-head h2 { margin: 0; }
        .profile-page__readiness { font-weight: 700; }
        .profile-page__readiness-bar { height: 8px; background: var(--vf-line-soft); border-radius: 4px; overflow: hidden; }
        .profile-page__readiness-fill { height: 100%; border-radius: 4px; }
        .profile-page__fields { display: flex; flex-direction: column; gap: 10px; }
        .profile-page__field { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border: 1px solid var(--vf-line); border-radius: 10px; }
        .profile-page__field.is-set { border-color: rgba(22, 134, 75, 0.25); }
        .profile-page__field-icon { font-size: 22px; }
        .profile-page__field-body { flex: 1; display: flex; flex-direction: column; min-width: 0; }
        .profile-page__field-label { font-size: 12px; color: var(--vf-muted); text-transform: uppercase; font-weight: 600; }
        .profile-page__field-value { font-weight: 600; }
        .profile-page__filter { display: flex; flex-direction: column; gap: 6px; font-weight: 600; }
        .profile-page__filter select { padding: 12px 14px; border: 1px solid var(--vf-line); border-radius: 8px; background: var(--vf-surface); }
        .profile-page__actions { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }
        @media (max-width: 720px) { .profile-page__actions { grid-template-columns: 1fr; } }
        .profile-page__sidebar { display: flex; flex-direction: column; gap: 16px; }
        .profile-page__tips ul { display: flex; flex-direction: column; gap: 12px; }
        .profile-page__tips li { display: flex; gap: 12px; font-size: 14px; color: var(--vf-muted); }
      `}</style>
    </div>
  );
};

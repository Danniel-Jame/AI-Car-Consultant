/**
 * Customer needs profile — backend GET/PATCH /profile is the source of truth.
 * Refresh-safe: PostgreSQL persists everything.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAsyncRetry } from 'react-use';
import { getProfile, updateProfile } from '../api/profileApi';
import { useAppStore } from '../store/useAppStore';
import { toAppProfilePatch } from '../components/ai/useCopilot';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Pill } from '../components/ui/Pill';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { chargingLabelT, usageLabelT } from '../lib/format';
import { fadeUp, staggerParent } from '../lib/motion';
import type { ChargingAvailability, CustomerProfile, UsageType } from '../types/api';

const USAGE_VALUES: UsageType[] = ['family', 'city', 'urban', 'long_distance', 'mixed', 'weekend_trip'];
const CHARGING_VALUES: ChargingAvailability[] = ['home', 'workplace', 'public_only', 'home_and_workplace'];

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
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const navigate = useNavigate();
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

  useEffect(() => {
    if (profile) {
      useAppStore.getState().updateProfile(toAppProfilePatch(profile as unknown as Record<string, unknown>));
    }
  }, [profile]);

  function toggleEditing() {
    if (!editing && profile) {
      setForm({
        budget: profile.budget_max_vnd ? String(profile.budget_max_vnd / 1_000_000) : '',
        seats: profile.seat_count ? String(profile.seat_count) : '',
        usage: (profile.usage || (profile.usage_modes?.[0] as UsageType) || '') as UsageType | '',
        daily: profile.daily_distance_km ? String(profile.daily_distance_km) : '',
        charging: (profile.charging_availability || '') as ChargingAvailability | '',
      });
    }
    setEditing((v) => !v);
  }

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
      useAppStore.getState().updateProfile(toAppProfilePatch(changes as unknown as Record<string, unknown>));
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
        <Spinner size={40} label={t('misc.checkingProfile')} />
      </div>
    );
  }
  if (state.error || !profile) {
    return (
      <EmptyState
        icon="👤"
        title={t('profile.failLoad')}
        description={state.error ? apiErrorMessage(state.error) : undefined}
        action={<Button variant="primary" onClick={() => state.retry()}>{t('common.retry')}</Button>}
      />
    );
  }

  const { done, total } = completeness(profile);
  const readiness = Math.round((done / total) * 100);
  const color = readiness === 100 ? 'var(--vf-green-500)' : readiness >= 50 ? 'var(--vf-amber-500)' : 'var(--vf-muted)';
  const unknown = t('profile.unknown');

  const rows = [
    {
      label: t('profile.budget'),
      icon: '💰',
      value: profile.budget_max_vnd ? t('profile.budgetUpTo', { v: (profile.budget_max_vnd / 1_000_000).toLocaleString(locale) }) : unknown,
      set: profile.budget_max_vnd != null,
    },
    {
      label: t('profile.seats'),
      icon: '👥',
      value: profile.seat_count ? t('profile.seatsValue', { v: profile.seat_count }) : unknown,
      set: profile.seat_count != null,
    },
    {
      label: t('profile.purpose'),
      icon: '🚗',
      value: profile.usage ? usageLabelT(profile.usage, t) : (profile.usage_modes?.length ? usageLabelT(profile.usage_modes, t) : unknown),
      set: profile.usage != null || (profile.usage_modes?.length ?? 0) > 0,
    },
    {
      label: t('profile.daily'),
      icon: '📏',
      value: profile.daily_distance_km ? t('profile.aroundKm', { v: profile.daily_distance_km }) : unknown,
      set: profile.daily_distance_km != null,
    },
    {
      label: t('profile.chargingL'),
      icon: '⚡',
      value: chargingLabelT(profile.charging_availability, t),
      set: profile.charging_availability != null,
    },
  ];

  return (
    <div className="profile-page">
      <nav className="profile-page__crumbs">
        <Link to="/">{t('compare.crumbHome')}</Link>
        <span>/</span>
        <span className="profile-page__crumbs-current">{t('profile.title')}</span>
      </nav>

      <PageHead
        eyebrow={t('profile.ready', { n: readiness })}
        title={t('profile.title')}
        subtitle={t('profile.sub')}
        actions={<Button variant="secondary" onClick={toggleEditing}>{editing ? t('profile.close') : t('profile.edit')}</Button>}
      />

      <div className="profile-page__layout">
        <motion.div className="profile-page__main" variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show">
          <motion.div variants={fadeUp}>
            <Card variant="elevated" padding="lg" className="profile-page__card">
              <div className="profile-page__card-head">
                <h2>{t('profile.myProfile')}</h2>
                <span className="profile-page__readiness" style={{ color }}>{readiness}{t('profile.complete')}</span>
              </div>
              <div className="profile-page__readiness-bar" role="progressbar" aria-label={t('profile.ready', { n: readiness })} aria-valuenow={readiness} aria-valuemin={0} aria-valuemax={100}>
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
                    label={t('profile.budgetMaxM')}
                    type="number"
                    min={0}
                    placeholder={profile.budget_max_vnd ? String(profile.budget_max_vnd / 1_000_000) : t('profile.exBudget')}
                    value={form.budget}
                    onChange={(e) => setForm({ ...form, budget: e.target.value })}
                  />
                  <Input
                    label={t('profile.seatsCount')}
                    type="number"
                    min={2}
                    max={9}
                    placeholder={profile.seat_count ? String(profile.seat_count) : t('profile.exSeats')}
                    value={form.seats}
                    onChange={(e) => setForm({ ...form, seats: e.target.value })}
                  />
                  <label className="profile-page__filter">
                    <span>{t('profile.purpose')}</span>
                    <select value={form.usage} onChange={(e) => setForm({ ...form, usage: e.target.value as UsageType | '' })}>
                      <option value="">{t('profile.keepAsIs')}</option>
                      {USAGE_VALUES.map((v) => (
                        <option key={v} value={v}>{t(`usage.${v}`)}</option>
                      ))}
                    </select>
                  </label>
                  <Input
                    label={t('profile.dailyEvery')}
                    type="number"
                    min={1}
                    max={500}
                    placeholder={profile.daily_distance_km ? String(profile.daily_distance_km) : t('profile.exDaily')}
                    value={form.daily}
                    onChange={(e) => setForm({ ...form, daily: e.target.value })}
                  />
                  <label className="profile-page__filter">
                    <span>{t('profile.chargingCap')}</span>
                    <select value={form.charging} onChange={(e) => setForm({ ...form, charging: e.target.value as ChargingAvailability | '' })}>
                      <option value="">{t('profile.keepAsIs')}</option>
                      {CHARGING_VALUES.map((v) => (
                        <option key={v} value={v}>{t(`charging.${v}`)}</option>
                      ))}
                    </select>
                  </label>
                  {saveError && <p role="alert" style={{ color: '#b42318', margin: 0 }}>{saveError}</p>}
                  <Button variant="primary" onClick={onSave} disabled={saving}>
                    {saving ? t('profile.saving') : t('profile.save')}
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
                        {field.set ? t('profile.confirmed') : t('profile.needMore')}
                      </Pill>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </motion.div>

          <motion.div className="profile-page__actions" variants={fadeUp}>
            <Button variant="primary" size="lg" onClick={() => navigate('/contact')} leadingIcon={<span>📞</span>}>
              {t('profile.connect')}
            </Button>
            <Button variant="ai" size="lg" onClick={() => toggleAiDrawer(true)} leadingIcon={<span>✦</span>}>
              {t('profile.continueAi')}
            </Button>
            <Link to="/recommendations" style={{ width: '100%' }}>
              <Button variant="secondary" size="lg" fullWidth>
                {t('profile.seeRecs')}
              </Button>
            </Link>
          </motion.div>
        </motion.div>

        <aside className="profile-page__sidebar">
          <Card variant="outlined" padding="lg" className="profile-page__tips">
            <h3>{t('profile.tips')}</h3>
            <ul>
              <li><span>💰</span> {t('profile.tipBudget')}</li>
              <li><span>👨‍👩‍👧</span> {t('profile.tipFamily')}</li>
              <li><span>🛣️</span> {t('profile.tipDistance')}</li>
              <li><span>⚡</span> {t('profile.tipCharging')}</li>
            </ul>
          </Card>
        </aside>
      </div>

      <style>{`
        .profile-page { max-width: 1280px; margin: 0 auto; padding: 24px clamp(16px, 2.4vw, 32px) 64px; display: flex; flex-direction: column; gap: 24px; }
        .profile-page__crumbs { display: flex; gap: 8px; align-items: center; font-size: 14px; color: var(--vf-muted); }
        .profile-page__crumbs a { color: var(--vf-blue-600); font-weight: 600; }
        .profile-page__crumbs-current { color: var(--vf-ink); font-weight: 600; }
        .profile-page__layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 320px); gap: clamp(20px, 3vw, 32px); align-items: flex-start; }
        @media (max-width: 1024px) { .profile-page__layout { grid-template-columns: 1fr; } }
        .profile-page__main { display: flex; flex-direction: column; gap: 20px; }
        .profile-page__card { display: flex; flex-direction: column; gap: 20px; }
        .profile-page__card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .profile-page__card-head h2 { margin: 0; }
        .profile-page__readiness { font-weight: 700; }
        .profile-page__readiness-bar { height: 8px; background: var(--vf-line-soft); border-radius: 4px; overflow: hidden; }
        .profile-page__readiness-fill { height: 100%; border-radius: 4px; }
        .profile-page__fields { display: flex; flex-direction: column; gap: 12px; }
        .profile-page__field { display: flex; align-items: center; gap: 14px; min-width: 0; padding: 16px 18px; border: 1px solid var(--vf-line); border-radius: 14px; background: var(--vf-surface, #fff); }
        .profile-page__field.is-set { border-color: rgba(22, 134, 75, 0.3); background: color-mix(in srgb, var(--vf-green-500, #16864b) 3%, white); }
        .profile-page__field-icon { display: grid; place-items: center; flex: 0 0 42px; width: 42px; height: 42px; border-radius: 12px; background: var(--v-surface-muted, #f4f4f5); font-size: 20px; }
        .profile-page__field-body { flex: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
        .profile-page__field-label { font-size: 11px; color: var(--vf-muted); text-transform: uppercase; letter-spacing: .06em; font-weight: 700; }
        .profile-page__field-value { font-weight: 650; line-height: 1.45; overflow-wrap: anywhere; }
        .profile-page__filter { display: flex; flex-direction: column; gap: 6px; font-weight: 600; }
        .profile-page__filter select { padding: 12px 14px; border: 1px solid var(--vf-line); border-radius: 10px; background: #fff; color: var(--vf-ink, #101926); min-height: 48px; }
        .profile-page__actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .profile-page__actions > a { grid-column: 1 / -1; }
        @media (max-width: 720px) { .profile-page__actions { grid-template-columns: 1fr; } .profile-page__actions > a { grid-column: auto; } }
        .profile-page__sidebar { display: flex; flex-direction: column; gap: 16px; }
        .profile-page__tips ul { display: flex; flex-direction: column; gap: 12px; }
        .profile-page__tips li { display: flex; gap: 12px; font-size: 14px; color: var(--vf-muted); }
      `}</style>
    </div>
  );
};

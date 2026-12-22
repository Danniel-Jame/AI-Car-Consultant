/**
 * Customer needs profile — backend GET/PATCH /profile is the source of truth.
 * Refresh-safe: PostgreSQL persists everything. Setting it up or editing it
 * re-runs the /onboarding question flow; chat keeps it current in between.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { useAsyncRetry } from 'react-use';
import { getProfile } from '../api/profileApi';
import { useAppStore } from '../store/useAppStore';
import { toAppProfilePatch } from '../components/ai/useCopilot';
import { apiErrorMessage } from '../lib/api';
import { isProfileEmpty } from '../lib/onboarding';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { chargingLabelT, usageLabelT } from '../lib/format';
import { answersFromProfile, stageModelFor } from './onboarding/steps';
import { MODEL_SCENES, SCREEN_SCENES } from './onboarding/scenes';
import type { CustomerProfile } from '../types/api';
import './ProfileConfirmation.css';

/** Readiness counts the questions the onboarding flow asks. */
function completeness(p: CustomerProfile): { done: number; total: number } {
  const slots = [
    p.budget_max_vnd != null,
    p.seat_count != null,
    p.usage != null || (p.usage_modes?.length ?? 0) > 0,
    p.daily_distance_km != null,
    (p.priorities?.length ?? 0) > 0,
  ];
  return { done: slots.filter(Boolean).length, total: slots.length };
}

/* ---------- line icons (24px grid, currentColor) ---------- */

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const ICONS = {
  budget: <Icon><path d="M4 7.5h14a2.5 2.5 0 0 1 2.5 2.5v7.5a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V7" /><path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h10V7.5" /><circle cx="16" cy="13.5" r="1.2" /></Icon>,
  seats: <Icon><circle cx="8" cy="6.5" r="2.5" /><circle cx="16.5" cy="8.5" r="2" /><path d="M3.5 20v-3.5A4.5 4.5 0 0 1 8 12a4.5 4.5 0 0 1 4.5 4.5V20" /><path d="M13.5 20v-2.5a3 3 0 0 1 6 0V20" /></Icon>,
  purpose: <Icon><path d="M3 21h18" /><path d="M5 21V8l5-3v16" /><path d="M10 21V10h9v11" /><path d="M13 13h3M13 16.5h3" /></Icon>,
  daily: <Icon><path d="M9 3 5 21" /><path d="M15 3l4 18" /><path d="M12 5v2.5M12 11v2.5M12 17v2.5" /></Icon>,
  priorities: <Icon><path d="M12 3.5 14.5 9l5.5.6-4.1 3.8 1.2 5.6L12 16.2 6.9 19l1.2-5.6L4 9.6 9.5 9 12 3.5Z" /></Icon>,
  charging: <Icon><path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12L13 3Z" /></Icon>,
  phone: <Icon><path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5L16 14l4 1.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4Z" /></Icon>,
  spark: <Icon><path d="M12 3.5c.6 4.2 2.3 5.9 6.5 6.5-4.2.6-5.9 2.3-6.5 6.5-.6-4.2-2.3-5.9-6.5-6.5 4.2-.6 5.9-2.3 6.5-6.5Z" /><path d="M18.5 15.5c.3 1.8 1 2.5 2.5 2.8-1.5.3-2.2 1-2.5 2.7-.3-1.7-1-2.4-2.5-2.7 1.5-.3 2.2-1 2.5-2.8Z" /></Icon>,
  arrow: <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10h12M11 5l5 5-5 5" /></svg>,
  tick: <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>,
};

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const listVariants: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } } };
const itemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 320, damping: 32, mass: 0.85 } },
};

/** The car the profile points at, revealed once its photo has decoded. */
function ProfilePhoto({ src, focus, reduced, children }: { src: string; focus: string; reduced: boolean; children?: ReactNode }) {
  const [ready, setReady] = useState(false);
  return (
    <div className="pf-hero__media">
      <motion.img
        src={src}
        alt=""
        decoding="async"
        className="pf-hero__photo"
        style={{ objectPosition: focus }}
        onLoad={() => setReady(true)}
        initial={false}
        animate={ready
          ? { opacity: 1, scale: 1.02, filter: 'blur(0px)' }
          : { opacity: 0, scale: reduced ? 1.02 : 1.12, filter: reduced ? 'blur(0px)' : 'blur(12px)' }}
        transition={{ opacity: { duration: 0.9, ease: EASE_OUT }, filter: { duration: 0.9 }, scale: { duration: reduced ? 0 : 8, ease: [0.16, 1, 0.3, 1] } }}
      />
      <div className="pf-hero__scrim" aria-hidden="true" />
      {children}
    </div>
  );
}

export const ProfileConfirmation = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const navigate = useNavigate();
  const reduced = Boolean(useReducedMotion());
  const state = useAsyncRetry(() => getProfile(), []);
  const profile = state.value ?? null;

  useEffect(() => {
    if (profile) {
      useAppStore.getState().updateProfile(toAppProfilePatch(profile as unknown as Record<string, unknown>));
    }
  }, [profile]);

  function openSetup(empty: boolean) {
    // An empty profile gets the full first-run flow; an existing one is re-asked from question one.
    navigate(empty ? '/onboarding' : '/onboarding?mode=edit', { state: { from: '/profile' } });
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
  const empty = isProfileEmpty(profile);

  const rows: Array<{ id: keyof typeof ICONS; label: string; value: ReactNode; set: boolean }> = [
    {
      id: 'budget',
      label: t('profile.budget'),
      value: profile.budget_max_vnd ? t('profile.budgetUpTo', { v: (profile.budget_max_vnd / 1_000_000).toLocaleString(locale) }) : null,
      set: profile.budget_max_vnd != null,
    },
    {
      id: 'seats',
      label: t('profile.seats'),
      value: profile.seat_count ? t('profile.seatsValue', { v: profile.seat_count }) : null,
      set: profile.seat_count != null,
    },
    {
      id: 'purpose',
      label: t('profile.purpose'),
      value: profile.usage_modes?.length ? usageLabelT(profile.usage_modes, t) : profile.usage ? usageLabelT(profile.usage, t) : null,
      set: profile.usage != null || (profile.usage_modes?.length ?? 0) > 0,
    },
    {
      id: 'daily',
      label: t('profile.daily'),
      value: profile.daily_distance_km ? t('profile.aroundKm', { v: profile.daily_distance_km }) : null,
      set: profile.daily_distance_km != null,
    },
    {
      id: 'priorities',
      label: t('profile.priorities'),
      value: profile.priorities?.length ? (
        <span className="pf-ranks">
          {profile.priorities.map((p, i) => (
            <span key={p} className="pf-rank"><b>{i + 1}</b>{t(`onboarding.priorities.${p}`)}</span>
          ))}
        </span>
      ) : null,
      set: (profile.priorities?.length ?? 0) > 0,
    },
    // Charging is not asked in onboarding; it only shows once chat has learned it.
    ...(profile.charging_availability != null ? [{
      id: 'charging' as const,
      label: t('profile.chargingL'),
      value: chargingLabelT(profile.charging_availability, t),
      set: true,
    }] : []),
  ];

  const model = MODEL_SCENES[stageModelFor(answersFromProfile(profile))];
  const scene = empty ? SCREEN_SCENES.welcome : model;
  const tips = [
    { icon: ICONS.budget, text: t('profile.tipBudget') },
    { icon: ICONS.seats, text: t('profile.tipFamily') },
    { icon: ICONS.daily, text: t('profile.tipDistance') },
    { icon: ICONS.charging, text: t('profile.tipCharging') },
  ];

  return (
    <div className="pf">
      <nav className="pf__crumbs" aria-label="breadcrumb">
        <Link to="/">{t('compare.crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span className="pf__crumbs-current">{t('profile.title')}</span>
      </nav>

      <motion.section className="pf-hero" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE_OUT }}>
        <div className="pf-hero__text">
          <p className="pf-eyebrow">{t('profile.ready', { n: readiness })}</p>
          <h1 className="pf-hero__title">{t('profile.title')}</h1>
          <p className="pf-hero__sub">{t('profile.sub')}</p>

          <div className="pf-meter" role="progressbar" aria-label={t('profile.ready', { n: readiness })}
            aria-valuenow={readiness} aria-valuemin={0} aria-valuemax={100}>
            <div className="pf-meter__head">
              <span className="pf-meter__value">{readiness}<small>{t('profile.complete')}</small></span>
              <span className="pf-meter__count" aria-hidden="true">{done}/{total}</span>
            </div>
            <div className="pf-meter__track" aria-hidden="true">
              {Array.from({ length: total }, (_, i) => (
                <span key={i} className="pf-meter__seg">
                  <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: i < done ? 1 : 0 }}
                    transition={{ type: 'spring', stiffness: 140, damping: 24, delay: reduced ? 0 : 0.35 + i * 0.08 }} />
                </span>
              ))}
            </div>
          </div>

          <div className="pf-hero__actions">
            <motion.button type="button" className="pf-btn pf-btn--primary" onClick={() => openSetup(empty)}
              whileHover={reduced ? undefined : { y: -1 }} whileTap={reduced ? undefined : { scale: 0.97 }}>
              {empty ? t('profile.setup') : t('profile.edit')}
              <span className="pf-btn__arrow">{ICONS.arrow}</span>
            </motion.button>
          </div>
        </div>

        <ProfilePhoto key={scene.src} src={scene.src} focus={scene.focus} reduced={reduced}>
          {!empty && (
            <motion.div className="pf-hero__car" aria-hidden="true"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.7, delay: 0.45, ease: EASE_OUT }}>
              <span className="pf-hero__caption">{t('onboarding.stageCaption')}</span>
              <span className="pf-hero__model">{model.model}</span>
              <span className="pf-hero__length">{t('onboarding.stageLength', { mm: model.lengthMm.toLocaleString(locale) })}</span>
            </motion.div>
          )}
        </ProfilePhoto>
      </motion.section>

      <div className="pf__layout">
        <section className="pf-sheet" aria-labelledby="pf-sheet-title">
          <header className="pf-sheet__head">
            <h2 id="pf-sheet-title">{t('profile.myProfile')}</h2>
            <span className="pf-sheet__count">{done}/{total}</span>
          </header>
          <motion.dl className="pf-sheet__rows" variants={listVariants} initial="hidden" animate="show">
            {rows.map((row) => (
              <motion.div key={row.id} className={`pf-row${row.set ? ' is-set' : ''}`} variants={itemVariants}>
                <span className="pf-row__icon">{ICONS[row.id]}</span>
                <dt>{row.label}</dt>
                <dd>{row.value ?? <span className="pf-row__unknown">{t('profile.unknown')}</span>}</dd>
                <span className="pf-row__status">
                  {row.set ? <><i className="pf-row__tick">{ICONS.tick}</i>{t('profile.confirmed')}</> : t('profile.needMore')}
                </span>
              </motion.div>
            ))}
          </motion.dl>
        </section>

        <aside className="pf__side">
          <motion.div className="pf-next" variants={listVariants} initial="hidden" animate="show">
            <motion.div variants={itemVariants}>
              <Link to="/recommendations" className="pf-btn pf-btn--primary pf-btn--block">
                {t('profile.seeRecs')}
                <span className="pf-btn__arrow">{ICONS.arrow}</span>
              </Link>
            </motion.div>
            <motion.button type="button" variants={itemVariants} className="pf-action" onClick={() => toggleAiDrawer(true)}>
              <span className="pf-action__icon pf-action__icon--ai">{ICONS.spark}</span>
              <span className="pf-action__label">{t('profile.continueAi')}</span>
              <span className="pf-action__arrow">{ICONS.arrow}</span>
            </motion.button>
            <motion.button type="button" variants={itemVariants} className="pf-action" onClick={() => navigate('/contact')}>
              <span className="pf-action__icon">{ICONS.phone}</span>
              <span className="pf-action__label">{t('profile.connect')}</span>
              <span className="pf-action__arrow">{ICONS.arrow}</span>
            </motion.button>
          </motion.div>

          <section className="pf-tips" aria-labelledby="pf-tips-title">
            <h3 id="pf-tips-title">{t('profile.tips')}</h3>
            <ol>
              {tips.map((tip, i) => (
                <li key={i}>
                  <span className="pf-tips__icon">{tip.icon}</span>
                  <span>{tip.text}</span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
};

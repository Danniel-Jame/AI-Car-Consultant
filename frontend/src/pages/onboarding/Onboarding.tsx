/**
 * First-run needs-profile setup (and its "redo" from the profile page).
 *
 * Vera asks five questions one screen at a time beside a real VinFast photo
 * that changes with each question; the answers are PATCHed to /profile (the
 * same record chat reads and updates on every message), then mirrored into the
 * app store so the next chat turn sends the new values instead of stale ones.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion, type Transition, type Variants } from 'framer-motion';
import { getProfile, updateProfile } from '../../api/profileApi';
import { useAuthStore } from '../../store/authStore';
import { useAppStore } from '../../store/useAppStore';
import { toAppProfilePatch } from '../../components/ai/useCopilot';
import { ConciergeMark, CONCIERGE_NAME } from '../../components/ai/ConciergeMark';
import { apiErrorMessage } from '../../lib/api';
import { markOnboardingSeen } from '../../lib/onboarding';
import type { Priority, UsageType } from '../../types/api';
import {
  BUDGET_OPTIONS, DAILY_OPTIONS, EMPTY_ANSWERS, MAX_PRIORITIES, PRIORITY_OPTIONS, SEAT_OPTIONS, STEPS, USAGE_OPTIONS,
  answersFromProfile, isAnswered, profileChanges, stageModelFor, type Answers, type StepId,
} from './steps';
import { StudioStage, type SheetSlot } from './StudioStage';
import { MODEL_SCENES, SCREEN_SCENES, preloadScene } from './scenes';
import { PRIORITY_ICONS, SeatMap, USAGE_ICONS } from './icons';
import './Onboarding.css';

const DONE = STEPS.length + 1;
const AUTO_ADVANCE_MS = 420;

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
/* Spring presets: settled, never bouncy. */
const SILKY: Transition = { type: 'spring', stiffness: 320, damping: 32, mass: 0.85 };
const MORPH: Transition = { type: 'spring', stiffness: 420, damping: 34, mass: 0.7 };
const PAGE: Transition = { type: 'spring', stiffness: 260, damping: 30, mass: 0.9 };

function firstName(fullName?: string | null): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}

function moneyLabel(vnd: number, locale: string, t: (key: string, o?: Record<string, unknown>) => string) {
  return vnd >= 1_000_000_000
    ? t('onboarding.unit.billion', { v: (vnd / 1_000_000_000).toLocaleString(locale, { maximumFractionDigits: 1 }) })
    : t('onboarding.unit.million', { v: (vnd / 1_000_000).toLocaleString(locale) });
}

const pad = (n: number) => String(n).padStart(2, '0');

/* ---------- Vera speaks: the line types itself out, each letter clearing from a blur ---------- */

function TypeLine({ text, className }: { text: string; className?: string }) {
  const words = text.normalize('NFC').split(' ');
  const starts = words.reduce<number[]>((acc, _word, i) => [...acc, i ? acc[i - 1] + [...words[i - 1]].length + 1 : 0], []);
  return (
    <h1 className={`onb-type ${className ?? ''}`} aria-label={text} tabIndex={-1}>
      {words.map((word, wi) => (
        <Fragment key={`${word}-${wi}`}>
          <span className="onb-type__word" aria-hidden="true">
            {[...word].map((ch, ci) => (
              <span key={ci} className="onb-type__ch" style={{ '--i': starts[wi] + ci } as CSSProperties}>{ch}</span>
            ))}
          </span>{' '}
        </Fragment>
      ))}
    </h1>
  );
}

/** Seconds the TypeLine above takes to finish, so what follows can wait for it. */
const typeDuration = (text: string) => Math.min(1.1, [...text].length * 0.016);

/* ---------- Choices ---------- */

const listVariants = (delay: number): Variants => ({
  enter: {},
  center: { transition: { staggerChildren: 0.055, delayChildren: delay } },
});
const optionVariants: Variants = {
  enter: { opacity: 0, y: 16, scale: 0.98 },
  center: { opacity: 1, y: 0, scale: 1, transition: SILKY },
};
const fadeInVariants = (delay: number): Variants => ({
  enter: { opacity: 0, y: 8 },
  center: { opacity: 1, y: 0, transition: { duration: 0.5, delay, ease: EASE_OUT } },
});

/** Round check whose tick draws itself in. */
function Tick({ on, reduced, delay = 0 }: { on: boolean; reduced: boolean; delay?: number }) {
  return (
    <span className={`onb-tick${on ? ' is-on' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 16 16" fill="none">
        <motion.path
          d="M3.5 8.5 6.5 11.5 12.5 4.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
          transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut', delay: on && !reduced ? delay + 0.04 : 0 }}
        />
      </svg>
    </span>
  );
}

/**
 * One answer card. Single-choice groups share one outline that slides from
 * the old answer to the new one; multi-choice cards each light their own.
 */
function Choice({
  group, index, selected, multi, onSelect, reduced, className, children,
}: {
  group: StepId;
  index: number;
  selected: boolean;
  multi?: boolean;
  onSelect: () => void;
  reduced: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <motion.button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      className={`onb-choice ${className}${selected ? ' is-selected' : ''}`}
      variants={optionVariants}
      whileHover={reduced ? undefined : { y: -2 }}
      whileTap={reduced ? undefined : { scale: 0.975 }}
      transition={MORPH}
      onClick={onSelect}
    >
      {selected && (
        <motion.span
          className="onb-choice__ring"
          layoutId={multi ? undefined : `onb-ring-${group}`}
          initial={multi && !reduced ? { opacity: 0, scale: 1.04 } : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={reduced ? { duration: 0 } : MORPH}
          aria-hidden="true"
        />
      )}
      <kbd className="onb-key" aria-hidden="true">{index + 1}</kbd>
      {children}
    </motion.button>
  );
}

/** Thin track showing where an option sits on its scale (price band, distance). */
function ScaleBar({ from, to }: { from: number; to: number }) {
  return (
    <span className="onb-scale" aria-hidden="true">
      <span className="onb-scale__fill" style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />
    </span>
  );
}

/* ---------- Page ---------- */

export function Onboarding() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const editMode = params.get('mode') === 'edit';
  const from = (location.state as { from?: string } | null)?.from ?? (editMode ? '/profile' : '/');
  const user = useAuthStore((s) => s.user);
  const name = firstName(user?.full_name);
  const reduced = Boolean(useReducedMotion());

  const [screen, setScreen] = useState(editMode ? 1 : 0);
  const [direction, setDirection] = useState(1);
  const [answers, setAnswers] = useState<Answers>(EMPTY_ANSWERS);
  const [touched, setTouched] = useState<Set<StepId>>(() => new Set());
  const [nudge, setNudge] = useState(false);
  const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const advanceTimer = useRef<number | undefined>(undefined);
  const headingRef = useRef<HTMLDivElement>(null);

  const step: StepId | null = screen >= 1 && screen <= STEPS.length ? STEPS[screen - 1] : null;
  const model = stageModelFor(answers);

  /* Re-run: highlight what the profile already holds. */
  useEffect(() => {
    if (!editMode) return;
    let alive = true;
    getProfile().then((p) => { if (alive) setAnswers(answersFromProfile(p)); }).catch(() => null);
    return () => { alive = false; };
  }, [editMode]);

  /* Warm the photos: this screen's first, every other question's once the page is idle. */
  useEffect(() => {
    preloadScene(SCREEN_SCENES[editMode ? 'usage' : 'welcome']);
    const rest = () => Object.values(SCREEN_SCENES).forEach(preloadScene);
    const idle = window.requestIdleCallback?.(rest) ?? window.setTimeout(rest, 1200);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [editMode]);

  /* The finish shows the car the answers point at; fetch it before it is needed. */
  useEffect(() => {
    if (screen >= 2) preloadScene(MODEL_SCENES[model]);
  }, [screen, model]);

  /* Move focus to the new question so screen readers announce it. */
  useEffect(() => {
    const id = window.setTimeout(() => headingRef.current?.querySelector<HTMLElement>('[tabindex="-1"]')?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(id);
  }, [screen]);

  useEffect(() => () => window.clearTimeout(advanceTimer.current), []);

  const goTo = useCallback((next: number) => {
    window.clearTimeout(advanceTimer.current);
    setNudge(false);
    setDirection(next >= screen ? 1 : -1);
    setScreen(next);
  }, [screen]);

  const persist = useCallback(async () => {
    const changes = profileChanges(answers, touched);
    if (Object.keys(changes).length === 0) {
      setSave('saved');
      return true;
    }
    setSave('saving');
    setSaveError(null);
    try {
      const saved = await updateProfile(changes);
      useAppStore.getState().updateProfile(toAppProfilePatch(saved as unknown as Record<string, unknown>));
      setSave('saved');
      return true;
    } catch (err) {
      setSaveError(apiErrorMessage(err));
      setSave('error');
      return false;
    }
  }, [answers, touched]);

  /* Arriving on the summary saves everything answered in this run. */
  useEffect(() => {
    if (screen !== DONE) return;
    if (user) markOnboardingSeen(user.id);
    void persist();
    // persist identity changes with answers; only the arrival should trigger a save
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  const leave = useCallback(async () => {
    if (user) markOnboardingSeen(user.id);
    // First run keeps whatever was answered before leaving; a re-run that is closed is discarded.
    if (!editMode && touched.size > 0 && screen !== DONE) await persist();
    navigate(from, { replace: true });
  }, [user, editMode, touched, screen, persist, navigate, from]);

  function answer<K extends keyof Answers>(id: StepId, key: K, value: Answers[K], autoAdvance = false) {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setTouched((prev) => new Set(prev).add(id));
    window.clearTimeout(advanceTimer.current);
    if (autoAdvance) advanceTimer.current = window.setTimeout(() => goTo(screen + 1), AUTO_ADVANCE_MS);
  }

  const toggleUsage = (u: UsageType) =>
    answer('usage', 'usage', answers.usage.includes(u) ? answers.usage.filter((x) => x !== u) : [...answers.usage, u]);

  const togglePriority = (p: Priority) => {
    const has = answers.priorities.includes(p);
    if (!has && answers.priorities.length >= MAX_PRIORITIES) return;
    answer('priorities', 'priorities', has ? answers.priorities.filter((x) => x !== p) : [...answers.priorities, p]);
  };

  /* Each question's options as [selected, select] pairs: shared by clicks and number keys. */
  const optionsFor = (s: StepId): Array<{ selected: boolean; select: () => void }> => {
    switch (s) {
      case 'usage': return USAGE_OPTIONS.map((u) => ({ selected: answers.usage.includes(u), select: () => toggleUsage(u) }));
      case 'seats': return SEAT_OPTIONS.map((n) => ({ selected: answers.seats === n, select: () => answer('seats', 'seats', n, true) }));
      case 'budget': return BUDGET_OPTIONS.map((b) => ({ selected: answers.budget === b, select: () => answer('budget', 'budget', b, true) }));
      case 'daily': return DAILY_OPTIONS.map((d) => ({ selected: answers.daily === d, select: () => answer('daily', 'daily', d, true) }));
      case 'priorities': return PRIORITY_OPTIONS.map((p) => ({ selected: answers.priorities.includes(p), select: () => togglePriority(p) }));
    }
  };

  /* Keyboard: digits pick, Enter continues, Escape leaves. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (nudge) setNudge(false);
        else void leave();
        return;
      }
      if (e.key === 'Enter' && !(target instanceof HTMLButtonElement)) {
        if (screen === 0) goTo(1);
        else if (step) goTo(screen + 1);
        return;
      }
      if (step && /^[1-9]$/.test(e.key)) {
        const opt = optionsFor(step)[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          opt.select();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* Build sheet under the photo: one slot per question, filled as answers are given. */
  const sheet: SheetSlot[] = useMemo(() => {
    const values: Record<StepId, string | null> = {
      usage: answers.usage.length ? answers.usage.map((u) => t(`usage.${u}`)).join(', ') : null,
      seats: answers.seats ? t('onboarding.chip.seats', { n: answers.seats }) : null,
      budget: answers.budget ? moneyLabel(answers.budget, locale, t) : null,
      daily: answers.daily ? t('onboarding.chip.daily', { n: answers.daily }) : null,
      priorities: answers.priorities.length
        ? answers.priorities.map((p) => t(`onboarding.prioShort.${p}`)).join(', ')
        : null,
    };
    return STEPS.map((id) => ({ id, label: t(`onboarding.summary.${id}`), value: values[id], active: id === step }));
  }, [answers, t, locale, step]);

  /* Screens slide in from the side they are travelling toward, clearing from a soft blur. */
  const stepVariants: Variants = {
    enter: (dir: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: dir * 56, scale: 0.985, filter: 'blur(8px)' }),
    center: { opacity: 1, x: 0, scale: 1, filter: 'blur(0px)', transition: reduced ? { duration: 0.2 } : PAGE },
    exit: (dir: number) => (reduced
      ? { opacity: 0, transition: { duration: 0.15 } }
      : { opacity: 0, x: dir * -44, scale: 0.985, filter: 'blur(6px)', transition: { duration: 0.2, ease: [0.32, 0, 0.67, 0] } }),
  };

  const question = step ? t(`onboarding.${step}.q`) : '';
  const optionDelay = 0.12 + Math.min(0.45, typeDuration(question) * 0.5);

  function renderStep(s: StepId) {
    const opts = optionsFor(s);
    switch (s) {
      case 'usage':
        return (
          <motion.div className="onb-grid onb-grid--usage" role="group" aria-label={question} variants={listVariants(optionDelay)}>
            {USAGE_OPTIONS.map((u, i) => (
              <Choice key={u} group={s} index={i} multi selected={opts[i].selected} onSelect={opts[i].select}
                reduced={reduced} className="onb-card">
                <span className="onb-card__top">
                  <span className="onb-card__icon">{USAGE_ICONS[u]}</span>
                  <Tick on={opts[i].selected} reduced={reduced} />
                </span>
                <span className="onb-card__label">{t(`onboarding.usage.${u}`)}</span>
                <span className="onb-card__hint">{t(`onboarding.usage.${u}Hint`)}</span>
              </Choice>
            ))}
          </motion.div>
        );
      case 'seats':
        return (
          <motion.div className="onb-grid onb-grid--seats" role="radiogroup" aria-label={question} variants={listVariants(optionDelay)}>
            {SEAT_OPTIONS.map((n, i) => (
              <Choice key={n} group={s} index={i} selected={opts[i].selected} onSelect={opts[i].select}
                reduced={reduced} className="onb-seat">
                <span className="onb-seat__tick"><Tick on={opts[i].selected} reduced={reduced} /></span>
                <SeatMap seats={n} />
                <span className="onb-seat__label">{t(`onboarding.seats.s${n}`)}</span>
                <span className="onb-seat__hint">{t(`onboarding.seats.s${n}Hint`)}</span>
              </Choice>
            ))}
          </motion.div>
        );
      case 'budget':
        return (
          <motion.div className="onb-list" role="radiogroup" aria-label={question} variants={listVariants(optionDelay)}>
            {BUDGET_OPTIONS.map((b, i) => (
              <Choice key={b} group={s} index={i} selected={opts[i].selected} onSelect={opts[i].select}
                reduced={reduced} className="onb-row">
                <span className="onb-row__text">
                  <span className="onb-row__label">{t(`onboarding.budget.b${b / 1_000_000}`)}</span>
                  <span className="onb-row__hint">{t(`onboarding.budget.b${b / 1_000_000}Hint`)}</span>
                </span>
                <ScaleBar from={i / BUDGET_OPTIONS.length} to={(i + 1) / BUDGET_OPTIONS.length} />
                <Tick on={opts[i].selected} reduced={reduced} />
              </Choice>
            ))}
          </motion.div>
        );
      case 'daily':
        return (
          <motion.div className="onb-grid onb-grid--daily" role="radiogroup" aria-label={question} variants={listVariants(optionDelay)}>
            {DAILY_OPTIONS.map((d, i) => (
              <Choice key={d} group={s} index={i} selected={opts[i].selected} onSelect={opts[i].select}
                reduced={reduced} className="onb-card onb-card--distance">
                <span className="onb-card__top">
                  <span className="onb-card__label">{t(`onboarding.daily.d${d}`)}</span>
                  <Tick on={opts[i].selected} reduced={reduced} />
                </span>
                <span className="onb-card__hint">{t(`onboarding.daily.d${d}Hint`)}</span>
                <ScaleBar from={0} to={[0.14, 0.33, 0.6, 1][i]} />
              </Choice>
            ))}
          </motion.div>
        );
      case 'priorities':
        return (
          <motion.div className="onb-prios" role="group" aria-label={question} variants={listVariants(optionDelay)}>
            {PRIORITY_OPTIONS.map((p, i) => {
              const rank = answers.priorities.indexOf(p) + 1;
              const full = !rank && answers.priorities.length >= MAX_PRIORITIES;
              return (
                <motion.button key={p} type="button" role="checkbox" aria-checked={rank > 0} aria-disabled={full}
                  className={`onb-prio${rank ? ' is-selected' : ''}${full ? ' is-full' : ''}`}
                  variants={optionVariants} layout={!reduced} transition={MORPH}
                  whileHover={full || reduced ? undefined : { y: -2 }}
                  whileTap={full || reduced ? undefined : { scale: 0.95 }} onClick={opts[i].select}>
                  <span className="onb-prio__icon">{PRIORITY_ICONS[p]}</span>
                  <span className="onb-prio__label">{t(`onboarding.priorities.${p}`)}</span>
                  <AnimatePresence initial={false} mode="popLayout">
                    {rank > 0 ? (
                      <motion.span key="rank" className="onb-prio__rank"
                        initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
                        transition={{ type: 'spring', visualDuration: 0.3, bounce: 0.35 }}>
                        {rank}
                      </motion.span>
                    ) : (
                      <motion.kbd key="key" className="onb-key onb-key--inline" aria-hidden="true"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        {i + 1}
                      </motion.kbd>
                    )}
                  </AnimatePresence>
                </motion.button>
              );
            })}
          </motion.div>
        );
    }
  }

  const summary: Array<{ id: StepId; value: string | null }> = [
    { id: 'usage', value: answers.usage.length ? answers.usage.map((u) => t(`onboarding.usage.${u}`)).join(', ') : null },
    { id: 'seats', value: answers.seats ? t(`onboarding.seats.s${answers.seats}`) : null },
    { id: 'budget', value: answers.budget ? t(`onboarding.budget.b${answers.budget / 1_000_000}`) : null },
    { id: 'daily', value: answers.daily ? t(`onboarding.daily.d${answers.daily}`) : null },
    { id: 'priorities', value: answers.priorities.length ? answers.priorities.map((p) => t(`onboarding.priorities.${p}`)).join(', ') : null },
  ];

  function renderScreen() {
    if (screen === 0) {
      const title = t('onboarding.welcome.title');
      const after = typeDuration(title);
      return (
        <>
          <motion.div className="onb-badge" variants={fadeInVariants(0)}>
            <ConciergeMark size={24} />
            <span>{name ? t('onboarding.welcome.hello', { name, vera: CONCIERGE_NAME }) : t('onboarding.welcome.helloAnon', { vera: CONCIERGE_NAME })}</span>
          </motion.div>
          <div ref={headingRef}>
            <TypeLine className="onb-title onb-title--hero" text={title} />
          </div>
          <motion.p className="onb-lede" variants={fadeInVariants(after * 0.6)}>{t('onboarding.welcome.body')}</motion.p>
          <motion.ul className="onb-perks" variants={listVariants(after * 0.6 + 0.15)}>
            {(['perk1', 'perk2', 'perk3'] as const).map((k, i) => (
              <motion.li key={k} variants={optionVariants}>
                <Tick on reduced={reduced} delay={after * 0.6 + 0.35 + i * 0.12} />
                {t(`onboarding.welcome.${k}`)}
              </motion.li>
            ))}
          </motion.ul>
          <motion.div className="onb-welcome-actions" variants={fadeInVariants(after * 0.6 + 0.4)}>
            <AnimatePresence mode="wait" initial={false}>
              {nudge ? (
                <motion.div key="nudge" className="onb-nudge" role="alertdialog" aria-labelledby="onb-nudge-title"
                  initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}
                  transition={SILKY}>
                  <strong id="onb-nudge-title">{t('onboarding.welcome.nudgeTitle')}</strong>
                  <p>{t('onboarding.welcome.nudgeBody')}</p>
                  <div className="onb-nudge__row">
                    <button type="button" className="onb-btn onb-btn--primary" onClick={() => goTo(1)} autoFocus>
                      {t('onboarding.welcome.nudgeStay')}
                    </button>
                    <button type="button" className="onb-btn onb-btn--quiet" onClick={() => void leave()}>
                      {t('onboarding.welcome.nudgeLeave')}
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="cta" className="onb-cta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <motion.button type="button" className="onb-btn onb-btn--primary onb-btn--lg" onClick={() => goTo(1)}
                    whileHover={reduced ? undefined : { scale: 1.025, y: -1 }} whileTap={reduced ? undefined : { scale: 0.97 }} transition={MORPH}>
                    {t('onboarding.welcome.start')}
                    <span className="onb-btn__arrow" aria-hidden="true">→</span>
                  </motion.button>
                  <button type="button" className="onb-btn onb-btn--quiet" onClick={() => setNudge(true)}>
                    {t('onboarding.welcome.later')}
                  </button>
                  <span className="onb-cta__time">{t('onboarding.welcome.time')}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </>
      );
    }

    if (step) {
      return (
        <>
          <motion.p className="onb-eyebrow" variants={fadeInVariants(0)}>
            <ConciergeMark size={20} />
            <span>{CONCIERGE_NAME}</span>
            {step === 'usage' && <span className="onb-eyebrow__note">{t('onboarding.multiHint')}</span>}
            {step === 'priorities' && <span className="onb-eyebrow__note">{t('onboarding.rankHint')}</span>}
          </motion.p>
          <div ref={headingRef}>
            <TypeLine className="onb-title" text={question} />
          </div>
          <motion.p className="onb-why" variants={fadeInVariants(optionDelay - 0.08)}>
            {t(`onboarding.${step}.why`)}
          </motion.p>
          {renderStep(step)}
        </>
      );
    }

    const answeredCount = summary.filter((r) => r.value).length;
    const title = name ? t('onboarding.done.title', { name }) : t('onboarding.done.titleAnon');
    const after = typeDuration(title);
    return (
      <>
        <motion.div className="onb-done-head" variants={fadeInVariants(0)}>
          <span className="onb-done-mark" aria-hidden="true">
            {!reduced && (
              <>
                <motion.i initial={{ scale: 0.8, opacity: 0.5 }} animate={{ scale: 2.2, opacity: 0 }} transition={{ duration: 1.4, ease: 'easeOut', delay: 0.15 }} />
                <motion.i initial={{ scale: 0.8, opacity: 0.35 }} animate={{ scale: 1.65, opacity: 0 }} transition={{ duration: 1.1, ease: 'easeOut', delay: 0.27 }} />
              </>
            )}
            <motion.span className="onb-done-mark__core" initial={reduced ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={MORPH}>
              <svg viewBox="0 0 20 20" fill="none">
                <motion.path d="M4.5 10.5 8.2 14.2 15.5 6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
                  initial={{ pathLength: reduced ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.15 }} />
              </svg>
            </motion.span>
          </span>
          <span>{t('onboarding.done.vera')}</span>
        </motion.div>
        <div ref={headingRef}>
          <TypeLine className="onb-title" text={title} />
        </div>
        <motion.p className="onb-lede" variants={fadeInVariants(after * 0.5)}>
          {answeredCount ? t('onboarding.done.body') : t('onboarding.done.empty')}
        </motion.p>
        <motion.dl className="onb-summary" variants={listVariants(after * 0.5 + 0.1)}>
          {summary.map((row) => (
            <motion.div key={row.id} className={`onb-summary__row${row.value ? '' : ' is-empty'}`} variants={optionVariants}>
              <dt>{t(`onboarding.summary.${row.id}`)}</dt>
              <dd>{row.value ?? t('onboarding.done.skipped')}</dd>
              <button type="button" className="onb-link" onClick={() => goTo(STEPS.indexOf(row.id) + 1)}
                aria-label={`${t('onboarding.done.edit')}: ${t(`onboarding.summary.${row.id}`)}`}>
                {t('onboarding.done.edit')}
              </button>
            </motion.div>
          ))}
        </motion.dl>
        <motion.p className={`onb-save onb-save--${save}`} role="status" variants={fadeInVariants(after * 0.5 + 0.5)}>
          {save === 'saving' && <><span className="onb-save__spin" aria-hidden="true" /> {t('onboarding.done.saving')}</>}
          {save === 'saved' && <><Tick on reduced={reduced} /> {t('onboarding.done.saved')}</>}
          {save === 'error' && (
            <>
              {t('onboarding.done.saveFail')} {saveError}
              <button type="button" className="onb-link" onClick={() => void persist()}>{t('onboarding.done.retry')}</button>
            </>
          )}
        </motion.p>
        <motion.div className="onb-cta onb-cta--done" variants={fadeInVariants(after * 0.5 + 0.6)}>
          <motion.button type="button" className="onb-btn onb-btn--primary onb-btn--lg" disabled={save === 'saving'}
            whileHover={reduced || save === 'saving' ? undefined : { scale: 1.02, y: -1 }} whileTap={reduced ? undefined : { scale: 0.98 }} transition={MORPH}
            onClick={() => navigate('/recommendations', { replace: true })}>
            {t('onboarding.done.seeRecs')}
            <span className="onb-btn__arrow" aria-hidden="true">→</span>
          </motion.button>
          <motion.button type="button" className="onb-btn onb-btn--ghost" disabled={save === 'saving'}
            whileHover={reduced || save === 'saving' ? undefined : { scale: 1.02, y: -1 }} whileTap={reduced ? undefined : { scale: 0.98 }} transition={MORPH}
            onClick={() => navigate('/chat', { replace: true })}>
            <span className="onb-btn__dot" aria-hidden="true" />
            {t('onboarding.done.askVera', { vera: CONCIERGE_NAME })}
          </motion.button>
          <button type="button" className="onb-btn onb-btn--quiet" disabled={save === 'saving'}
            onClick={() => navigate(editMode ? '/profile' : from, { replace: true })}>
            {editMode ? t('onboarding.done.backProfile') : t('onboarding.done.later')}
          </button>
        </motion.div>
      </>
    );
  }

  const answeredHere = step ? isAnswered(answers, step) : false;
  const stepNumber = step ? STEPS.indexOf(step) + 1 : 0;
  const progress = screen === DONE ? 1 : stepNumber / STEPS.length;
  const finishScene = MODEL_SCENES[model];
  const scene = screen === DONE ? finishScene : step ? SCREEN_SCENES[step] : SCREEN_SCENES.welcome;

  return (
    <div className={`onb onb--screen-${screen === 0 ? 'welcome' : screen === DONE ? 'done' : 'step'}`}>
      <section className="onb__panel">
        <header className="onb__bar">
          <div className="onb__brand">
            <span className="onb__brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M4 5 12 19 20 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="onb__brand-title">{editMode ? t('onboarding.editTitle') : t('onboarding.title')}</span>
          </div>
          <div className="onb__bar-right">
            <AnimatePresence initial={false}>
              {screen > 0 && (
                <motion.span key="count" className="onb-count" aria-hidden="true"
                  initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 6 }} transition={SILKY}>
                  {step ? (
                    <>
                      <span className="onb-count__roll">
                        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                          <motion.span key={stepNumber} custom={direction}
                            variants={{
                              in: (dir: number) => ({ y: reduced ? 0 : dir > 0 ? '100%' : '-100%', opacity: 0 }),
                              at: { y: 0, opacity: 1 },
                              out: (dir: number) => ({ y: reduced ? 0 : dir > 0 ? '-100%' : '100%', opacity: 0 }),
                            }}
                            initial="in" animate="at" exit="out" transition={SILKY}>
                            {pad(stepNumber)}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                      <span className="onb-count__sep">/</span>
                      <span>{pad(STEPS.length)}</span>
                    </>
                  ) : (
                    <span className="onb-count__done">{t('onboarding.progressDone')}</span>
                  )}
                </motion.span>
              )}
            </AnimatePresence>
            <button type="button" className="onb__close" onClick={() => void leave()} aria-label={t('onboarding.close')}>
              <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                <path d="M5 5l10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="onb-progress" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length}
            aria-valuenow={screen === DONE ? STEPS.length : Math.max(0, stepNumber - 1)}
            aria-label={step ? t('onboarding.progress', { n: stepNumber, total: STEPS.length }) : screen === DONE ? t('onboarding.progressDone') : t('onboarding.title')}>
            <motion.i initial={false} animate={{ scaleX: progress }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 110, damping: 24, mass: 0.8 }} />
          </div>
        </header>

        <div className="onb__scroll">
          <AnimatePresence mode="wait" custom={direction} initial={true}>
            <motion.div key={screen} className="onb__screen" custom={direction} variants={stepVariants}
              initial="enter" animate="center" exit="exit">
              {renderScreen()}
            </motion.div>
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {step && (
            <motion.footer className="onb__nav" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
              transition={{ type: 'spring', visualDuration: 0.4, bounce: 0 }}>
              <button type="button" className="onb-btn onb-btn--back" onClick={() => goTo(screen - 1)}
                disabled={editMode && screen === 1}>
                <span aria-hidden="true">←</span> {t('onboarding.back')}
              </button>
              <span className="onb__nav-hint" aria-hidden="true">{t('onboarding.keyHint')}</span>
              <div className="onb__nav-right">
                {!answeredHere && (
                  <button type="button" className="onb-btn onb-btn--quiet" onClick={() => goTo(screen + 1)}>
                    {t('onboarding.skip')}
                  </button>
                )}
                <motion.button type="button" className="onb-btn onb-btn--primary" disabled={!answeredHere} onClick={() => goTo(screen + 1)}
                  whileHover={reduced || !answeredHere ? undefined : { scale: 1.025, y: -1 }} whileTap={reduced || !answeredHere ? undefined : { scale: 0.97 }}
                  transition={MORPH}>
                  {screen === STEPS.length ? t('onboarding.finish') : t('onboarding.next')}
                  <span className="onb-btn__arrow" aria-hidden="true">{screen === STEPS.length ? '✓' : '→'}</span>
                </motion.button>
              </div>
            </motion.footer>
          )}
        </AnimatePresence>
      </section>

      <StudioStage
        scene={scene}
        sheet={screen === 0 ? [] : sheet}
        finish={screen === DONE ? {
          caption: t('onboarding.stageCaption'),
          name: finishScene.model,
          length: t('onboarding.stageLength', { mm: finishScene.lengthMm.toLocaleString(locale) }),
        } : undefined}
        celebrate={screen === DONE}
        reduced={reduced}
        label={t('onboarding.stageLabel')}
      />
    </div>
  );
}

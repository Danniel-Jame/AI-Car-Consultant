/**
 * First-run needs-profile setup (and its "redo" from the profile page).
 *
 * Vera asks five questions one screen at a time beside a studio turntable; the
 * answers are PATCHed to /profile (the same record chat reads and updates on
 * every message), then mirrored into the app store so the next chat turn sends
 * the new values instead of stale ones.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, type Variants } from 'framer-motion';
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
import { FRAME_COUNT, StudioStage, preloadModel, type StageChip } from './StudioStage';
import { CheckMark, PRIORITY_ICONS, SeatMap, USAGE_ICONS } from './icons';
import './Onboarding.css';

/** Turntable angle (frame index) each screen settles on: welcome, five questions, done. */
const SCREEN_ANGLE = [0, 5, 10, 20, 26, 31, 0];
const DONE = STEPS.length + 1;
const AUTO_ADVANCE_MS = 420;

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

function firstName(fullName?: string | null): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}

function moneyLabel(vnd: number, locale: string, t: (key: string, o?: Record<string, unknown>) => string) {
  return vnd >= 1_000_000_000
    ? t('onboarding.unit.billion', { v: (vnd / 1_000_000_000).toLocaleString(locale, { maximumFractionDigits: 1 }) })
    : t('onboarding.unit.million', { v: (vnd / 1_000_000).toLocaleString(locale) });
}

/* ---------- Vera speaks: words rise in sequence ---------- */

const lineVariants: Variants = {
  enter: {},
  center: { transition: { staggerChildren: 0.035 } },
};
const wordVariants: Variants = {
  enter: { opacity: 0, y: '0.35em', filter: 'blur(6px)' },
  center: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.5, ease: EASE_OUT } },
};

function SpokenLine({ text, as: Tag = 'h1', className, id }: { text: string; as?: 'h1' | 'p'; className?: string; id?: string }) {
  const MotionTag = Tag === 'h1' ? motion.h1 : motion.p;
  return (
    <MotionTag className={className} variants={lineVariants} aria-label={text} id={id} tabIndex={-1}>
      {text.split(' ').map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <motion.span className="onb-word" variants={wordVariants} aria-hidden="true">{word}</motion.span>{' '}
        </Fragment>
      ))}
    </MotionTag>
  );
}

/* ---------- Options ---------- */

const listVariants = (delay: number): Variants => ({
  enter: {},
  center: { transition: { staggerChildren: 0.055, delayChildren: delay } },
});
const optionVariants: Variants = {
  enter: { opacity: 0, y: 18 },
  center: { opacity: 1, y: 0, transition: { type: 'spring', visualDuration: 0.5, bounce: 0.18 } },
};
const fadeInVariants = (delay: number): Variants => ({
  enter: { opacity: 0, y: 8 },
  center: { opacity: 1, y: 0, transition: { duration: 0.5, delay, ease: EASE_OUT } },
});

function Option({
  index, selected, multi, onSelect, icon, label, hint, visual, rank,
}: {
  index: number;
  selected: boolean;
  multi?: boolean;
  onSelect: () => void;
  icon?: ReactNode;
  label: string;
  hint?: string;
  visual?: ReactNode;
  rank?: number;
}) {
  return (
    <motion.button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      className={`onb-opt${selected ? ' is-selected' : ''}`}
      variants={optionVariants}
      whileTap={{ scale: 0.985 }}
      onClick={onSelect}
    >
      <kbd className="onb-opt__key" aria-hidden="true">{index + 1}</kbd>
      {icon && <span className="onb-opt__icon">{icon}</span>}
      <span className="onb-opt__text">
        <span className="onb-opt__label">{label}</span>
        {hint && <span className="onb-opt__hint">{hint}</span>}
      </span>
      {visual}
      <span className="onb-opt__check" aria-hidden="true">
        {rank ? <span className="onb-opt__rank">{rank}</span> : <CheckMark />}
      </span>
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

  /* Warm the photo sets: the default car first, the rest once the page is idle. */
  useEffect(() => {
    preloadModel('vf8');
    const rest = () => (['vf7', 'vf3', 'vf9', 'vf6'] as const).forEach(preloadModel);
    const idle = window.requestIdleCallback?.(rest) ?? window.setTimeout(rest, 1200);
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, []);

  /* Turntable: idle drift on the welcome screen, a measured turn per answer, a full lap at the end. */
  const frame = useMotionValue(SCREEN_ANGLE[editMode ? 1 : 0] - 14);
  const prevModel = useRef(model);
  const prevScreen = useRef(screen);
  useEffect(() => {
    const current = frame.get();
    let target: number;
    if (prevScreen.current === screen && prevModel.current !== model) {
      // Same question, new car on the table: present it with a short turn.
      target = current + 6;
    } else {
      const base = current - (((current % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT);
      target = base + SCREEN_ANGLE[screen];
      if (target - current < 3) target += FRAME_COUNT;
      if (screen === DONE) target += FRAME_COUNT;
    }
    prevModel.current = model;
    prevScreen.current = screen;
    if (reduced) {
      frame.set(target);
      return;
    }
    let drift: ReturnType<typeof animate> | undefined;
    const turn = animate(frame, target, {
      type: 'spring',
      visualDuration: screen === DONE ? 2.2 : 1.25,
      bounce: 0.08,
      onComplete: () => {
        if (screen === 0) {
          drift = animate(frame, [target, target + FRAME_COUNT], { duration: 26, ease: 'linear', repeat: Infinity });
        }
      },
    });
    return () => {
      turn.stop();
      drift?.stop();
    };
  }, [screen, model, frame, reduced]);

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

  /* Answers pinned to the stage as they are given. */
  const chips: StageChip[] = useMemo(() => {
    const out: StageChip[] = [];
    answers.usage.forEach((u) => out.push({ id: `u-${u}`, label: t(`usage.${u}`) }));
    if (answers.seats) out.push({ id: 'seats', label: t('onboarding.chip.seats', { n: answers.seats }) });
    if (answers.budget) out.push({ id: 'budget', label: t('onboarding.chip.budget', { v: moneyLabel(answers.budget, locale, t) }) });
    if (answers.daily) out.push({ id: 'daily', label: t('onboarding.chip.daily', { n: answers.daily }) });
    answers.priorities.forEach((p, i) => out.push({ id: `p-${p}`, label: `${i + 1}. ${t(`onboarding.prioShort.${p}`)}` }));
    return out;
  }, [answers, t, locale]);

  const stepVariants: Variants = {
    enter: (dir: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: dir * 56, filter: 'blur(6px)' }),
    center: {
      opacity: 1,
      x: 0,
      filter: 'blur(0px)',
      transition: { x: { type: 'spring', visualDuration: 0.55, bounce: 0 }, opacity: { duration: 0.3 }, filter: { duration: 0.35 } },
    },
    exit: (dir: number) => (reduced
      ? { opacity: 0, transition: { duration: 0.15 } }
      : { opacity: 0, x: dir * -56, filter: 'blur(6px)', transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }),
  };

  const question = step ? t(`onboarding.${step}.q`) : '';
  const optionDelay = Math.min(0.9, question.split(' ').length * 0.035 + 0.2);

  function renderStep(s: StepId) {
    const opts = optionsFor(s);
    switch (s) {
      case 'usage':
        return (
          <motion.div className="onb-opts" role="group" aria-label={question} variants={listVariants(optionDelay)}>
            {USAGE_OPTIONS.map((u, i) => (
              <Option key={u} index={i} multi selected={opts[i].selected} onSelect={opts[i].select}
                icon={USAGE_ICONS[u]} label={t(`onboarding.usage.${u}`)} hint={t(`onboarding.usage.${u}Hint`)} />
            ))}
          </motion.div>
        );
      case 'seats':
        return (
          <motion.div className="onb-seats" role="radiogroup" aria-label={question} variants={listVariants(optionDelay)}>
            {SEAT_OPTIONS.map((n, i) => (
              <motion.button key={n} type="button" role="radio" aria-checked={opts[i].selected}
                className={`onb-seat${opts[i].selected ? ' is-selected' : ''}`}
                variants={optionVariants} whileTap={{ scale: 0.97 }} onClick={opts[i].select}>
                <kbd className="onb-opt__key" aria-hidden="true">{i + 1}</kbd>
                <SeatMap seats={n} />
                <span className="onb-seat__label">{t(`onboarding.seats.s${n}`)}</span>
                <span className="onb-seat__hint">{t(`onboarding.seats.s${n}Hint`)}</span>
              </motion.button>
            ))}
          </motion.div>
        );
      case 'budget':
        return (
          <motion.div className="onb-opts" role="radiogroup" aria-label={question} variants={listVariants(optionDelay)}>
            {BUDGET_OPTIONS.map((b, i) => (
              <Option key={b} index={i} selected={opts[i].selected} onSelect={opts[i].select}
                label={t(`onboarding.budget.b${b / 1_000_000}`)} hint={t(`onboarding.budget.b${b / 1_000_000}Hint`)}
                visual={<ScaleBar from={i / BUDGET_OPTIONS.length} to={(i + 1) / BUDGET_OPTIONS.length} />} />
            ))}
          </motion.div>
        );
      case 'daily':
        return (
          <motion.div className="onb-opts" role="radiogroup" aria-label={question} variants={listVariants(optionDelay)}>
            {DAILY_OPTIONS.map((d, i) => (
              <Option key={d} index={i} selected={opts[i].selected} onSelect={opts[i].select}
                label={t(`onboarding.daily.d${d}`)} hint={t(`onboarding.daily.d${d}Hint`)}
                visual={<ScaleBar from={0} to={[0.14, 0.33, 0.6, 1][i]} />} />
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
                  variants={optionVariants} whileTap={full ? undefined : { scale: 0.97 }} onClick={opts[i].select}>
                  <kbd className="onb-opt__key" aria-hidden="true">{i + 1}</kbd>
                  <span className="onb-prio__icon">{PRIORITY_ICONS[p]}</span>
                  <span className="onb-prio__label">{t(`onboarding.priorities.${p}`)}</span>
                  <AnimatePresence>
                    {rank > 0 && (
                      <motion.span key="rank" className="onb-prio__rank"
                        initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
                        transition={{ type: 'spring', visualDuration: 0.3, bounce: 0.4 }}>
                        {rank}
                      </motion.span>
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
      return (
        <>
          <motion.div className="onb-vera" variants={fadeInVariants(0)}>
            <ConciergeMark size={34} />
            <span>{name ? t('onboarding.welcome.hello', { name, vera: CONCIERGE_NAME }) : t('onboarding.welcome.helloAnon', { vera: CONCIERGE_NAME })}</span>
          </motion.div>
          <div ref={headingRef}>
            <SpokenLine className="onb-title onb-title--hero" text={t('onboarding.welcome.title')} />
          </div>
          <motion.p className="onb-lede" variants={fadeInVariants(0.55)}>{t('onboarding.welcome.body')}</motion.p>
          <motion.ul className="onb-perks" variants={listVariants(0.75)}>
            {(['perk1', 'perk2', 'perk3'] as const).map((k) => (
              <motion.li key={k} variants={optionVariants}>
                <span className="onb-perks__tick"><CheckMark /></span>
                {t(`onboarding.welcome.${k}`)}
              </motion.li>
            ))}
          </motion.ul>
          <motion.div className="onb-welcome-actions" variants={fadeInVariants(1.05)}>
            <AnimatePresence mode="wait" initial={false}>
              {nudge ? (
                <motion.div key="nudge" className="onb-nudge" role="alertdialog" aria-labelledby="onb-nudge-title"
                  initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}
                  transition={{ type: 'spring', visualDuration: 0.4, bounce: 0.15 }}>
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
                  <button type="button" className="onb-btn onb-btn--primary onb-btn--lg" onClick={() => goTo(1)}>
                    {t('onboarding.welcome.start')}
                  </button>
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
          <motion.div className="onb-vera onb-vera--small" variants={fadeInVariants(0)}>
            <ConciergeMark size={26} />
            <span>{CONCIERGE_NAME}</span>
          </motion.div>
          <div ref={headingRef}>
            <SpokenLine className="onb-title" text={question} />
          </div>
          <motion.p className="onb-why" variants={fadeInVariants(optionDelay - 0.1)}>
            {t(`onboarding.${step}.why`)}
            {step === 'usage' && <span className="onb-why__note">{t('onboarding.multiHint')}</span>}
            {step === 'priorities' && <span className="onb-why__note">{t('onboarding.rankHint')}</span>}
          </motion.p>
          {renderStep(step)}
        </>
      );
    }

    const answeredCount = summary.filter((r) => r.value).length;
    return (
      <>
        <motion.div className="onb-vera" variants={fadeInVariants(0)}>
          <ConciergeMark size={34} />
          <span>{t('onboarding.done.vera')}</span>
        </motion.div>
        <div ref={headingRef}>
          <SpokenLine className="onb-title" text={name ? t('onboarding.done.title', { name }) : t('onboarding.done.titleAnon')} />
        </div>
        <motion.p className="onb-lede" variants={fadeInVariants(0.4)}>
          {answeredCount ? t('onboarding.done.body') : t('onboarding.done.empty')}
        </motion.p>
        <motion.dl className="onb-summary" variants={listVariants(0.55)}>
          {summary.map((row) => (
            <motion.div key={row.id} className={`onb-summary__row${row.value ? '' : ' is-empty'}`} variants={optionVariants}>
              <dt>{t(`onboarding.summary.${row.id}`)}</dt>
              <dd>{row.value ?? t('onboarding.done.skipped')}</dd>
              <button type="button" className="onb-summary__edit" onClick={() => goTo(STEPS.indexOf(row.id) + 1)}
                aria-label={`${t('onboarding.done.edit')}: ${t(`onboarding.summary.${row.id}`)}`}>
                {t('onboarding.done.edit')}
              </button>
            </motion.div>
          ))}
        </motion.dl>
        <motion.p className={`onb-save onb-save--${save}`} role="status" variants={fadeInVariants(0.9)}>
          {save === 'saving' && t('onboarding.done.saving')}
          {save === 'saved' && <><CheckMark /> {t('onboarding.done.saved')}</>}
          {save === 'error' && (
            <>
              {t('onboarding.done.saveFail')} {saveError}
              <button type="button" className="onb-summary__edit" onClick={() => void persist()}>{t('onboarding.done.retry')}</button>
            </>
          )}
        </motion.p>
        <motion.div className="onb-cta onb-cta--done" variants={fadeInVariants(1)}>
          <button type="button" className="onb-btn onb-btn--primary onb-btn--lg" disabled={save === 'saving'}
            onClick={() => navigate('/recommendations', { replace: true })}>
            {t('onboarding.done.seeRecs')}
          </button>
          <button type="button" className="onb-btn onb-btn--ghost" disabled={save === 'saving'}
            onClick={() => navigate('/chat', { replace: true })}>
            {t('onboarding.done.askVera', { vera: CONCIERGE_NAME })}
          </button>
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

  return (
    <div className={`onb onb--screen-${screen === 0 ? 'welcome' : screen === DONE ? 'done' : 'step'}`}>
      <header className="onb__bar">
        <div className="onb__brand">
          <span className="onb__brand-title">{editMode ? t('onboarding.editTitle') : t('onboarding.title')}</span>
        </div>
        <AnimatePresence>
          {screen > 0 && (
            <motion.div className="onb-progress" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length}
              aria-valuenow={screen === DONE ? STEPS.length : stepNumber - 1}
              aria-label={step ? t('onboarding.progress', { n: stepNumber, total: STEPS.length }) : t('onboarding.title')}>
              <div className="onb-progress__track">
                {STEPS.map((s, i) => {
                  const fill = screen === DONE || i < stepNumber - 1 ? 1 : i === stepNumber - 1 ? 0.4 : 0;
                  return (
                    <span key={s} className="onb-progress__seg">
                      <motion.i initial={false} animate={{ scaleX: fill }} transition={{ type: 'spring', visualDuration: 0.5, bounce: 0 }} />
                    </span>
                  );
                })}
              </div>
              <span className="onb-progress__label">
                {step ? t('onboarding.progress', { n: stepNumber, total: STEPS.length }) : t('onboarding.progressDone')}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
        <button type="button" className="onb__close" onClick={() => void leave()} aria-label={t('onboarding.close')}>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <path d="M5 5l10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="onb__body">
        <section className="onb__panel">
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
                <button type="button" className="onb-btn onb-btn--ghost" onClick={() => goTo(screen - 1)}
                  disabled={editMode && screen === 1}>
                  {t('onboarding.back')}
                </button>
                <span className="onb__nav-hint" aria-hidden="true">{t('onboarding.keyHint')}</span>
                <div className="onb__nav-right">
                  {!answeredHere && (
                    <button type="button" className="onb-btn onb-btn--quiet" onClick={() => goTo(screen + 1)}>
                      {t('onboarding.skip')}
                    </button>
                  )}
                  <button type="button" className="onb-btn onb-btn--primary" disabled={!answeredHere} onClick={() => goTo(screen + 1)}>
                    {screen === STEPS.length ? t('onboarding.finish') : t('onboarding.next')}
                  </button>
                </div>
              </motion.footer>
            )}
          </AnimatePresence>
        </section>

        <StudioStage model={model} frame={frame} chips={screen === 0 ? [] : chips} celebrate={screen === DONE}
          reduced={reduced} label={t('onboarding.stageLabel')} />
      </div>
    </div>
  );
}

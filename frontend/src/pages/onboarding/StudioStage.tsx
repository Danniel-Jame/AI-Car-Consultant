/**
 * Photo stage for the onboarding flow: one real VinFast photograph per screen,
 * cross-fading with a slow push-in as the customer moves through the questions.
 * The finish shows the car the answers point at, and a build sheet along the
 * bottom fills in as each question is answered.
 */
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import type { Scene } from './scenes';

/** One line of the build sheet under the photo: a question and the answer given so far. */
export interface SheetSlot {
  id: string;
  label: string;
  value: string | null;
  active: boolean;
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function StudioStage({
  scene,
  sheet,
  finish,
  celebrate,
  reduced,
  label,
}: {
  scene: Scene;
  /** Empty on the welcome screen: the photo stands alone. */
  sheet: SheetSlot[];
  /** On the summary: what the answers point at, set over the photo. */
  finish?: { caption: string; name: string; length: string };
  celebrate: boolean;
  reduced: boolean;
  label: string;
}) {
  // A touch of depth: the photo drifts against the pointer.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 60, damping: 20, mass: 0.6 });
  const sy = useSpring(py, { stiffness: 60, damping: 20, mass: 0.6 });
  const x = useTransform(sx, (v) => v * -14);
  const y = useTransform(sy, (v) => v * -10);

  useEffect(() => {
    if (reduced || !window.matchMedia('(hover: hover)').matches) return;
    const onMove = (e: PointerEvent) => {
      px.set(e.clientX / window.innerWidth - 0.5);
      py.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reduced, px, py]);

  // Hold the current photo until the next one has decoded, so a cross-fade never passes through black.
  const [shown, setShown] = useState<Scene | null>(null);
  useEffect(() => {
    if (shown === scene) return;
    let alive = true;
    const img = new Image();
    img.src = scene.src;
    img.decode().catch(() => null).then(() => { if (alive) setShown(scene); });
    return () => { alive = false; };
  }, [scene, shown]);

  return (
    <div className={`onb-stage${celebrate ? ' is-lit' : ''}`} role="img" aria-label={label}>
      <motion.div className="onb-stage__parallax" style={reduced ? undefined : { x, y }}>
        <AnimatePresence>
          {shown && (
            <motion.img
              key={shown.src}
              src={shown.src}
              alt=""
              decoding="async"
              className="onb-stage__photo"
              style={{ objectPosition: shown.focus }}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.14, filter: 'blur(14px)' }}
              animate={reduced
                ? { opacity: 1, transition: { duration: 0.4 } }
                : {
                    opacity: 1,
                    scale: 1.04,
                    filter: 'blur(0px)',
                    transition: {
                      opacity: { duration: 0.9, ease: EASE_OUT },
                      filter: { duration: 0.9, ease: EASE_OUT },
                      scale: { duration: 9, ease: [0.16, 1, 0.3, 1] },
                    },
                  }}
              exit={{ opacity: 0, transition: { duration: 0.8, ease: 'easeInOut' } }}
            />
          )}
        </AnimatePresence>
      </motion.div>
      <div className="onb-stage__scrim" aria-hidden="true" />

      <AnimatePresence mode="wait" initial={false}>
        {finish ? (
          <motion.div key={`finish-${finish.name}`} className="onb-stage__finish" aria-hidden="true"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: { type: 'spring', visualDuration: 0.7, bounce: 0, delay: 0.35 } }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}>
            <span className="onb-stage__caption">{finish.caption}</span>
            <span className="onb-stage__name">{finish.name}</span>
            <span className="onb-stage__length">{finish.length}</span>
          </motion.div>
        ) : shown ? (
          <motion.span key={`tag-${shown.src}`} className="onb-stage__tag" aria-hidden="true"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.4, delay: 0.45, ease: EASE_OUT } }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}>
            <i />VinFast {shown.model}
          </motion.span>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {celebrate && !reduced && (
          <motion.div
            key="sweep"
            className="onb-stage__sweep"
            initial={{ x: '-120%' }}
            animate={{ x: '120%' }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.8, ease: EASE_OUT, delay: 0.5 }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {sheet.length > 0 && (
          <motion.dl
            className="onb-sheet"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ type: 'spring', visualDuration: 0.5, bounce: 0 }}
          >
            {sheet.map((slot) => (
              <div key={slot.id} className={`onb-sheet__slot${slot.value ? ' is-filled' : ''}${slot.active ? ' is-active' : ''}`}>
                <dt>{slot.label}</dt>
                <dd>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={slot.value ?? 'empty'}
                      initial={reduced ? { opacity: 0 } : { opacity: 0, y: '0.6em' }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? { opacity: 0 } : { opacity: 0, y: '-0.6em' }}
                      transition={{ duration: 0.22, ease: EASE_OUT }}
                    >
                      {slot.value ?? '—'}
                    </motion.span>
                  </AnimatePresence>
                </dd>
              </div>
            ))}
          </motion.dl>
        )}
      </AnimatePresence>
    </div>
  );
}

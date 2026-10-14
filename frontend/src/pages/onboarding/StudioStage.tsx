/**
 * Studio turntable for the onboarding flow: a real VinFast 360° photo set drawn
 * on canvas, rotated by a shared motion value. Each answered question turns the
 * table; the car swaps (true to scale) as seat count and budget narrow the size.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useTransform, type MotionValue } from 'framer-motion';
import type { StageModel } from './steps';

export const FRAME_COUNT = 36;

/**
 * Per model: paint code, real body length (mm), and where the car sits inside
 * its photo in the side-profile frame (body width / image width, wheel line /
 * image height). Measured from public/vehicles/official-360 frame 06.
 */
const MODELS: Record<StageModel, { color: string; lengthMm: number; widthFrac: number; groundFrac: number }> = {
  vf3: { color: '181y', lengthMm: 3190, widthFrac: 0.844, groundFrac: 0.861 },
  vf6: { color: 'ce14', lengthMm: 4238, widthFrac: 0.796, groundFrac: 0.892 },
  vf7: { color: 'ce1m', lengthMm: 4545, widthFrac: 0.895, groundFrac: 0.89 },
  vf8: { color: 'ce1h', lengthMm: 4750, widthFrac: 0.799, groundFrac: 0.897 },
  vf9: { color: 'ce11', lengthMm: 5118, widthFrac: 0.835, groundFrac: 0.877 },
};
const LONGEST_MM = 5118;
/** Wheel line as a fraction of stage height; matches .onb-stage__table in Onboarding.css. */
const GROUND = 0.72;

const frameCache = new Map<StageModel, HTMLImageElement[]>();

function frameUrl(model: StageModel, i: number) {
  return `/vehicles/official-360/${model}/${MODELS[model].color}/${String(i + 1).padStart(2, '0')}.webp`;
}

/** Starts (once) loading every frame of a model; returns the shared image list. */
export function preloadModel(model: StageModel): HTMLImageElement[] {
  let frames = frameCache.get(model);
  if (!frames) {
    frames = Array.from({ length: FRAME_COUNT }, (_, i) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = frameUrl(model, i);
      return img;
    });
    frameCache.set(model, frames);
  }
  return frames;
}

const isReady = (img: HTMLImageElement | undefined) => Boolean(img && img.complete && img.naturalWidth > 0);

/** Nearest decoded frame, so a half-loaded set still turns instead of blinking. */
function nearestReady(frames: HTMLImageElement[], index: number): HTMLImageElement | null {
  for (let d = 0; d <= FRAME_COUNT / 2; d++) {
    const a = frames[(index + d) % FRAME_COUNT];
    if (isReady(a)) return a;
    const b = frames[(index - d + FRAME_COUNT) % FRAME_COUNT];
    if (isReady(b)) return b;
  }
  return null;
}

function TurntableCar({ model, frame, reduced }: { model: StageModel; frame: MotionValue<number>; reduced: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const frames = preloadModel(model);
    const spec = MODELS[model];
    const reflection = document.createElement('canvas');
    const rctx = reflection.getContext('2d');
    let w = 0;
    let h = 0;
    let raf = 0;

    const draw = () => {
      raf = 0;
      if (!w || !h) return;
      const v = frame.get();
      const index = ((Math.round(v) % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT;
      const img = nearestReady(frames, index);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!img) return;
      const dpr = canvas.width / w;
      // Real-size scale: the longest model spans ~88% of the stage width (or fits its height).
      const mmToPx = Math.min(w * 0.88, h * 1.5) / LONGEST_MM;
      const drawW = (spec.lengthMm * mmToPx) / spec.widthFrac;
      const drawH = drawW * (img.naturalHeight / img.naturalWidth);
      const groundY = h * GROUND;
      const x = (w - drawW) / 2;
      const y = groundY - drawH * spec.groundFrac;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x, y, drawW, drawH);

      // Polished-floor reflection: mirrored about the wheel line, fading out.
      if (rctx) {
        const rh = Math.max(1, Math.round(drawH * 0.42 * dpr));
        const rw = Math.max(1, Math.round(drawW * dpr));
        if (reflection.width !== rw || reflection.height !== rh) {
          reflection.width = rw;
          reflection.height = rh;
        }
        rctx.globalCompositeOperation = 'source-over';
        rctx.clearRect(0, 0, rw, rh);
        rctx.save();
        rctx.scale(1, -1);
        rctx.drawImage(img, 0, -drawH * spec.groundFrac * dpr, rw, drawH * dpr);
        rctx.restore();
        rctx.globalCompositeOperation = 'destination-out';
        const fade = rctx.createLinearGradient(0, 0, 0, rh);
        fade.addColorStop(0, 'rgba(0,0,0,0.78)');
        fade.addColorStop(0.55, 'rgba(0,0,0,1)');
        rctx.fillStyle = fade;
        rctx.fillRect(0, 0, rw, rh);
        ctx.globalAlpha = 0.5;
        ctx.drawImage(reflection, x, groundY, drawW, rh / dpr);
        ctx.globalAlpha = 1;
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      schedule();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const unsubscribe = frame.on('change', schedule);
    // Reveal once the frame currently facing the camera has decoded.
    const onLoad = () => {
      const index = ((Math.round(frame.get()) % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT;
      if (isReady(frames[index]) || frames.filter(isReady).length > 3) setVisible(true);
      schedule();
    };
    frames.forEach((img) => {
      if (isReady(img)) return;
      img.addEventListener('load', onLoad);
    });
    onLoad();

    return () => {
      unsubscribe();
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      frames.forEach((img) => img.removeEventListener('load', onLoad));
    };
  }, [model, frame]);

  return (
    <motion.canvas
      ref={canvasRef}
      className="onb-stage__car"
      initial={reduced ? { opacity: 0 } : { opacity: 0, x: 90, filter: 'blur(10px)' }}
      animate={visible ? { opacity: 1, x: 0, filter: 'blur(0px)' } : { opacity: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, x: -90, filter: 'blur(10px)' }}
      transition={{ type: 'spring', visualDuration: 0.7, bounce: 0 }}
      aria-hidden="true"
    />
  );
}

export interface StageChip {
  id: string;
  label: string;
}

export function StudioStage({
  model,
  frame,
  chips,
  celebrate,
  reduced,
  label,
}: {
  model: StageModel;
  frame: MotionValue<number>;
  chips: StageChip[];
  celebrate: boolean;
  reduced: boolean;
  label: string;
}) {
  // Dashes on the turntable rim travel with the rotation.
  const rimOffset = useTransform(() => -frame.get() * 9);

  return (
    <div className="onb-stage" role="img" aria-label={label}>
      <div className="onb-stage__light" aria-hidden="true" />
      <svg className="onb-stage__table" viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="onb-table-fill" cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="70%" stopColor="#eceded" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#dadbdd" stopOpacity="0.85" />
          </radialGradient>
        </defs>
        <ellipse cx="500" cy="110" rx="470" ry="96" fill="url(#onb-table-fill)" />
        <ellipse cx="500" cy="110" rx="470" ry="96" fill="none" stroke="rgba(10,10,10,0.12)" strokeWidth="1.5" />
        <motion.ellipse
          cx="500"
          cy="110"
          rx="436"
          ry="84"
          fill="none"
          stroke="rgba(10,10,10,0.18)"
          strokeWidth="1.2"
          strokeDasharray="2 22"
          style={{ strokeDashoffset: rimOffset }}
        />
      </svg>
      <div className="onb-stage__shadow" aria-hidden="true" />

      <AnimatePresence initial={false}>
        <TurntableCar key={model} model={model} frame={frame} reduced={reduced} />
      </AnimatePresence>

      <AnimatePresence>
        {celebrate && !reduced && (
          <motion.div
            key="sweep"
            className="onb-stage__sweep"
            initial={{ x: '-120%' }}
            animate={{ x: '120%' }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1], delay: 0.35 }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <motion.ul className="onb-stage__chips" layout>
        <AnimatePresence initial={false}>
          {chips.map((chip) => (
            <motion.li
              key={chip.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: 'spring', visualDuration: 0.45, bounce: 0.25 }}
            >
              {chip.label}
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </div>
  );
}
